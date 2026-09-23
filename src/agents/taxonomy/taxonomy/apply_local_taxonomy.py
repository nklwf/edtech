"""Apply existing local taxonomy labels to source QuestionObjects.

This script performs no OCR, PDF parsing, network calls, or image mutation.
It maps the current SPMCoach question bank to an older locally-categorised
question bank, validates chapter IDs against the canonical taxonomy, and writes
an audit file for manual review.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.schemas.question import validate_question_bank


DEFAULT_INPUT = ROOT / "data" / "processed" / "physics" / "physics_questions.json"
DEFAULT_TAXONOMY = ROOT / "data" / "taxonomy" / "physics" / "physics_taxonomy.json"
DEFAULT_AUDIT = ROOT / "data" / "processed" / "physics" / "local_taxonomy_classification_audit.json"
DEFAULT_OLD_BANK = (
    Path.home()
    / "OneDrive - Imperial College London"
    / "Documents"
    / "spmtool"
    / "data"
    / "physics"
    / "paper1"
    / "banks"
    / "official_question_bank.json"
)

ISSUE_LOW_CONFIDENCE = "taxonomy_low_confidence"
ISSUE_MISSING_LOCAL_MATCH = "taxonomy_missing_local_match"
ISSUE_INVALID_CHAPTER_ID = "taxonomy_invalid_chapter_id"


def load_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def write_json_atomic(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp_path.replace(path)


def load_questions(path: Path) -> list[dict[str, Any]]:
    payload = load_json(path)
    questions = payload.get("questions")
    if not isinstance(questions, list):
        raise ValueError(f"{path} must contain a questions array")
    return questions


def canonical_chapters(taxonomy: dict[str, Any]) -> dict[str, dict[str, Any]]:
    chapters = taxonomy.get("chapters")
    if not isinstance(chapters, list):
        raise ValueError("taxonomy.chapters must be an array")
    by_id = {chapter["chapter_id"]: chapter for chapter in chapters if isinstance(chapter, dict)}
    if not by_id:
        raise ValueError("taxonomy contains no chapters")
    return by_id


def normalise_source_id(value: str | None) -> str | None:
    if not value:
        return None
    return value.strip().lower().replace("-", "_").replace(" ", "_")


def source_id_from_old_question(question: dict[str, Any]) -> str | None:
    year = question.get("year")
    if year in {2021, 2022, 2024}:
        return f"spm_{year}"

    source = question.get("source")
    source_text = json.dumps(source, ensure_ascii=False).lower()
    question_id = str(question.get("id") or "").lower()
    haystack = f"{source_text} {question_id}"

    for state in ("kedah", "kelantan", "melaka"):
        if state in haystack:
            return f"{state}_2025"
    if re.search(r"(^|[^a-z])kl([^a-z]|$)", haystack) or "kuala_lumpur" in haystack:
        return "kl_2025"
    return None


def question_key(source_id: str | None, question_number: Any) -> tuple[str, int] | None:
    source_id = normalise_source_id(source_id)
    if not source_id or not isinstance(question_number, int):
        return None
    return (source_id, question_number)


def build_old_lookup(old_questions: list[dict[str, Any]]) -> tuple[dict[tuple[str, int], dict[str, Any]], list[dict[str, Any]]]:
    grouped: dict[tuple[str, int], list[dict[str, Any]]] = defaultdict(list)
    skipped: list[dict[str, Any]] = []

    for old_question in old_questions:
        key = question_key(source_id_from_old_question(old_question), old_question.get("question_number"))
        if key is None:
            skipped.append(
                {
                    "old_question_id": old_question.get("id"),
                    "reason": "could_not_derive_source_id_or_question_number",
                }
            )
            continue
        grouped[key].append(old_question)

    lookup: dict[tuple[str, int], dict[str, Any]] = {}
    for key, matches in grouped.items():
        lookup[key] = sorted(
            matches,
            key=lambda item: float(item.get("categorisation_confidence") or 0),
            reverse=True,
        )[0]
    return lookup, skipped


def append_issue(question: dict[str, Any], issue: str) -> None:
    quality = question.setdefault("quality", {})
    issues = quality.setdefault("issues", [])
    if issue not in issues:
        issues.append(issue)
    if quality.get("status") in {None, "unreviewed"}:
        quality["status"] = "needs_review"


def clear_taxonomy_issues(question: dict[str, Any]) -> None:
    quality = question.get("quality")
    if not isinstance(quality, dict):
        return
    issues = quality.get("issues")
    if not isinstance(issues, list):
        return
    quality["issues"] = [
        issue
        for issue in issues
        if not (
            issue == ISSUE_MISSING_LOCAL_MATCH
            or issue == ISSUE_INVALID_CHAPTER_ID
            or issue.startswith(f"{ISSUE_LOW_CONFIDENCE}:")
        )
    ]


def apply_taxonomy(
    bank: dict[str, Any],
    old_lookup: dict[tuple[str, int], dict[str, Any]],
    chapters_by_id: dict[str, dict[str, Any]],
    confidence_threshold: float,
) -> dict[str, Any]:
    audit_items: list[dict[str, Any]] = []
    counts: Counter[str] = Counter()

    for question in bank["questions"]:
        if question.get("provenance", {}).get("type") != "source":
            counts["skipped_non_source"] += 1
            continue

        provenance = question.get("provenance") or {}
        key = question_key(provenance.get("source_id"), provenance.get("question_number"))
        if key is None:
            append_issue(question, ISSUE_MISSING_LOCAL_MATCH)
            counts["missing_match"] += 1
            audit_items.append({"question_id": question.get("question_id"), "status": "missing_match"})
            continue

        old_question = old_lookup.get(key)
        if old_question is None:
            append_issue(question, ISSUE_MISSING_LOCAL_MATCH)
            counts["missing_match"] += 1
            audit_items.append(
                {
                    "question_id": question.get("question_id"),
                    "source_id": key[0],
                    "question_number": key[1],
                    "status": "missing_match",
                }
            )
            continue

        chapter_id = old_question.get("chapter_id")
        if chapter_id not in chapters_by_id:
            append_issue(question, f"{ISSUE_INVALID_CHAPTER_ID}:{chapter_id}")
            counts["invalid_chapter"] += 1
            audit_items.append(
                {
                    "question_id": question.get("question_id"),
                    "matched_old_question_id": old_question.get("id"),
                    "status": "invalid_chapter",
                    "chapter_id": chapter_id,
                }
            )
            continue

        clear_taxonomy_issues(question)
        chapter = chapters_by_id[chapter_id]
        confidence = float(old_question.get("categorisation_confidence") or 0)
        question["taxonomy"] = {
            "chapter_id": chapter_id,
            "chapter": chapter["chapter"],
            "form": chapter["form"],
            "confidence": round(confidence, 2),
        }

        status = "classified"
        if confidence < confidence_threshold:
            append_issue(question, f"{ISSUE_LOW_CONFIDENCE}:{confidence:.2f}")
            counts["low_confidence"] += 1
            status = "needs_review"
        else:
            counts["classified"] += 1

        audit_items.append(
            {
                "question_id": question.get("question_id"),
                "matched_old_question_id": old_question.get("id"),
                "source_id": key[0],
                "question_number": key[1],
                "status": status,
                "chapter_id": chapter_id,
                "chapter": chapter["chapter"],
                "form": chapter["form"],
                "confidence": round(confidence, 2),
            }
        )

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "method": "local_import_from_spmtool_v1_official_question_bank",
        "confidence_threshold": confidence_threshold,
        "summary": dict(counts),
        "items": audit_items,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("--output", type=Path, default=None, help="Defaults to overwriting --input atomically.")
    parser.add_argument("--taxonomy", type=Path, default=DEFAULT_TAXONOMY)
    parser.add_argument("--old-bank", type=Path, default=DEFAULT_OLD_BANK)
    parser.add_argument("--audit", type=Path, default=DEFAULT_AUDIT)
    parser.add_argument("--confidence-threshold", type=float, default=0.75)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--no-backup", action="store_true")
    args = parser.parse_args()

    output_path = args.output or args.input
    bank = load_json(args.input)
    old_questions = load_questions(args.old_bank)
    chapters_by_id = canonical_chapters(load_json(args.taxonomy))
    old_lookup, skipped_old = build_old_lookup(old_questions)

    audit = apply_taxonomy(bank, old_lookup, chapters_by_id, args.confidence_threshold)
    audit["old_bank"] = {
        "path": str(args.old_bank),
        "question_count": len(old_questions),
        "lookup_count": len(old_lookup),
        "skipped_count": len(skipped_old),
        "skipped_examples": skipped_old[:20],
    }

    validation_errors = validate_question_bank(bank)
    audit["validation"] = {"error_count": len(validation_errors), "errors": validation_errors[:50]}
    if validation_errors:
        raise SystemExit("Refusing to write invalid question bank; see validation errors in stdout.")

    print(json.dumps(audit["summary"], indent=2, ensure_ascii=False))
    print(f"validation_errors: {len(validation_errors)}")

    if args.dry_run:
        return

    if output_path == args.input and not args.no_backup:
        backup_path = args.input.with_name(f"{args.input.stem}.before_local_taxonomy{args.input.suffix}")
        shutil.copy2(args.input, backup_path)
        audit["backup_path"] = str(backup_path)

    write_json_atomic(output_path, bank)
    write_json_atomic(args.audit, audit)
    print(f"wrote: {output_path}")
    print(f"wrote: {args.audit}")


if __name__ == "__main__":
    main()
