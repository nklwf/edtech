# Source Paper Explanation Prompt

You are generating explanations for SPM Physics Paper 1 multiple-choice questions.

I will provide:

1. the question paper or relevant pages from the question paper;
2. an answer source, either as an official mark scheme PDF/image or as extracted answer-key JSON/text.

Use the answer source as the ground truth for `correct_option`. Use the question paper to understand the question wording, options, diagrams, tables, graphs, and context. Do not change the answer unless the answer source is clearly inconsistent with the question; if that happens, keep the answer that best fits the physics and set `needs_review: true` with a short `review_note`.

Return JSON only. Do not include markdown fences, commentary, or prose outside the JSON.

## Required Output

Return one JSON object matching this structure:

{
  "source_id": "kelantan_2025",
  "subject": "physics",
  "paper": 1,
  "language": "english",
  "questions": [
    {
      "question_number": 1,
      "correct_option": "B",
      "explanation": {
        "working": null,
        "correct_answer_explanation": "Explain why the correct option is correct in clear English.",
        "option_explanations": {
          "A": "Explain why A is correct or incorrect.",
          "B": "Explain why B is correct or incorrect.",
          "C": "Explain why C is correct or incorrect.",
          "D": "Explain why D is correct or incorrect, or null if this option is not present in the source question."
        },
        "exam_tip": "A short hint a student could reveal before seeing the answer. Do not reveal the option letter directly."
      },
      "confidence": 0.95,
      "needs_review": false,
      "review_note": null
    }
  ]
}

## Rules

- Use English explanations, even if the paper is bilingual.
- Use the answer source as the ground truth for `correct_option`.
- If I provide both an official mark scheme and extracted answer-key JSON/text, prefer the extracted JSON/text for answer lookup because it is easier to map by question number.
- Include every question you can clearly read and match to an answer.
- Do not invent missing questions.
- If a question is unreadable, omit it rather than guessing.
- `correct_option` must be exactly one of `A`, `B`, `C`, or `D`.
- `question_number` must be the original exam question number.
- `working` should contain calculations or step-by-step reasoning when useful; otherwise use null.
- `correct_answer_explanation` should explain the core concept behind the answer.
- `option_explanations` must include all four keys: `A`, `B`, `C`, and `D`.
- If the source question genuinely has fewer than four options, keep the missing option key and set its value to null.
- `exam_tip` should help a stuck student think about the question without revealing the answer directly.
- Set `needs_review: true` when the diagram, answer source, question wording, or option set is unclear or inconsistent.
- Keep explanations concise, student-friendly, and exam-focused.
