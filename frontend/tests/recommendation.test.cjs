require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { suggestPractice, recommendationHref } = require('../lib/practice-recommendation.ts');
const { questionsForPracticeReview } = require('../lib/practice-review.ts');
const { summarizeProgress } = require('../lib/progress.ts');
const { completion } = require('./fixtures.cjs');

const chapterList = [
  { id: 'F4_C1', form: 4, name: 'Measurement' },
  { id: 'F4_C2', form: 4, name: 'Force and Motion I' },
];
const question = (id, chapterId, chapter, correct = 'A') => ({
  question_id: id, subject: 'physics', paper: 1, format: 'mcq',
  prompt: { mode: 'text', images: [], text: id }, options: { A: 'A', B: 'B', C: 'C', D: 'D' },
  answer: { correct_option: correct, verified: true }, taxonomy: { chapter_id: chapterId, chapter, form: 4 },
  difficulty: { label: 'easy' }, explanation: null,
});
const questions = [question('q1', 'F4_C1', 'Measurement'), question('q2', 'F4_C2', 'Force and Motion I')];

function perfectSession() {
  const session = completion('perfect', 3).session;
  session.answers.forEach((answer) => { answer.question_id = 'q1'; answer.chapter_id = 'F4_C1'; answer.chapter = 'Measurement'; answer.selected_option = 'A'; answer.correct_option = 'A'; answer.is_correct = true; });
  return session;
}

test('perfect practised chapters are not weak and lead to a new syllabus chapter', () => {
  const summary = summarizeProgress([perfectSession()]);
  assert.deepEqual(summary.weak_chapters, []);
  assert.equal(summary.strongest_chapters[0].accuracy, 100);
  const result = suggestPractice(summary, new Set(['q1']), questions, chapterList);
  assert.equal(result.kind, 'new');
  assert.equal(result.chapterId, 'F4_C2');
  assert.match(recommendationHref(result), /chapter=F4_C2/);
});

test('an eligible imperfect chapter remains the first recommendation', () => {
  const session = perfectSession();
  session.answers[0].selected_option = 'B'; session.answers[0].is_correct = false;
  const result = suggestPractice(summarizeProgress([session]), new Set(['q1']), questions, chapterList);
  assert.equal(result.kind, 'weak');
  assert.equal(result.chapterId, 'F4_C1');
  assert.equal(result.exposure, 'mixed');
});

test('recommendations fall back from new chapters to mixed unseen and then mixed review', () => {
  const session = perfectSession();
  session.answers.push({ ...session.answers[0], question_id: 'q2', chapter_id: 'F4_C2', chapter: 'Force and Motion I' });
  const summary = summarizeProgress([session]);
  assert.equal(suggestPractice(summary, new Set(['q1']), questions, chapterList).kind, 'mixed-unseen');
  assert.equal(suggestPractice(summary, new Set(['q1', 'q2']), questions, chapterList).kind, 'mixed-review');
});

test('practice review preserves session order and saved correct-answer snapshots', () => {
  const session = perfectSession();
  session.answers = [{ ...session.answers[0], question_id: 'q1', correct_option: 'B', selected_option: 'B', is_correct: true }];
  const items = questionsForPracticeReview(session, questions);
  assert.equal(items.length, 1);
  assert.equal(items[0].question.answer.correct_option, 'B');
  assert.equal(items[0].answer.selected_option, 'B');
});
