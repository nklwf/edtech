"""Merge generated explanation JSON into the Physics question bank.

The merge is intentionally narrow: it matches source questions by
provenance.source_id + provenance.question_number and only writes the
`explanation` field when the generated answer agrees with the bank answer.
"""

from __future__ import annotations

import argparse
import copy
import json
import shutil
from datetime import datetime
from pathlib import Path
from typing import Any

VALID_OPTIONS = {"A", "B", "C", "D"}
DEFAULT_BANK_PATH = Path("data/processed/physics/physics_questions.json")
DEFAULT_REPORT_DIR = Path("data/generated/physics/explanations/reports")


def read_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as file:
        return json.load(file)


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as file:
        json.dump(data, file, indent=2, ensure_ascii=False)
        file.write("\n")


def is_nonempty_string(value: Any, min_length: int = 1) -> bool:
    return isinstance(value, str) and len(value.strip()) >= min_length


def validate_explanation_payload(payload: dict[str, Any]) -> list[str]:
    errors: list[str] = []

    if not is_nonempty_string(payload.get("source_id")):
        errors.append("top-level source_id must be a non-empty string")
    if payload.get("subject") != "physics":
        errors.append("top-level subject must be 'physics'")
    if payload.get("paper") != 1:
        errors.append("top-level paper must be 1")
    if payload.get("language") != "english":
        errors.append("top-level language must be 'english'")

    questions = payload.get("questions")
    if not isinstance(questions, list) or not questions:
        errors.append("questions must be a non-empty array")
        return errors

    seen_numbers: set[int] = set()
    for index, item in enumerate(questions):
        label = f"questions[{index}]"
        if not isinstance(item, dict):
            errors.append(f"{label} must be an object")
            continue

        question_number = item.get("question_number")
        if not isinstance(question_number, int) or question_number < 1 or question_number > 40:
            errors.append(f"{label}.question_number must be an integer from 1 to 40")
        elif question_number in seen_numbers:
            errors.append(f"duplicate question_number {question_number}")
        else:
            seen_numbers.add(question_number)

        if item.get("correct_option") not in VALID_OPTIONS:
            errors.append(f"{label}.correct_option must be A, B, C, or D")

        confidence = item.get("confidence")
        if not isinstance(confidence, (int, float)) or confidence < 0 or confidence > 1:
            errors.append(f"{label}.confidence must be a number from 0 to 1")

        if not isinstance(item.get("needs_review"), bool):
            errors.append(f"{label}.needs_review must be boolean")

        review_note = item.get("review_note")
        if review_note is not None and not isinstance(review_note, str):
            errors.append(f"{label}.review_note must be a string or null")

        explanation = item.get("explanation")
        if not isinstance(explanation, dict):
            errors.append(f"{label}.explanation must be an object")
            continue

        working = explanation.get("working")
        if working is not None and not isinstance(working, str):
            errors.append(f"{label}.explanation.working must be a string or null")

        if not is_nonempty_string(explanation.get("correct_answer_explanation"), 20):
            errors.append(f"{label}.explanation.correct_answer_explanation is missing or too short")

        if not is_nonempty_string(explanation.get("exam_tip"), 10):
            errors.append(f"{label}.explanation.exam_tip is missing or too short")

        option_explanations = explanation.get("option_explanations")
        if not isinstance(option_explanations, dict):
            errors.append(f"{label}.explanation.option_explanations must be an object")
            continue

        for option in sorted(VALID_OPTIONS):
            value = option_explanations.get(option)
            if value is None:
                continue
            if not is_nonempty_string(value, 5):
                errors.append(f"{label}.explanation.option_explanations.{option} must be null or a non-empty explanation")

    return errors


def question_key(question: dict[str, Any]) -> tuple[str | None, int | None]:
    provenance = question.get("provenance") or {}
    return provenance.get("source_id"), provenance.get("question_number")


def build_question_index(bank: dict[str, Any]) -> dict[tuple[str, int], dict[str, Any]]:
    questions = bank.get("questions")
    if not isinstance(questions, list):
        raise ValueError("Bank JSON must contain a questions array")

    index: dict[tuple[str, int], dict[str, Any]] = {}
    for question in questions:
        source_id, question_number = question_key(question)
        if isinstance(source_id, str) and isinstance(question_number, int):
            index[(source_id, question_number)] = question
    return index


def normalise_option_explanation(value: Any) -> str | None:
    if value is None:
        return None
    return value.strip()


def normalise_explanation(explanation: dict[str, Any]) -> dict[str, Any]:
    option_explanations = explanation["option_explanations"]
    return {
        "working": explanation.get("working"),
        "correct_answer_explanation": explanation["correct_answer_explanation"].strip(),
        "option_explanations": {
            "A": normalise_option_explanation(option_explanations["A"]),
            "B": normalise_option_explanation(option_explanations["B"]),
            "C": normalise_option_explanation(option_explanations["C"]),
            "D": normalise_option_explanation(option_explanations["D"]),
        },
        "exam_tip": explanation["exam_tip"].strip(),
    }


def merge_explanations(bank: dict[str, Any], payload: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    source_id = payload["source_id"]
    merged_bank = copy.deepcopy(bank)
    index = build_question_index(merged_bank)

    report: dict[str, Any] = {
        "source_id": source_id,
        "input_questions": len(payload["questions"]),
        "merged": [],
        "skipped": [],
        "needs_review": [],
        "summary": {},
    }

    for item in payload["questions"]:
        question_number = item["question_number"]
        key = (source_id, question_number)
        question = index.get(key)

        if question is None:
            report["skipped"].append({
                "question_number": question_number,
                "reason": "No matching question in bank for source_id + question_number",
            })
            continue

        bank_answer = (question.get("answer") or {}).get("correct_option")
        generated_answer = item["correct_option"]
        if bank_answer != generated_answer:
            report["skipped"].append({
                "question_id": question.get("question_id"),
                "question_number": question_number,
                "reason": "Generated correct_option does not match bank answer",
                "bank_answer": bank_answer,
                "generated_answer": generated_answer,
            })
            continue

        question["explanation"] = normalise_explanation(item["explanation"])

        record = {
            "question_id": question.get("question_id"),
            "question_number": question_number,
            "confidence": item["confidence"],
            "needs_review": item["needs_review"],
            "review_note": item.get("review_note"),
        }
        report["merged"].append(record)
        if item["needs_review"]:
            report["needs_review"].append(record)

    report["summary"] = {
        "merged_count": len(report["merged"]),
        "skipped_count": len(report["skipped"]),
        "needs_review_count": len(report["needs_review"]),
    }
    return merged_bank, report


def make_backup(bank_path: Path) -> Path:
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_dir = bank_path.parent / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    backup_path = backup_dir / f"{bank_path.stem}.backup_before_explanation_merge_{timestamp}{bank_path.suffix}"
    shutil.copy2(bank_path, backup_path)
    return backup_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Merge generated explanations into the Physics question bank.")
    parser.add_argument("input", type=Path, help="Generated explanation JSON file, usually under data/generated/physics/explanations")
    parser.add_argument("--bank", type=Path, default=DEFAULT_BANK_PATH, help="Question bank JSON to update")
    parser.add_argument("--output", type=Path, default=None, help="Optional output path. Defaults to updating --bank in place.")
    parser.add_argument("--report", type=Path, default=None, help="Optional report path")
    parser.add_argument("--dry-run", action="store_true", help="Validate and report without writing the bank")
    args = parser.parse_args()

    payload = read_json(args.input)
    if not isinstance(payload, dict):
        raise SystemExit("Input explanation JSON must be an object")

    validation_errors = validate_explanation_payload(payload)
    if validation_errors:
        for error in validation_errors:
            print(f"VALIDATION ERROR: {error}")
        raise SystemExit(1)

    bank = read_json(args.bank)
    if not isinstance(bank, dict):
        raise SystemExit("Question bank JSON must be an object")

    merged_bank, report = merge_explanations(bank, payload)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    report_path = args.report or DEFAULT_REPORT_DIR / f"{payload['source_id']}_explanation_merge_report_{timestamp}.json"

    if args.dry_run:
        report["dry_run"] = True
    else:
        output_path = args.output or args.bank
        backup_path = None if args.output else make_backup(args.bank)
        write_json(output_path, merged_bank)
        report["dry_run"] = False
        report["output_path"] = str(output_path)
        report["backup_path"] = str(backup_path) if backup_path else None

    write_json(report_path, report)

    summary = report["summary"]
    print(f"Merged: {summary['merged_count']}")
    print(f"Skipped: {summary['skipped_count']}")
    print(f"Needs review: {summary['needs_review_count']}")
    print(f"Report: {report_path}")


if __name__ == "__main__":
    main()

