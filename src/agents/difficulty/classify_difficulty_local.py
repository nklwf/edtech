"""Propose local difficulty labels for source QuestionObjects.

This is an audit-first deterministic classifier. It does not call an LLM, OCR
images, parse PDFs, or modify crop files. It uses the existing structured
question bank plus previously extracted text/options metadata from the old
spmtool bank as local signals for the rubric dimensions.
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


ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.schemas.question import validate_question_bank


DEFAULT_INPUT = ROOT / "data" / "processed" / "physics" / "physics_questions.json"
DEFAULT_RUBRIC = ROOT / "src" / "agents" / "difficulty" / "difficulty_classification.json"
DEFAULT_AUDIT = ROOT / "data" / "processed" / "physics" / "local_difficulty_classification_audit.json"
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

DIMENSIONS = (
    "concept_complexity",
    "reasoning_steps",
    "mathematical_complexity",
    "interpretation_burden",
    "distractor_subtlety",
)


def load_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def write_json_atomic(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp_path.replace(path)


def normalise_source_id(value: str | None) -> str | None:
    if not value:
        return None
    return value.strip().lower().replace("-", "_").replace(" ", "_")


def source_id_from_old_question(question: dict[str, Any]) -> str | None:
    year = question.get("year")
    if year in {2021, 2022, 2024}:
        return f"spm_{year}"

    source_text = json.dumps(question.get("source"), ensure_ascii=False).lower()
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


def build_old_lookup(old_questions: list[dict[str, Any]]) -> dict[tuple[str, int], dict[str, Any]]:
    grouped: dict[tuple[str, int], list[dict[str, Any]]] = defaultdict(list)
    for old_question in old_questions:
        key = question_key(source_id_from_old_question(old_question), old_question.get("question_number"))
        if key is not None:
            grouped[key].append(old_question)
    return {key: matches[0] for key, matches in grouped.items()}


def word_count(text: str) -> int:
    return len(re.findall(r"[A-Za-zÀ-ÿ0-9]+", text))


def number_count(text: str) -> int:
    return len(re.findall(r"(?<![A-Za-z])\d+(?:\.\d+)?", text))


def option_text(options: Any) -> list[str]:
    if not isinstance(options, dict):
        return []
    return [str(options.get(letter) or "") for letter in ("A", "B", "C", "D")]


def numeric_options(options: list[str]) -> list[float]:
    values: list[float] = []
    for option in options:
        match = re.search(r"[-+]?\d+(?:\.\d+)?", option)
        if match:
            values.append(float(match.group(0)))
    return values


def clamp_score(value: int) -> int:
    return max(0, min(2, value))


def band_for_score(score: int, rubric: dict[str, Any]) -> str:
    for label, bounds in rubric["difficulty_bands"].items():
        if bounds["min"] <= score <= bounds["max"]:
            return label
    raise ValueError(f"score {score} does not fit any difficulty band")


def classify_one(question: dict[str, Any], old_question: dict[str, Any] | None, rubric: dict[str, Any]) -> dict[str, Any]:
    text = str((old_question or {}).get("question_text") or "")
    raw_text = str((old_question or {}).get("raw_text") or "")
    options = option_text((old_question or {}).get("options"))
    joined_options = " ".join(options)
    haystack = f"{text} {joined_options}".lower()
    full_text = f"{text} {raw_text} {joined_options}"
    taxonomy = question.get("taxonomy") or {}
    chapter_id = taxonomy.get("chapter_id")
    # The canonical SPMCoach prompt is an image crop for every source question.
    # That does not mean the question itself contains a diagram/graph/table.
    has_visual = bool((old_question or {}).get("has_visual"))
    visual_type = str((old_question or {}).get("visual_type") or "").lower()

    reasons: list[str] = []
    uncertainty: list[str] = []

    if not old_question:
        uncertainty.append("no_local_text_metadata")

    concept = 0
    if chapter_id in {"F4_C2", "F4_C4", "F4_C5", "F4_C6", "F5_C1", "F5_C2", "F5_C3", "F5_C4", "F5_C5", "F5_C6", "F5_C7"}:
        concept = 1
        reasons.append("chapter normally requires application rather than pure recall")
    if any(term in haystack for term in ("compare", "relationship", "which statement", "which graph", "not", "except", "combination", "arrangement", "sequence")):
        concept = max(concept, 1)
        reasons.append("wording asks for comparison, relationship, exception, or statement evaluation")
    if any(term in haystack for term in ("einstein", "photoelectric", "bernoulli", "pascal", "transformer", "electromagnetic induction", "interference", "diffraction")):
        concept = max(concept, 2)
        reasons.append("topic keyword suggests a conceptually subtle area")
    if any(term in haystack for term in ("base quantity", "si unit", "symbol", "unit", "definition")) and number_count(full_text) <= 2:
        concept = min(concept, 1)
        reasons.append("recall-style measurement wording limits concept score")

    reasoning = 0
    if any(term in haystack for term in ("calculate", "determine", "find", "what is the value", "apakah nilai", "berapakah")):
        reasoning = 1
        reasons.append("requires solving for a requested value")
    if any(term in haystack for term in ("which statement", "which graph", "relationship", "increases", "decreases", "correct")) and has_visual:
        reasoning = max(reasoning, 1)
        reasons.append("requires connecting context/representation to an option")
    if number_count(full_text) >= 4 or any(term in haystack for term in ("resultant", "efficiency", "gradient", "area under", "half-life", "internal resistance")):
        reasoning = max(reasoning, 2)
        reasons.append("multiple quantities or multi-link physics keyword present")

    math_score = 0
    if number_count(full_text) >= 2 or re.search(r"\\frac|=|\^|ms|kg| n\\b| v\\b| f\\b| p\\b|\\omega", haystack):
        math_score = 1
        reasons.append("numeric/unit/formula signals present")
    if number_count(full_text) >= 5 or any(term in haystack for term in ("rearrange", "gradient", "area under", "efficiency", "resultant", "internal resistance")):
        math_score = 2
        reasons.append("multi-number or equation-combination signal present")
    if any(term in haystack for term in ("base quantity", "si unit", "definition")) and number_count(full_text) <= 2:
        math_score = 0
        reasons.append("recall wording overrides calculation signal")

    interpretation = 0
    if has_visual or visual_type in {"diagram", "graph", "table"}:
        interpretation = 1
        reasons.append("question uses a visual/table/graph context")
    if visual_type in {"graph", "table"} or any(term in haystack for term in ("graph", "table", "rajah", "diagram", "jadual")):
        interpretation = max(interpretation, 1)
    if any(term in haystack for term in ("graph", "gradient", "area under", "relationship", "arrangement", "sequence")) or visual_type == "graph":
        interpretation = max(interpretation, 2)
        reasons.append("representation likely requires extracting a relationship or ordering")

    distractor = 0
    numeric_values = numeric_options(options)
    if len(numeric_values) >= 3:
        distractor = 1
        reasons.append("numeric options create calculation distractors")
        if max(numeric_values) != min(numeric_values):
            spread = (max(numeric_values) - min(numeric_values)) / max(abs(max(numeric_values)), 1)
            if spread < 0.35:
                distractor = 2
                reasons.append("numeric options are close together")
    if any(term in haystack for term in ("not", "except", "incorrect", "bukan", "kecuali")):
        distractor = max(distractor, 2)
        reasons.append("negative/exclusion wording increases distractor subtlety")
    elif any(term in haystack for term in ("which statement", "correct", "relationship", "true")):
        distractor = max(distractor, 1)
        reasons.append("statement/relationship options are plausibly confusable")

    components = {
        "concept_complexity": clamp_score(concept),
        "reasoning_steps": clamp_score(reasoning),
        "mathematical_complexity": clamp_score(math_score),
        "interpretation_burden": clamp_score(interpretation),
        "distractor_subtlety": clamp_score(distractor),
    }
    total = sum(components.values())
    label = band_for_score(total, rubric)

    confidence = 0.82
    if not old_question or word_count(full_text) < 8:
        confidence -= 0.25
    if has_visual:
        confidence -= 0.08
    if any(value == 2 for value in components.values()):
        confidence -= 0.04
    if label == "medium" and total in {3, 4, 6, 7}:
        confidence -= 0.05
    confidence = round(max(0.35, min(0.9, confidence)), 2)
    if confidence < 0.72:
        uncertainty.append("low_heuristic_confidence")

    return {
        "label": label,
        "score": total,
        "components": components,
        "confidence": confidence,
        "reasons": reasons[:8],
        "uncertainty": uncertainty,
        "local_text_available": bool(old_question),
    }


def validate_rubric(rubric: dict[str, Any]) -> None:
    dimensions = rubric.get("dimensions")
    if not isinstance(dimensions, dict):
        raise ValueError("rubric.dimensions must be an object")
    for dimension in DIMENSIONS:
        config = dimensions.get(dimension)
        if not isinstance(config, dict):
            raise ValueError(f"missing rubric dimension: {dimension}")
        if config.get("min") != 0 or config.get("max") != 2:
            raise ValueError(f"{dimension} must have min 0 and max 2")
    if rubric.get("total_score") != {"min": 0, "max": 10}:
        raise ValueError("rubric.total_score must be min 0, max 10")


def append_issue(question: dict[str, Any], issue: str) -> None:
    quality = question.setdefault("quality", {})
    issues = quality.setdefault("issues", [])
    if issue not in issues:
        issues.append(issue)
    if quality.get("status") in {None, "unreviewed"}:
        quality["status"] = "needs_review"


def apply_audit_to_bank(bank: dict[str, Any], audit: dict[str, Any]) -> None:
    proposals = {item["question_id"]: item for item in audit["items"]}
    for question in bank["questions"]:
        proposal = proposals.get(question["question_id"])
        if not proposal:
            continue
        question["difficulty"] = {
            "label": proposal["difficulty"]["label"],
            "score": proposal["difficulty"]["score"],
            "components": proposal["difficulty"]["components"],
        }
        if proposal["status"] == "needs_review":
            append_issue(question, f"difficulty_low_confidence:{proposal['difficulty']['confidence']:.2f}")


def build_audit(
    bank: dict[str, Any],
    rubric: dict[str, Any],
    old_lookup: dict[tuple[str, int], dict[str, Any]],
    confidence_threshold: float,
) -> dict[str, Any]:
    items: list[dict[str, Any]] = []
    summary: Counter[str] = Counter()
    label_counts: Counter[str] = Counter()

    for question in bank["questions"]:
        provenance = question.get("provenance") or {}
        key = question_key(provenance.get("source_id"), provenance.get("question_number"))
        old_question = old_lookup.get(key) if key else None
        result = classify_one(question, old_question, rubric)
        status = "classified"
        if result["confidence"] < confidence_threshold or result["uncertainty"]:
            status = "needs_review"

        summary[status] += 1
        label_counts[result["label"]] += 1
        items.append(
            {
                "question_id": question["question_id"],
                "source_id": provenance.get("source_id"),
                "question_number": provenance.get("question_number"),
                "taxonomy": question.get("taxonomy"),
                "matched_old_question_id": (old_question or {}).get("id"),
                "status": status,
                "difficulty": result,
            }
        )

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "method": "local_deterministic_heuristic_from_rubric_and_existing_text_metadata",
        "rubric_version": rubric.get("rubric_version"),
        "confidence_threshold": confidence_threshold,
        "summary": {
            **dict(summary),
            "label_counts": dict(label_counts),
        },
        "items": items,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("--rubric", type=Path, default=DEFAULT_RUBRIC)
    parser.add_argument("--old-bank", type=Path, default=DEFAULT_OLD_BANK)
    parser.add_argument("--audit", type=Path, default=DEFAULT_AUDIT)
    parser.add_argument("--confidence-threshold", type=float, default=0.72)
    parser.add_argument("--apply", action="store_true", help="Write proposed difficulty fields into the question bank.")
    parser.add_argument("--no-backup", action="store_true")
    args = parser.parse_args()

    bank = load_json(args.input)
    rubric = load_json(args.rubric)
    validate_rubric(rubric)
    old_bank = load_json(args.old_bank)
    old_lookup = build_old_lookup(old_bank["questions"])

    audit = build_audit(bank, rubric, old_lookup, args.confidence_threshold)
    audit["old_bank"] = {
        "path": str(args.old_bank),
        "question_count": len(old_bank["questions"]),
        "lookup_count": len(old_lookup),
    }

    write_json_atomic(args.audit, audit)
    print(json.dumps(audit["summary"], indent=2, ensure_ascii=False))
    print(f"wrote audit: {args.audit}")

    if not args.apply:
        return

    apply_audit_to_bank(bank, audit)
    validation_errors = validate_question_bank(bank)
    if validation_errors:
        raise SystemExit(f"Refusing to write invalid bank: {validation_errors[:20]}")

    if not args.no_backup:
        backup_path = args.input.with_name(f"{args.input.stem}.before_local_difficulty{args.input.suffix}")
        shutil.copy2(args.input, backup_path)
        print(f"backup: {backup_path}")
    write_json_atomic(args.input, bank)
    print(f"wrote bank: {args.input}")


if __name__ == "__main__":
    main()
