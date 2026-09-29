function completion(id = 'run-1', count = 5, mock = false) {
  const completed_at = '2026-09-26T12:00:00.000Z';
  return {
    session: {
      session_id: id, completed_at,
      config: { session_type: mock ? 'mock' : 'practice', subject: 'physics', paper: 1, chapter_id: null, chapter: 'All chapters', difficulty: 'mixed', requested_count: count, delivered_count: count },
      answers: Array.from({ length: count }, (_, i) => ({ question_id: `q${i}`, selected_option: i % 2 ? null : 'A', correct_option: 'A', is_correct: i % 2 === 0, chapter_id: 'F4_C1', chapter: 'Measurement', difficulty: 'easy' })),
    },
    mock: mock ? { mode: 'timed', status: 'completed', started_at: '2026-09-26T11:00:00.000Z', updated_at: completed_at, expires_at: completed_at, completed_at, flagged_question_ids: [], current_index: count - 1 } : null,
  };
}
class MemoryStorage {
  data = new Map();
  get length() { return this.data.size; }
  key(index) { return [...this.data.keys()][index] ?? null; }
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, value); }
  removeItem(key) { this.data.delete(key); }
}
module.exports = { completion, MemoryStorage };
