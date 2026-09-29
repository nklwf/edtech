import type { PracticeSessionRecord } from "./progress-types";
import { sourceQuestionSample } from "./source-questions";
import type { QuestionObject } from "./types";

export function questionsForPracticeReview(session: PracticeSessionRecord, questions: QuestionObject[] = sourceQuestionSample) {
  const byId = new Map(questions.map((question) => [question.question_id, question]));
  return session.answers.flatMap((answer) => {
    const question = byId.get(answer.question_id);
    if (!question) return [];
    return [{ question: { ...question, answer: { ...question.answer, correct_option: answer.correct_option } }, answer }];
  });
}
