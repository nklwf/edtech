require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { completion, MemoryStorage } = require('./fixtures.cjs');
const { createProgressStore } = require('../lib/progress-persistence.ts');
const { reconstructSessions, reconstructMock, mergeCompletions } = require('../lib/progress-model.ts');
const { activeMockKey } = require('../lib/local-progress.ts');
const { summarizeProgress, getSeenQuestionIds } = require('../lib/progress.ts');

function harness() {
  let current = 'user-a';
  const rows = new Map();
  const storage = new MemoryStorage();
  let failure = false;
  const transport = {
    currentUserId: async () => current,
    save: async (user, value) => {
      if (failure) throw new Error('offline');
      const previous = rows.get(value.session.session_id);
      if (previous && JSON.stringify(previous) !== JSON.stringify({ user, value })) throw new Error('conflict');
      rows.set(value.session.session_id, { user, value: structuredClone(value) });
    },
    load: async (user) => [...rows.values()].filter((r) => r.user === user).map((r) => r.value),
  };
  return { storage, rows, transport, store: createProgressStore(transport, storage), fail: (v) => failure = v, switchUser: (v) => current = v };
}

test('new runs preserve repeats; identical retries are idempotent through adapter', async () => {
  const h = harness();
  assert.equal((await h.store.save('user-a', completion())).synced, true);
  await h.store.save('user-a', completion());
  await h.store.save('user-a', completion('run-2'));
  assert.equal(h.rows.size, 2);
  assert.equal([...h.rows.values()].flatMap((r) => r.value.session.answers).length, 10);
  assert.equal(h.store.pending('user-a').length, 0);
});
test('conflicting ID stays pending and is not overwritten', async () => {
  const h = harness(); await h.store.save('user-a', completion());
  const changed = completion(); changed.session.answers[0].chapter = 'Changed';
  assert.equal((await h.store.save('user-a', changed)).synced, false);
  assert.equal(h.rows.get('run-1').value.session.answers[0].chapter, 'Measurement');
  assert.equal(h.store.pending('user-a').length, 1);
});
test('failed save survives a new store instance; retry restores exactly one completion', async () => {
  const h = harness(); h.fail(true);
  assert.equal((await h.store.save('user-a', completion())).synced, false);
  h.fail(false);
  const restored = createProgressStore(h.transport, h.storage);
  await restored.retry('user-a'); await restored.retry('user-a');
  assert.equal(h.rows.size, 1); assert.equal(restored.pending('user-a').length, 0);
});
test('account switching never sends another owner’s pending progress', async () => {
  const h = harness(); h.fail(true); await h.store.save('user-a', completion());
  h.fail(false); h.switchUser('user-b');
  assert.deepEqual(await h.store.load('user-b'), []);
  assert.equal((await h.store.retry('user-a'))[0].synced, false);
  assert.equal(h.rows.size, 0); assert.equal(h.store.pending('user-a').length, 1);
});
test('stale reads reject when the account changes during the request', async () => {
  const h = harness();
  h.transport.load = async () => { h.switchUser('user-b'); return [completion()]; };
  await assert.rejects(h.store.load('user-a'), /Account changed/);
});
test('40-question mock includes unanswered occurrences and supersedes only its owner’s draft', async () => {
  const h = harness(); const value = completion('mock-1', 40, true);
  h.storage.setItem(activeMockKey('user-a'), JSON.stringify({ mock_id: 'mock-1' }));
  h.storage.setItem(activeMockKey('user-b'), JSON.stringify({ mock_id: 'mock-other' }));
  h.fail(true); await h.store.save('user-a', value);
  assert.equal(h.storage.getItem(activeMockKey('user-a')), null);
  assert.ok(h.storage.getItem(activeMockKey('user-b')));
  const mock = reconstructMock((await h.store.pending('user-a'))[0]);
  assert.equal(mock.question_ids.length, 40); assert.equal(Object.keys(mock.answers).length, 20);
  assert.equal(value.session.answers.filter((a) => !a.is_correct).length, 20);
});
test('legacy keys are never touched and storage failure prevents pretending a save succeeded', async () => {
  const h = harness();
  for (const key of ['spmcoach.practice.sessions.v1', 'spmcoach.mock.history.v1', 'spmcoach.mock.active.v1']) h.storage.setItem(key, 'original');
  await h.store.save('user-a', completion());
  assert.equal(h.storage.getItem('spmcoach.practice.sessions.v1'), 'original');
  assert.equal(h.storage.getItem('spmcoach.mock.history.v1'), 'original');
  assert.equal(h.storage.getItem('spmcoach.mock.active.v1'), 'original');
  h.storage.setItem = () => { throw new Error('quota exceeded'); };
  await assert.rejects(h.store.save('user-a', completion('next')), /quota/);
  assert.equal(h.rows.size, 1);
});
test('database reconstruction preserves complete progress output and seen IDs', () => {
  const values = [completion(), completion('mock', 40, true)];
  const rows = values.map(({ session, mock }) => ({ id: session.session_id, user_id: 'a', session_type: mock ? 'mock' : 'practice', completed_at: session.completed_at, session_config: session.config, mock_metadata: mock }));
  const attempts = values.flatMap(({ session }) => session.answers.map((a, i) => ({ ...a, session_id: session.session_id, user_id: 'a', question_index: i })));
  const restored = reconstructSessions(rows, attempts.reverse()).map((v) => v.session);
  assert.deepEqual(summarizeProgress(restored), summarizeProgress(values.map((v) => v.session)));
  assert.deepEqual(getSeenQuestionIds(restored), new Set(Array.from({ length: 40 }, (_, i) => `q${i}`)));
  assert.throws(() => reconstructSessions(rows, []), /Incomplete/);
});
test('minimum count, overlapping lists and ranking tie breaks remain unchanged', () => {
  const recent = completion('recent', 6).session;
  recent.answers.forEach((a, i) => { a.chapter_id = i < 3 ? 'B' : 'C'; a.chapter = a.chapter_id; a.is_correct = i % 3 !== 0; a.selected_option = a.is_correct ? 'A' : null; });
  const old = completion('old', 3).session; old.completed_at = '2026-09-25T12:00:00.000Z';
  old.answers.forEach((a, i) => { a.chapter_id = 'A'; a.chapter = 'A'; a.is_correct = i !== 0; });
  const tooFew = completion('few', 2).session; tooFew.answers.forEach((a) => { a.chapter_id = 'D'; });
  const summary = summarizeProgress([old, recent, tooFew]);
  assert.deepEqual(summary.weak_chapters.map((c) => c.chapter_id), ['B', 'C', 'A']);
  assert.deepEqual(summary.strongest_chapters.map((c) => c.chapter_id), ['A', 'B', 'C']);
  assert.equal(summary.chapter_progress.find((c) => c.chapter_id === 'A').accuracy, 67);
});
test('acknowledged remote history wins over a pending copy', () => {
  const remote = completion(); const pending = completion(); pending.session.answers[0].chapter = 'outdated';
  assert.deepEqual(mergeCompletions([remote], [pending]), [remote]);
});
test('active mock helpers only return the requested owner’s draft', () => {
  const { getActiveMockExam, saveActiveMockExam } = require('../lib/mock-exam.ts');
  const storage = new MemoryStorage(); global.window = { localStorage: storage };
  const mock = reconstructMock(completion('mock-local', 40, true)); mock.status = 'in_progress';
  saveActiveMockExam(mock, 'user-a');
  assert.equal(getActiveMockExam('user-a').mock_id, 'mock-local');
  assert.equal(getActiveMockExam('user-b'), null);
  delete global.window;
});
