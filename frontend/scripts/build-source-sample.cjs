const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const frontendRoot = path.resolve(__dirname, '..');
const bankPath = path.join(root, 'data', 'processed', 'physics', 'physics_questions.json');
const publicRoot = path.join(frontendRoot, 'public', 'source-questions');
const outputPath = path.join(frontendRoot, 'lib', 'source-question-sample.json');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function publicAssetPath(sourceId, fileName) {
  return `/source-questions/${sourceId}/${fileName}`;
}

function increment(map, key) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

const bank = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
const questions = Array.isArray(bank.questions) ? bank.questions : [];
const problems = [];

if (!questions.length) {
  throw new Error(`No questions found in ${bankPath}`);
}

for (const question of questions) {
  if (!question.question_id) problems.push('Question missing question_id');
  if (!question.provenance?.source_id) problems.push(`${question.question_id}: missing provenance.source_id`);
  if (!question.provenance?.question_number) problems.push(`${question.question_id}: missing provenance.question_number`);
  if (!question.prompt?.images?.length && !question.prompt?.text) problems.push(`${question.question_id}: missing prompt image/text`);
  if (!question.answer?.correct_option) problems.push(`${question.question_id}: missing answer.correct_option`);
  if (!question.taxonomy?.chapter_id) problems.push(`${question.question_id}: missing taxonomy.chapter_id`);
  if (!question.difficulty?.label) problems.push(`${question.question_id}: missing difficulty.label`);
  if (!question.explanation) problems.push(`${question.question_id}: missing explanation`);
  if (question.explanation && !question.explanation.exam_tip) problems.push(`${question.question_id}: missing explanation.exam_tip`);
  if (question.explanation && !question.explanation.option_explanations) problems.push(`${question.question_id}: missing explanation.option_explanations`);
}

if (problems.length) {
  throw new Error(`Cannot export incomplete bank:\n${problems.slice(0, 50).join('\n')}${problems.length > 50 ? `\n...${problems.length - 50} more` : ''}`);
}

fs.rmSync(publicRoot, { recursive: true, force: true });
ensureDir(publicRoot);

const exported = questions.map((source) => {
  const sourceId = source.provenance.source_id;
  const copiedImages = source.prompt.images.map((relativeImagePath) => {
    const originalPath = path.join(root, relativeImagePath);
    if (!fs.existsSync(originalPath)) {
      throw new Error(`Missing crop for ${source.question_id}: ${relativeImagePath}`);
    }

    const fileName = path.basename(relativeImagePath);
    const destinationDir = path.join(publicRoot, sourceId);
    const destinationPath = path.join(destinationDir, fileName);
    ensureDir(destinationDir);
    fs.copyFileSync(originalPath, destinationPath);
    return publicAssetPath(sourceId, fileName);
  });

  return {
    ...source,
    prompt: {
      ...source.prompt,
      mode: source.prompt.images.length ? 'image' : source.prompt.mode,
      images: copiedImages,
      text: source.prompt.text ?? null,
    },
  };
});

fs.writeFileSync(outputPath, `${JSON.stringify(exported, null, 2)}\n`);

const bySource = new Map();
const byChapter = new Map();
const byDifficulty = new Map();
for (const question of exported) {
  increment(bySource, question.provenance.source_id);
  increment(byChapter, question.taxonomy.chapter_id);
  increment(byDifficulty, question.difficulty.label);
}

function printMap(title, map) {
  console.log(title);
  for (const [key, value] of [...map.entries()].sort(([a], [b]) => String(a).localeCompare(String(b)))) {
    console.log(`  ${key}: ${value}`);
  }
}

console.log(`Wrote ${exported.length} source questions to ${path.relative(frontendRoot, outputPath)}`);
console.log(`Copied assets to ${path.relative(frontendRoot, publicRoot)}`);
printMap('By source', bySource);
printMap('By chapter', byChapter);
printMap('By difficulty', byDifficulty);
