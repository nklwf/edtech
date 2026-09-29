import type { PracticeAnswerRecord, PracticeSessionRecord } from "./progress-types";
import type { MockExamState } from "./mock-exam-types";

export type MockMetadata = Omit<MockExamState, "answers" | "question_ids" | "mock_id">;
export type Completion = { session: PracticeSessionRecord; mock: MockMetadata | null };
export type SessionRow = {
  id: string; user_id: string; session_type: "practice" | "mock"; completed_at: string;
  session_config: PracticeSessionRecord["config"] | null; mock_metadata: MockMetadata | null;
};
export type AttemptRow = PracticeAnswerRecord & { session_id: string; question_index: number; user_id: string };

export function reconstructSessions(rows: SessionRow[], answers: AttemptRow[]): Completion[] {
  return rows.map((row) => {
    if (!row.session_config) throw new Error(`Missing configuration for session ${row.id}`);
    const ordered = answers.filter((a) => a.session_id === row.id && a.user_id === row.user_id).sort((a, b) => a.question_index - b.question_index);
    if (ordered.length !== row.session_config.delivered_count || ordered.some((a, i) => a.question_index !== i)) {
      throw new Error(`Incomplete attempt history for session ${row.id}`);
    }
    return { session: {
      session_id: row.id, completed_at: new Date(row.completed_at).toISOString(), config: row.session_config,
      answers: ordered.map((a) => ({ question_id: a.question_id, selected_option: a.selected_option, correct_option: a.correct_option, is_correct: a.is_correct, chapter_id: a.chapter_id, chapter: a.chapter, difficulty: a.difficulty })),
    }, mock: row.mock_metadata };
  });
}

export function reconstructMock(value: Completion): MockExamState | null {
  if (!value.mock) return null;
  return {
    ...value.mock, mock_id: value.session.session_id, status: "completed", completed_at: value.session.completed_at,
    question_ids: value.session.answers.map((a) => a.question_id),
    answers: Object.fromEntries(value.session.answers.filter((a) => a.selected_option !== null).map((a) => [a.question_id, a.selected_option!])),
  };
}

export function mergeCompletions(remote: Completion[], pending: Completion[]) {
  const merged = new Map(pending.map((value) => [value.session.session_id, value]));
  remote.forEach((value) => merged.set(value.session.session_id, value));
  return [...merged.values()].sort((a, b) => b.session.completed_at.localeCompare(a.session.completed_at) || a.session.session_id.localeCompare(b.session.session_id));
}
