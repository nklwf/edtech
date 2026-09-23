import { getSeenQuestionIds } from "./progress";
import { sourceQuestionSample } from "./source-questions";
import type { MockExamMode, MockExamState } from "./mock-exam-types";
import type { CorrectOption, DifficultyLabel, QuestionObject } from "./types";

const ACTIVE_KEY = "spmcoach.mock.active.v1";
const HISTORY_KEY = "spmcoach.mock.history.v1";
export const MOCK_DURATION_SECONDS = 75 * 60;
export const MOCK_QUESTION_COUNT = 40;

const DIFFICULTY_TARGETS: Record<DifficultyLabel, number> = { easy: 16, medium: 18, hard: 6 };

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function hash(value: string) {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function seededShuffle<T>(items: T[], seed: string) {
  return [...items].sort((a, b) => hash(`${seed}:${JSON.stringify(a)}`) - hash(`${seed}:${JSON.stringify(b)}`));
}

function orderCandidates(questions: QuestionObject[], seen: Set<string>, seed: string) {
  const unseen = seededShuffle(questions.filter((question) => !seen.has(question.question_id)), `${seed}:unseen`);
  const previous = seededShuffle(questions.filter((question) => seen.has(question.question_id)), `${seed}:seen`);
  return [...unseen, ...previous];
}

export function selectMockQuestions(seed: string, seen = getSeenQuestionIds()) {
  const ordered = orderCandidates(sourceQuestionSample, seen, seed);
  const selected: QuestionObject[] = [];
  const selectedIds = new Set<string>();
  const remaining = { ...DIFFICULTY_TARGETS };
  const chapterIds = seededShuffle([...new Set(ordered.map((question) => question.taxonomy.chapter_id))], `${seed}:chapters`);

  function add(question: QuestionObject | undefined) {
    if (!question || selectedIds.has(question.question_id) || selected.length >= MOCK_QUESTION_COUNT) return false;
    selected.push(question);
    selectedIds.add(question.question_id);
    remaining[question.difficulty.label] = Math.max(0, remaining[question.difficulty.label] - 1);
    return true;
  }

  for (const chapterId of chapterIds) {
    const neededDifficulty = (Object.entries(remaining) as Array<[DifficultyLabel, number]>).sort((a, b) => b[1] - a[1])[0]?.[0];
    add(ordered.find((question) => question.taxonomy.chapter_id === chapterId && question.difficulty.label === neededDifficulty && !selectedIds.has(question.question_id))
      ?? ordered.find((question) => question.taxonomy.chapter_id === chapterId && !selectedIds.has(question.question_id)));
  }

  for (const difficulty of ["easy", "medium", "hard"] as DifficultyLabel[]) {
    for (const question of ordered) {
      if (remaining[difficulty] <= 0) break;
      if (question.difficulty.label === difficulty) add(question);
    }
  }

  for (const question of ordered) add(question);
  return selected.slice(0, MOCK_QUESTION_COUNT);
}

export function createMockExam(mode: MockExamMode): MockExamState {
  const mockId = typeof crypto !== "undefined" && "randomUUID" in crypto ? `mock_${crypto.randomUUID()}` : `mock_${Date.now()}`;
  const now = new Date();
  const questions = selectMockQuestions(mockId);
  const exam: MockExamState = {
    mock_id: mockId,
    mode,
    status: "in_progress",
    started_at: now.toISOString(),
    updated_at: now.toISOString(),
    expires_at: mode === "timed" ? new Date(now.getTime() + MOCK_DURATION_SECONDS * 1000).toISOString() : null,
    completed_at: null,
    question_ids: questions.map((question) => question.question_id),
    answers: {},
    flagged_question_ids: [],
    current_index: 0,
  };
  saveActiveMockExam(exam);
  return exam;
}

export function getActiveMockExam(): MockExamState | null {
  if (!canUseStorage()) return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(ACTIVE_KEY) ?? "null") as MockExamState | null;
    return parsed?.status === "in_progress" && parsed.question_ids?.length === MOCK_QUESTION_COUNT ? parsed : null;
  } catch {
    return null;
  }
}

export function saveActiveMockExam(exam: MockExamState) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(ACTIVE_KEY, JSON.stringify({ ...exam, updated_at: new Date().toISOString() }));
}

export function completeMockExam(exam: MockExamState) {
  if (!canUseStorage()) return;
  const completed = { ...exam, status: "completed" as const, completed_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  const history = getMockExamHistory().filter((item) => item.mock_id !== completed.mock_id);
  window.localStorage.setItem(HISTORY_KEY, JSON.stringify([completed, ...history]));
  window.localStorage.removeItem(ACTIVE_KEY);
  return completed;
}

export function getMockExamHistory(): MockExamState[] {
  if (!canUseStorage()) return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is MockExamState => item?.status === "completed") : [];
  } catch {
    return [];
  }
}

export function getMockExamResult(mockId?: string | null) {
  const history = getMockExamHistory();
  return mockId ? history.find((item) => item.mock_id === mockId) ?? null : history[0] ?? null;
}

export function getMockQuestions(exam: MockExamState) {
  const byId = new Map(sourceQuestionSample.map((question) => [question.question_id, question]));
  return exam.question_ids.map((id) => byId.get(id)).filter((question): question is QuestionObject => Boolean(question));
}

export function getAvailableOptions(question: QuestionObject): CorrectOption[] {
  const hasOptionD = question.explanation?.option_explanations?.D !== null;
  return hasOptionD ? ["A", "B", "C", "D"] : ["A", "B", "C"];
}
