"""Build canonical Question objects from manual crops and answer keys.

This script intentionally does not OCR, parse PDFs, or modify crop images.
The crop file is the canonical prompt for source questions.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.schemas.question import (
    Answer,
    Options,
    Prompt,
    Provenance,
    Quality,
    Question,
    validate_question_bank,
)


DEFAULT_CROP_ROOT = ROOT / "data" / "crops" / "physics"
DEFAULT_ANSWER_KEY_ROOT = ROOT / "data" / "answer_keys" / "physics"
DEFAULT_OUTPUT = ROOT / "data" / "processed" / "physics" / "physics_questions.json"
DEFAULT_REPORT = ROOT / "data" / "processed" / "physics" / "ingestion_report.json"
VALID_OPTIONS = {"A", "B", "C", "D"}
QUESTION_FILE_RE = re.compile(r"q(\d+)\.png$", re.IGNORECASE)


def rel_path(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def load_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def crop_question_number(path: Path) -> int | None:
    match = QUESTION_FILE_RE.fullmatch(path.name)
    if not match:
        return None
    return int(match.group(1))


def source_name(source: dict[str, Any]) -> str:
    return str(source.get("source_name") or source.get("source_id") or "unknown source")


def build_question(
    *,
    subject: str,
    paper: int,
    source: dict[str, Any],
    crop_path: Path,
    question_number: int,
    answer: dict[str, Any],
) -> Question:
    source_id = source["source_id"]
    question_id = f"{subject}_p{paper}_{source_id}_q{question_number:02d}"
    issues: list[str] = []
    if answer.get("verified") is not True:
        issues.append("answer_unverified")

    return Question(
        question_id=question_id,
        subject=subject,
        paper=paper,
        prompt=Prompt(mode="image", images=[rel_path(crop_path)], text=None),
        options=Options(),
        answer=Answer(correct_option=answer["correct_option"], verified=bool(answer.get("verified"))),
        explanation=None,
        taxonomy=None,
        difficulty=None,
        provenance=Provenance(
            type="source",
            source_id=source_id,
            year=source.get("year"),
            source_type=source.get("source_type"),
            state=source.get("state"),
            question_number=question_number,
            reference_question_ids=[],
        ),
        generation=None,
        quality=Quality(status="unreviewed", issues=issues),
    )


def ingest_paper(crop_dir: Path, answer_key_root: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    paper_id = crop_dir.name
    answer_key_path = answer_key_root / f"{paper_id}_answers.json"
    skipped: list[dict[str, Any]] = []

    if not answer_key_path.exists():
        return [], [
            {
                "paper_id": paper_id,
                "reason": "missing_answer_key",
                "answer_key_path": rel_path(answer_key_path),
            }
        ]

    answer_key = load_json(answer_key_path)
    subject = answer_key.get("subject")
    paper = answer_key.get("paper")
    source = answer_key.get("source") or {}
    answers = answer_key.get("answers") or {}

    questions: list[dict[str, Any]] = []
    crop_files = sorted(
        (
            (question_number, crop_path)
            for crop_path in crop_dir.iterdir()
            if crop_path.is_file() and (question_number := crop_question_number(crop_path)) is not None
        ),
        key=lambda item: item[0],
    )

    for question_number, crop_path in crop_files:
        answer = answers.get(str(question_number))
        if not isinstance(answer, dict):
            skipped.append(
                {
                    "paper_id": paper_id,
                    "question_number": question_number,
                    "crop_path": rel_path(crop_path),
                    "reason": "missing_answer_entry",
                }
            )
            continue

        correct_option = answer.get("correct_option")
        if correct_option not in VALID_OPTIONS:
            skipped.append(
                {
                    "paper_id": paper_id,
                    "question_number": question_number,
                    "crop_path": rel_path(crop_path),
                    "reason": "invalid_or_null_answer",
                    "note": answer.get("note"),
                }
            )
            continue

        question = build_question(
            subject=subject,
            paper=paper,
            source=source,
            crop_path=crop_path,
            question_number=question_number,
            answer=answer,
        )
        questions.append(question.to_dict())

    return questions, skipped


def ingest_all(crop_root: Path, answer_key_root: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    questions: list[dict[str, Any]] = []
    skipped: list[dict[str, Any]] = []
    paper_summaries: list[dict[str, Any]] = []

    for crop_dir in sorted(path for path in crop_root.iterdir() if path.is_dir()):
        paper_questions, paper_skipped = ingest_paper(crop_dir, answer_key_root)
        questions.extend(paper_questions)
        skipped.extend(paper_skipped)
        paper_summaries.append(
            {
                "paper_id": crop_dir.name,
                "ingested_count": len(paper_questions),
                "skipped_count": len(paper_skipped),
            }
        )

    bank = {
        "schema_version": "1.0",
        "questions": questions,
    }
    validation_errors = validate_question_bank(bank)
    report = {
        "schema_version": "1.0",
        "summary": {
            "paper_count": len(paper_summaries),
            "ingested_count": len(questions),
            "skipped_count": len(skipped),
            "validation_error_count": len(validation_errors),
        },
        "papers": paper_summaries,
        "skipped": skipped,
        "validation_errors": validation_errors,
    }
    return bank, report


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Ingest manual Physics Paper 1 crops and answer keys into Question objects."
    )
    parser.add_argument("--crop-root", type=Path, default=DEFAULT_CROP_ROOT)
    parser.add_argument("--answer-key-root", type=Path, default=DEFAULT_ANSWER_KEY_ROOT)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument("--dry-run", action="store_true", help="Validate and report without writing output files.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    bank, report = ingest_all(args.crop_root, args.answer_key_root)

    if not args.dry_run:
        write_json(args.output, bank)
        write_json(args.report, report)

    print(json.dumps(report["summary"], indent=2))
    if report["validation_errors"]:
        raise SystemExit("Ingested bank failed validation; see report for details.")


if __name__ == "__main__":
    main()
