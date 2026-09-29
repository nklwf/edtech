SPM LEARNING TOOL

Purpose: To build a structured SPM question database and generate original syllabus-aligned practice questions for Form 4 and Form 5 students. 

Current pipeline architecture:

Question Crop + Official Answer
	↓
Taxonomy Agent
        ↓
Difficulty Agent
        ↓
Explanation Agent
        ↓
Validation
        ↓
Question Database

The project intentionally does NOT use OCR/PDF reconstruction
as the canonical representation of source questions.
Question images are the source of visual truth.

Canonical question objects live in:

- `data/processed/physics/physics_questions.json`

The shared schema contract is implemented in:

- `src/schemas/question.py`

The same core object supports both manually cropped source questions and
future AI-generated questions. Source questions should reference one or more
crop images under `data/crops/physics/`; those original crop files should not
be modified by pipeline scripts.

Build deterministic source question objects with:

```powershell
& 'C:\Users\NK UK\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' src\ingestion\ingest_question_objects.py
```

This reads `data/crops/physics/` and `data/answer_keys/physics/`, writes the
processed bank to `data/processed/physics/physics_questions.json`, and writes
an ingestion report to `data/processed/physics/ingestion_report.json`.

Classify uncategorised source questions into chapter taxonomy batches with:

```powershell
& 'C:\Users\NK UK\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' src\taxonomy\classify_taxonomy.py --batch-size 20
```

This sends up to 20 question-image prompts per OpenRouter request, validates
the returned `chapter_id` against `data/taxonomy/physics/physics_taxonomy.json`,
writes the enriched bank to `data/processed/physics/physics_questions_classified.json`,
and writes an audit trail to `data/processed/physics/taxonomy_classification_audit.json`.
