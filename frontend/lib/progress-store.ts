import { getSupabase } from "./supabase/client";
import { createProgressStore, type ProgressTransport } from "./progress-persistence";
import { reconstructSessions, reconstructMock, type AttemptRow, type Completion, type SessionRow } from "./progress-model";
import { getSeenQuestionIds } from "./progress";
import type { PracticeSessionRecord } from "./progress-types";
import type { MockExamState } from "./mock-exam-types";

export const PROGRESS_CHANGED = "spmcoach-progress-changed";
const changed = () => window.dispatchEvent(new Event(PROGRESS_CHANGED));
const transport: ProgressTransport = {
  async currentUserId() {
    const { data, error } = await getSupabase().auth.getSession();
    if (error) throw error;
    return data.session?.user.id ?? null;
  },
  async save(userId, value) {
    const { session, mock } = value;
    const { error } = await getSupabase().rpc("complete_session", {
      p_user_id: userId,
      p_session: { id: session.session_id, session_type: mock ? "mock" : "practice", completed_at: session.completed_at, session_config: session.config, mock_metadata: mock },
      p_answers: session.answers,
    }).abortSignal(AbortSignal.timeout(15000));
    if (error) throw error;
  },
  async load(userId) {
    const client = getSupabase();
    const rows: SessionRow[] = [];
    // Page every row; do not silently truncate a student’s history at the API limit.
    for (let offset = 0; ;) {
      const { data, error } = await client.from("sessions").select("id,user_id,session_type,completed_at,session_config,mock_metadata")
        .eq("user_id", userId).order("completed_at", { ascending: false }).order("id").range(offset, offset + 99);
      if (error) throw error;
      rows.push(...data as SessionRow[]);
      if (!data.length) break;
      offset += data.length;
    }
    const uniqueRows = [...new Map(rows.map((row) => [row.id, row])).values()];
    const answers: AttemptRow[] = [];
    for (let batch = 0; batch < uniqueRows.length; batch += 50) {
      const ids = uniqueRows.slice(batch, batch + 50).map((row) => row.id);
      for (let offset = 0; ;) {
        const { data, error } = await client.from("attempts")
          .select("session_id,user_id,question_index,question_id,selected_option,correct_option,is_correct,chapter_id,chapter,difficulty")
          .eq("user_id", userId).in("session_id", ids).order("session_id").order("question_index").range(offset, offset + 99);
        if (error) throw error;
        answers.push(...data as AttemptRow[]);
        if (!data.length) break;
        offset += data.length;
      }
    }
    return reconstructSessions(uniqueRows, answers);
  },
};
function store() { return createProgressStore(transport, window.localStorage); }
export async function saveCompletedPractice(userId: string, session: PracticeSessionRecord) {
  const result = await store().save(userId, { session, mock: null }); changed(); return result;
}
export async function saveCompletedMock(userId: string, session: PracticeSessionRecord, exam: MockExamState) {
  const mock = { mode: exam.mode, status: exam.status, started_at: exam.started_at, updated_at: exam.updated_at, expires_at: exam.expires_at, completed_at: exam.completed_at, flagged_question_ids: exam.flagged_question_ids, current_index: exam.current_index };
  const result = await store().save(userId, { session, mock }); changed(); return result;
}
export async function loadCompletions(userId: string): Promise<Completion[]> { return store().load(userId); }
export async function loadCompletedSessions(userId: string) { return (await loadCompletions(userId)).map((item) => item.session); }
export async function loadSeenQuestionIds(userId: string) { return getSeenQuestionIds(await loadCompletedSessions(userId)); }
export async function loadCompletedPractice(userId: string, id?: string | null) {
  const items = await loadCompletions(userId);
  const item = items.find((value) => !value.mock && (!id || value.session.session_id === id));
  return item?.session ?? null;
}
export async function loadCompletedMock(userId: string, id?: string | null) {
  const items = await loadCompletions(userId);
  const item = items.find((value) => value.mock && (!id || value.session.session_id === id));
  return item ? reconstructMock(item) : null;
}
export function pendingCount(userId: string) { return store().pending(userId).length; }
export async function retryPending(userId: string) { const results = await store().retry(userId); changed(); return results; }
