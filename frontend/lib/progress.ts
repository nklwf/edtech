import type { ChapterProgress, DifficultyProgress, PracticeSessionRecord, ProgressSummary } from "./progress-types";
import type { DifficultyLabel } from "./types";

const STORAGE_KEY = "spmcoach.practice.sessions.v1";

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function accuracy(correct: number, attempted: number) {
  return attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
}

function sortByCompletedAtDesc(a: PracticeSessionRecord, b: PracticeSessionRecord) {
  return new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime();
}

export function getPracticeSessions(): PracticeSessionRecord[] {
  if (!canUseStorage()) return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is PracticeSessionRecord => Boolean(item?.session_id && item?.completed_at && Array.isArray(item?.answers))).sort(sortByCompletedAtDesc);
  } catch {
    return [];
  }
}

export function savePracticeSession(session: PracticeSessionRecord) {
  if (!canUseStorage()) return;

  const existing = getPracticeSessions().filter((item) => item.session_id !== session.session_id);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify([session, ...existing]));
}

export function getSeenQuestionIds(sessions: PracticeSessionRecord[]) {
  return new Set(sessions.flatMap((session) => session.answers.map((answer) => answer.question_id)));
}

export function clearPracticeProgress() {
  if (!canUseStorage()) return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function createSessionId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `local_${crypto.randomUUID()}`;
  }
  return `local_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function summarizeProgress(sessions: PracticeSessionRecord[]): ProgressSummary {
  const sortedSessions = [...sessions].sort(sortByCompletedAtDesc);
  const chapterMap = new Map<string, { chapter_id: string; chapter: string; attempted: number; correct: number }>();
  const difficultyMap = new Map<DifficultyLabel, { difficulty: DifficultyLabel; attempted: number; correct: number }>();
  const recentMistakeRank = new Map<string, number>();

  let totalAnswered = 0;
  let totalCorrect = 0;
  let mistakeCount = 0;

  for (const [sessionIndex, session] of sortedSessions.entries()) {
    for (const answer of session.answers) {
      totalAnswered += 1;
      if (answer.is_correct) {
        totalCorrect += 1;
      } else {
        mistakeCount += 1;
        if (!recentMistakeRank.has(answer.chapter_id)) recentMistakeRank.set(answer.chapter_id, sessionIndex);
      }

      const chapter = chapterMap.get(answer.chapter_id) ?? { chapter_id: answer.chapter_id, chapter: answer.chapter, attempted: 0, correct: 0 };
      chapter.attempted += 1;
      if (answer.is_correct) chapter.correct += 1;
      chapterMap.set(answer.chapter_id, chapter);

      const difficulty = difficultyMap.get(answer.difficulty) ?? { difficulty: answer.difficulty, attempted: 0, correct: 0 };
      difficulty.attempted += 1;
      if (answer.is_correct) difficulty.correct += 1;
      difficultyMap.set(answer.difficulty, difficulty);
    }
  }

  const chapterProgress: ChapterProgress[] = [...chapterMap.values()]
    .map((item) => ({ ...item, accuracy: accuracy(item.correct, item.attempted) }))
    .sort((a, b) => b.attempted - a.attempted || a.chapter.localeCompare(b.chapter));

  const difficultyProgress: DifficultyProgress[] = [...difficultyMap.values()]
    .map((item) => ({ ...item, accuracy: accuracy(item.correct, item.attempted) }))
    .sort((a, b) => a.difficulty.localeCompare(b.difficulty));

  const rankedChapters = [...chapterProgress].filter((chapter) => chapter.attempted >= 3);
  const weakChapters = rankedChapters.filter((chapter) => chapter.accuracy < 100);

  return {
    sessions: sortedSessions,
    total_sessions: sortedSessions.length,
    total_answered: totalAnswered,
    total_correct: totalCorrect,
    overall_accuracy: accuracy(totalCorrect, totalAnswered),
    recent_sessions: sortedSessions.slice(0, 5),
    chapter_progress: chapterProgress,
    difficulty_progress: difficultyProgress,
    weak_chapters: [...weakChapters].sort((a, b) => a.accuracy - b.accuracy || (recentMistakeRank.get(a.chapter_id) ?? Number.MAX_SAFE_INTEGER) - (recentMistakeRank.get(b.chapter_id) ?? Number.MAX_SAFE_INTEGER) || b.attempted - a.attempted).slice(0, 3),
    strongest_chapters: [...rankedChapters].sort((a, b) => b.accuracy - a.accuracy || b.attempted - a.attempted).slice(0, 3),
    mistake_count: mistakeCount,
  };
}
