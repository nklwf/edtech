"""Classify source Question objects into one canonical Physics chapter.

This is a deterministic batch wrapper around OpenRouter multimodal calls.
It does not OCR, parse PDFs, or modify crop images.
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.schemas.question import validate_question_bank


DEFAULT_INPUT = ROOT / "data" / "processed" / "physics" / "physics_questions.json"
DEFAULT_OUTPUT = ROOT / "data" / "processed" / "physics" / "physics_questions_classified.json"
DEFAULT_AUDIT = ROOT / "data" / "processed" / "physics" / "taxonomy_classification_audit.json"
DEFAULT_TAXONOMY = ROOT / "data" / "taxonomy" / "physics" / "physics_taxonomy.json"
DEFAULT_MODEL = "openai/gpt-4o-mini"
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"


def load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def load_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def write_json_atomic(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp_path.replace(path)


def chunks(items: list[dict[str, Any]], size: int) -> list[list[dict[str, Any]]]:
    return [items[index : index + size] for index in range(0, len(items), size)]


def image_data_url(path: Path) -> str:
    mime_type = mimetypes.guess_type(path.name)[0] or "image/png"
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime_type};base64,{encoded}"


def canonical_chapters(taxonomy: dict[str, Any]) -> dict[str, dict[str, Any]]:
    chapters = taxonomy.get("chapters")
    if not isinstance(chapters, list):
        raise ValueError("taxonomy.chapters must be an array")
    by_id: dict[str, dict[str, Any]] = {}
    for chapter in chapters:
        if not isinstance(chapter, dict) or not isinstance(chapter.get("chapter_id"), str):
            raise ValueError("each taxonomy chapter must be an object with chapter_id")
        by_id[chapter["chapter_id"]] = chapter
    return by_id


def unanswered_source_questions(bank: dict[str, Any]) -> list[dict[str, Any]]:
    questions = bank.get("questions")
    if not isinstance(questions, list):
        raise ValueError("bank.questions must be an array")
    return [
        question
        for question in questions
        if question.get("taxonomy") is None and (question.get("provenance") or {}).get("type") == "source"
    ]


def question_images(question: dict[str, Any]) -> list[Path]:
    prompt = question.get("prompt") or {}
    paths = prompt.get("images") or []
    image_paths = [(ROOT / path).resolve() for path in paths]
    missing = [str(path) for path in image_paths if not path.exists()]
    if missing:
        raise FileNotFoundError(f"{question.get('question_id')}: missing image files: {missing}")
    return image_paths


def response_schema(chapter_ids: list[str]) -> dict[str, Any]:
    return {
        "type": "object",
        "additionalProperties": False,
        "required": ["classifications"],
        "properties": {
            "classifications": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["question_id", "chapter_id", "confidence"],
                    "properties": {
                        "question_id": {"type": "string"},
                        "chapter_id": {"type": "string", "enum": chapter_ids},
                        "confidence": {"type": "number", "minimum": 0, "maximum": 1},
                    },
                },
            }
        },
    }


def build_messages(batch: list[dict[str, Any]], chapters: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    allowed = [
        {
            "chapter_id": chapter["chapter_id"],
            "form": chapter["form"],
            "chapter": chapter["chapter"],
            "theme": chapter["theme"],
        }
        for chapter in chapters.values()
    ]
    system_text = (
        "You classify SPM Physics Paper 1 multiple-choice question images into the single best KSSM Physics chapter. "
        "Use only the allowed chapter_id values. Return JSON only. Do not add subtopics."
    )
    content: list[dict[str, Any]] = [
        {
            "type": "text",
            "text": (
                "Classify each question into exactly ONE chapter from this allowed taxonomy:\n"
                f"{json.dumps(allowed, ensure_ascii=False)}\n\n"
                "Return one classification for every question_id. If a question spans multiple ideas, choose the chapter "
                "most directly assessed by the correct answer."
            ),
        }
    ]

    for question in batch:
        provenance = question.get("provenance") or {}
        content.append(
            {
                "type": "text",
                "text": (
                    f"question_id: {question['question_id']}\n"
                    f"source_id: {provenance.get('source_id')}\n"
                    f"question_number: {provenance.get('question_number')}\n"
                    "question_image:"
                ),
            }
        )
        for image_path in question_images(question):
            content.append({"type": "image_url", "image_url": {"url": image_data_url(image_path)}})

    return [
        {"role": "system", "content": system_text},
        {"role": "user", "content": content},
    ]


def build_payload(
    *,
    batch: list[dict[str, Any]],
    chapters: dict[str, dict[str, Any]],
    model: str,
    response_format: str,
) -> dict[str, Any]:
    chapter_ids = sorted(chapters)
    payload: dict[str, Any] = {
        "model": model,
        "messages": build_messages(batch, chapters),
        "temperature": 0,
    }
    if response_format == "json_schema":
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": {
                "name": "taxonomy_classification_batch",
                "strict": True,
                "schema": response_schema(chapter_ids),
            },
        }
    elif response_format == "json_object":
        payload["response_format"] = {"type": "json_object"}
    return payload


def call_openrouter(payload: dict[str, Any], api_key: str, timeout: int) -> dict[str, Any]:
    body = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        OPENROUTER_URL,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/nklwf/SPMCoach",
            "X-Title": "SPMCoach taxonomy classification",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"OpenRouter request failed with HTTP {exc.code}: {detail}") from exc


def parse_model_json(response: dict[str, Any]) -> dict[str, Any]:
    choices = response.get("choices")
    if not choices:
        raise ValueError("OpenRouter response did not contain choices")
    content = (choices[0].get("message") or {}).get("content")
    if not isinstance(content, str):
        raise ValueError("OpenRouter response message content was not a string")
    return json.loads(content)


def validate_batch_result(
    result: dict[str, Any],
    batch: list[dict[str, Any]],
    chapters: dict[str, dict[str, Any]],
) -> tuple[dict[str, dict[str, Any]], list[str]]:
    errors: list[str] = []
    expected_ids = {question["question_id"] for question in batch}
    rows = result.get("classifications")
    if not isinstance(rows, list):
        return {}, ["model result must contain a classifications array"]

    by_question_id: dict[str, dict[str, Any]] = {}
    for row in rows:
        if not isinstance(row, dict):
            errors.append("classification row must be an object")
            continue
        question_id = row.get("question_id")
        chapter_id = row.get("chapter_id")
        confidence = row.get("confidence")
        if question_id not in expected_ids:
            errors.append(f"unexpected question_id: {question_id}")
            continue
        if question_id in by_question_id:
            errors.append(f"duplicate classification for {question_id}")
            continue
        if chapter_id not in chapters:
            errors.append(f"{question_id}: invalid chapter_id {chapter_id}")
            continue
        if not isinstance(confidence, (int, float)) or not 0 <= confidence <= 1:
            errors.append(f"{question_id}: confidence must be a number from 0 to 1")
            continue
        chapter = chapters[chapter_id]
        by_question_id[question_id] = {
            "chapter_id": chapter["chapter_id"],
            "chapter": chapter["chapter"],
            "form": chapter["form"],
            "confidence": float(confidence),
        }

    missing = sorted(expected_ids - set(by_question_id))
    for question_id in missing:
        errors.append(f"missing classification for {question_id}")
    return by_question_id, errors


def classify_questions(args: argparse.Namespace) -> tuple[dict[str, Any], dict[str, Any]]:
    load_dotenv(ROOT / ".env")
    api_key = os.environ.get("OPENROUTER_API_KEY")
    bank = load_json(args.input)
    taxonomy = load_json(args.taxonomy)
    chapters = canonical_chapters(taxonomy)
    targets = unanswered_source_questions(bank)
    if args.limit is not None:
        targets = targets[: args.limit]

    audit_batches: list[dict[str, Any]] = []
    applied_count = 0
    failed_count = 0
    target_batches = chunks(targets, args.batch_size)

    if args.dry_run:
        return bank, {
            "schema_version": "1.0",
            "dry_run": True,
            "summary": {
                "target_count": len(targets),
                "batch_size": args.batch_size,
                "batch_count": len(target_batches),
                "model": args.model,
            },
            "batches": [
                {"index": index, "question_ids": [question["question_id"] for question in batch]}
                for index, batch in enumerate(target_batches, start=1)
            ],
        }

    if not api_key:
        raise SystemExit("OPENROUTER_API_KEY is required in .env or the environment.")

    for index, batch in enumerate(target_batches, start=1):
        question_ids = [question["question_id"] for question in batch]
        print(f"Classifying batch {index}/{len(target_batches)} ({len(batch)} questions)...", flush=True)
        batch_audit: dict[str, Any] = {
            "index": index,
            "question_ids": question_ids,
            "status": "pending",
            "model": args.model,
        }
        try:
            payload = build_payload(
                batch=batch,
                chapters=chapters,
                model=args.model,
                response_format=args.response_format,
            )
            response = call_openrouter(payload, api_key, args.timeout)
            result = parse_model_json(response)
            classifications, errors = validate_batch_result(result, batch, chapters)
            if errors:
                failed_count += len(batch)
                batch_audit["status"] = "failed_validation"
                batch_audit["errors"] = errors
                batch_audit["raw_result"] = result
            else:
                for question in bank["questions"]:
                    taxonomy_row = classifications.get(question["question_id"])
                    if taxonomy_row is not None and question.get("taxonomy") is None:
                        question["taxonomy"] = taxonomy_row
                        applied_count += 1
                batch_audit["status"] = "applied"
                batch_audit["classifications"] = classifications
        except Exception as exc:
            failed_count += len(batch)
            batch_audit["status"] = "failed_request"
            batch_audit["errors"] = [str(exc)]

        audit_batches.append(batch_audit)
        partial_audit = {
            "schema_version": "1.0",
            "dry_run": False,
            "partial": True,
            "summary": {
                "target_count": len(targets),
                "processed_batches": len(audit_batches),
                "batch_count": len(target_batches),
                "applied_count": applied_count,
                "failed_count": failed_count,
                "batch_size": args.batch_size,
                "model": args.model,
            },
            "batches": audit_batches,
        }
        write_json_atomic(args.audit, partial_audit)
        print(f"Batch {index} status: {batch_audit['status']}", flush=True)
        if args.stop_on_failure and batch_audit["status"] != "applied":
            break
        if args.sleep_seconds and index < len(target_batches):
            time.sleep(args.sleep_seconds)

    validation_errors = validate_question_bank(bank)
    audit = {
        "schema_version": "1.0",
        "dry_run": False,
        "summary": {
            "target_count": len(targets),
            "applied_count": applied_count,
            "failed_count": failed_count,
            "validation_error_count": len(validation_errors),
            "batch_size": args.batch_size,
            "model": args.model,
        },
        "batches": audit_batches,
        "validation_errors": validation_errors,
    }
    return bank, audit


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Classify image-based source questions into one canonical Physics chapter."
    )
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("--taxonomy", type=Path, default=DEFAULT_TAXONOMY)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--audit", type=Path, default=DEFAULT_AUDIT)
    parser.add_argument("--model", default=os.environ.get("OPENROUTER_MODEL", DEFAULT_MODEL))
    parser.add_argument("--batch-size", type=int, default=20)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--timeout", type=int, default=180)
    parser.add_argument("--sleep-seconds", type=float, default=0.5)
    parser.add_argument("--response-format", choices=["json_schema", "json_object", "none"], default="json_schema")
    parser.add_argument("--stop-on-failure", action="store_true", default=True)
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if args.batch_size < 1:
        raise SystemExit("--batch-size must be at least 1")
    bank, audit = classify_questions(args)

    if not args.dry_run:
        write_json_atomic(args.output, bank)
    write_json_atomic(args.audit, audit)
    print(json.dumps(audit["summary"], indent=2))
    if audit["summary"].get("validation_error_count"):
        raise SystemExit("Classified question bank failed validation; see audit for details.")
    if audit["summary"].get("failed_count"):
        raise SystemExit("Some taxonomy classification batches failed; see audit for details.")


if __name__ == "__main__":
    main()
