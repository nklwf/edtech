import { chapters } from "./mock-data";
import type { ProgressSummary } from "./progress-types";
import { sourceQuestionSample } from "./source-questions";
import type { Chapter, QuestionObject } from "./types";

export type PracticeRecommendation = {
  kind: "weak" | "new" | "mixed-unseen" | "mixed-review";
  chapterId: string | null;
  chapter: string | null;
  count: number;
  exposure: "unseen" | "mixed";
  accuracy?: number;
  attempted?: number;
  allPractisedPerfect?: boolean;
};

export function suggestPractice(
  summary: ProgressSummary,
  seenQuestionIds: Set<string>,
  questions: QuestionObject[] = sourceQuestionSample,
  chapterList: Chapter[] = chapters,
): PracticeRecommendation {
  const chapterQuestions = (chapterId: string) => questions.filter((question) => question.taxonomy.chapter_id === chapterId);
  const firstWeak = summary.weak_chapters.find((chapter) => chapter.accuracy < 100 && chapterQuestions(chapter.chapter_id).length > 0);
  if (firstWeak) {
    const available = chapterQuestions(firstWeak.chapter_id);
    const unseen = available.filter((question) => !seenQuestionIds.has(question.question_id));
    return {
      kind: "weak", chapterId: firstWeak.chapter_id, chapter: firstWeak.chapter,
      count: Math.min(10, unseen.length || available.length), exposure: unseen.length ? "unseen" : "mixed",
      accuracy: firstWeak.accuracy, attempted: firstWeak.attempted,
    };
  }

  if (summary.total_answered > 0) {
    const attempted = new Set(summary.chapter_progress.map((chapter) => chapter.chapter_id));
    for (const chapter of chapterList) {
      if (attempted.has(chapter.id)) continue;
      const unseen = chapterQuestions(chapter.id).filter((question) => !seenQuestionIds.has(question.question_id));
      if (unseen.length) return { kind: "new", chapterId: chapter.id, chapter: chapter.name, count: Math.min(10, unseen.length), exposure: "unseen", allPractisedPerfect: summary.chapter_progress.every((item) => item.accuracy === 100) };
    }
  }

  const unseen = questions.filter((question) => !seenQuestionIds.has(question.question_id));
  if (unseen.length) return { kind: "mixed-unseen", chapterId: null, chapter: null, count: Math.min(10, unseen.length), exposure: "unseen" };
  return { kind: "mixed-review", chapterId: null, chapter: null, count: Math.min(10, questions.length), exposure: "mixed" };
}

export function recommendationHref(recommendation: PracticeRecommendation) {
  const params = new URLSearchParams({ difficulty: "mixed", exposure: recommendation.exposure, count: String(recommendation.count) });
  if (recommendation.chapterId) params.set("chapter", recommendation.chapterId);
  return `/practice/session?${params.toString()}`;
}
