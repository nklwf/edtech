"""Core question schema for SPMCoach.

This module defines the shared object used for both source questions and
future AI-generated questions. It intentionally does not perform OCR or PDF
parsing; question images remain the canonical visual source.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Literal


CorrectOption = Literal["A", "B", "C", "D"]
Format = Literal["mcq"]
PromptMode = Literal["image", "text", "mixed"]
ProvenanceType = Literal["source", "generated"]
QualityStatus = Literal["unreviewed", "approved", "needs_review", "rejected"]
SourceType = Literal["spm", "trial", "other"]


@dataclass(frozen=True)
class Prompt:
    mode: PromptMode
    images: list[str] = field(default_factory=list)
    text: str | None = None


@dataclass(frozen=True)
class Options:
    A: str | None = None
    B: str | None = None
    C: str | None = None
    D: str | None = None


@dataclass(frozen=True)
class Answer:
    correct_option: CorrectOption
    verified: bool = False


@dataclass(frozen=True)
class Explanation:
    working: str | None = None
    correct_answer_explanation: str | None = None
    option_explanations: dict[str, str] | None = None
    exam_tip: str | None = None


@dataclass(frozen=True)
class Difficulty:
    label: str | None = None
    score: float | None = None
    components: dict[str, Any] | None = None


@dataclass(frozen=True)
class Provenance:
    type: ProvenanceType
    source_id: str | None = None
    year: int | None = None
    source_type: SourceType | None = None
    state: str | None = None
    question_number: int | None = None
    reference_question_ids: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Quality:
    status: QualityStatus = "unreviewed"
    issues: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Question:
    question_id: str
    subject: str
    paper: int
    prompt: Prompt
    options: Options
    answer: Answer
    provenance: Provenance
    schema_version: str = "1.0"
    format: Format = "mcq"
    explanation: Explanation = field(default_factory=Explanation)
    taxonomy: dict[str, Any] | None = None
    difficulty: Difficulty = field(default_factory=Difficulty)
    generation: dict[str, Any] | None = None
    quality: Quality = field(default_factory=Quality)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def validate_question(question: dict[str, Any], seen_ids: set[str] | None = None) -> list[str]:
    """Return validation errors for one question object."""
    errors: list[str] = []

    question_id = question.get("question_id")
    if not isinstance(question_id, str) or not question_id.strip():
        errors.append("question_id must be a non-empty string")
    elif seen_ids is not None:
        if question_id in seen_ids:
            errors.append(f"question_id must be unique: {question_id}")
        seen_ids.add(question_id)

    if question.get("schema_version") != "1.0":
        errors.append("schema_version must be '1.0'")
    if question.get("subject") != "physics":
        errors.append("subject must be 'physics'")
    if question.get("paper") != 1:
        errors.append("paper must be 1")
    if question.get("format") != "mcq":
        errors.append("format must be 'mcq'")

    prompt = question.get("prompt")
    if not isinstance(prompt, dict):
        errors.append("prompt must be an object")
    else:
        if prompt.get("mode") not in {"image", "text", "mixed"}:
            errors.append("prompt.mode must be image, text, or mixed")
        images = prompt.get("images")
        if not isinstance(images, list) or not all(isinstance(path, str) and path for path in images):
            errors.append("prompt.images must be an array of non-empty strings")
        text = prompt.get("text")
        if text is not None and not isinstance(text, str):
            errors.append("prompt.text must be null or a string")
        if prompt.get("mode") == "image" and not images:
            errors.append("prompt.images must contain at least one image when mode is image")
        if prompt.get("mode") == "text" and not text:
            errors.append("prompt.text must be present when mode is text")

    options = question.get("options")
    if not isinstance(options, dict):
        errors.append("options must be an object")
    else:
        for key in ("A", "B", "C", "D"):
            if key not in options:
                errors.append(f"options.{key} is required")
            elif options[key] is not None and not isinstance(options[key], str):
                errors.append(f"options.{key} must be null or a string")

    answer = question.get("answer")
    if not isinstance(answer, dict):
        errors.append("answer must be an object")
    else:
        if answer.get("correct_option") not in {"A", "B", "C", "D"}:
            errors.append("answer.correct_option must be A, B, C, or D")
        if not isinstance(answer.get("verified"), bool):
            errors.append("answer.verified must be a boolean")

    explanation = question.get("explanation")
    if explanation is not None and not isinstance(explanation, dict):
        errors.append("explanation must be null or an object")

    taxonomy = question.get("taxonomy")
    if taxonomy is not None and not isinstance(taxonomy, dict):
        errors.append("taxonomy must be null or an object")

    difficulty = question.get("difficulty")
    if difficulty is not None and not isinstance(difficulty, dict):
        errors.append("difficulty must be null or an object")

    provenance = question.get("provenance")
    if not isinstance(provenance, dict):
        errors.append("provenance must be an object")
    else:
        if provenance.get("type") not in {"source", "generated"}:
            errors.append("provenance.type must be source or generated")
        source_type = provenance.get("source_type")
        if source_type is not None and source_type not in {"spm", "trial", "other"}:
            errors.append("provenance.source_type must be spm, trial, other, or null")
        question_number = provenance.get("question_number")
        if question_number is not None and not isinstance(question_number, int):
            errors.append("provenance.question_number must be null or an integer")
        refs = provenance.get("reference_question_ids")
        if not isinstance(refs, list) or not all(isinstance(item, str) for item in refs):
            errors.append("provenance.reference_question_ids must be an array of strings")

    generation = question.get("generation")
    if generation is not None and not isinstance(generation, dict):
        errors.append("generation must be null or an object")

    quality = question.get("quality")
    if not isinstance(quality, dict):
        errors.append("quality must be an object")
    else:
        if quality.get("status") not in {"unreviewed", "approved", "needs_review", "rejected"}:
            errors.append("quality.status must be unreviewed, approved, needs_review, or rejected")
        issues = quality.get("issues")
        if not isinstance(issues, list) or not all(isinstance(issue, str) for issue in issues):
            errors.append("quality.issues must be an array of strings")

    return errors


def validate_question_bank(bank: dict[str, Any]) -> list[str]:
    """Return validation errors for a processed question bank."""
    errors: list[str] = []
    if bank.get("schema_version") != "1.0":
        errors.append("bank.schema_version must be '1.0'")

    questions = bank.get("questions")
    if not isinstance(questions, list):
        return [*errors, "bank.questions must be an array"]

    seen_ids: set[str] = set()
    for index, question in enumerate(questions):
        if not isinstance(question, dict):
            errors.append(f"questions[{index}] must be an object")
            continue
        for error in validate_question(question, seen_ids):
            errors.append(f"questions[{index}]: {error}")
    return errors
