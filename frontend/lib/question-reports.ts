import { getSupabase } from "./supabase/client";
import type { CorrectOption, QuestionObject } from "./types";

export const reportTypes = ["wrong_answer", "wrong_taxonomy", "wrong_explanation", "question_or_image", "typo_or_formatting", "other"] as const;
export type QuestionReportType = typeof reportTypes[number];
export type QuestionReportContext = "practice" | "mock";

export const reportTypeLabels: Record<QuestionReportType, string> = {
  wrong_answer: "Wrong correct answer",
  wrong_taxonomy: "Wrong chapter or taxonomy",
  wrong_explanation: "Incorrect or unclear explanation",
  question_or_image: "Question or image problem",
  typo_or_formatting: "Typo or formatting issue",
  other: "Something else",
};

export function validateQuestionReport(reportType: string, details: string) {
  if (!reportTypes.includes(reportType as QuestionReportType)) return "Choose what seems wrong.";
  if (details.trim().length > 1000) return "Your comment must be 1,000 characters or fewer.";
  return null;
}

export function buildQuestionReportSnapshot(question: QuestionObject, selectedOption: CorrectOption | null) {
  return {
    selected_option: selectedOption,
    correct_option: question.answer.correct_option,
    chapter_id: question.taxonomy.chapter_id,
    chapter: question.taxonomy.chapter,
    difficulty: question.difficulty.label,
    prompt_text: question.prompt.text,
    prompt_images: question.prompt.images,
    provenance: question.provenance ?? null,
  };
}

export async function submitQuestionReport(input: {
  question: QuestionObject;
  selectedOption: CorrectOption | null;
  sessionId?: string | null;
  context: QuestionReportContext;
  reportType: QuestionReportType;
  details: string;
}) {
  const validationError = validateQuestionReport(input.reportType, input.details);
  if (validationError) throw new Error(validationError);
  const { data, error } = await getSupabase().rpc("submit_question_report", {
    p_question_id: input.question.question_id,
    p_session_id: input.sessionId ?? null,
    p_context: input.context,
    p_report_type: input.reportType,
    p_details: input.details.trim() || null,
    p_question_context: buildQuestionReportSnapshot(input.question, input.selectedOption),
  });
  if (error) throw error;
  const result = Array.isArray(data) ? data[0] : data;
  if (!result?.report_id) throw new Error("The report could not be confirmed. Please try again.");
  return { id: String(result.report_id), duplicate: Boolean(result.duplicate) };
}
