import { getSupabase } from "./supabase/client";

export const feedbackRequestTypes = ["subject", "paper", "feature", "general", "other"] as const;
export type FeedbackRequestType = typeof feedbackRequestTypes[number];

export const feedbackRequestTypeLabels: Record<FeedbackRequestType, string> = {
  subject: "Request a subject",
  paper: "Request a paper",
  feature: "Suggest a feature",
  general: "General feedback",
  other: "Other",
};

export const feedbackSubjects = ["physics", "chemistry", "biology", "mathematics", "additional_mathematics", "other"] as const;
export type FeedbackSubject = typeof feedbackSubjects[number];
export const feedbackSubjectLabels: Record<FeedbackSubject, string> = {
  physics: "Physics",
  chemistry: "Chemistry",
  biology: "Biology",
  mathematics: "Mathematics",
  additional_mathematics: "Additional Mathematics",
  other: "Other",
};

export const feedbackPapers = ["paper_1", "paper_2", "other"] as const;
export type FeedbackPaper = typeof feedbackPapers[number];
export const feedbackPaperLabels: Record<FeedbackPaper, string> = { paper_1: "Paper 1", paper_2: "Paper 2", other: "Other" };

export function validateFeedbackRequest(input: { requestType: string; subject?: string; paper?: string; details: string }) {
  if (!feedbackRequestTypes.includes(input.requestType as FeedbackRequestType)) return "Choose a request type.";
  if (input.subject && !feedbackSubjects.includes(input.subject as FeedbackSubject)) return "Choose a valid subject.";
  if (input.paper && !feedbackPapers.includes(input.paper as FeedbackPaper)) return "Choose a valid paper.";
  if (input.subject && !["subject", "paper"].includes(input.requestType)) return "Subject is not valid for this request type.";
  if (input.paper && input.requestType !== "paper") return "Paper is not valid for this request type.";
  if (input.details.trim().length > 1000) return "Details must be 1,000 characters or fewer.";
  return null;
}

export async function submitFeedbackRequest(input: { requestType: FeedbackRequestType; subject?: FeedbackSubject | null; paper?: FeedbackPaper | null; details: string }) {
  const validationError = validateFeedbackRequest({ requestType: input.requestType, subject: input.subject ?? "", paper: input.paper ?? "", details: input.details });
  if (validationError) throw new Error(validationError);
  const { data, error } = await getSupabase().rpc("submit_feedback_request", {
    p_request_type: input.requestType,
    p_subject: input.subject || null,
    p_paper: input.paper || null,
    p_details: input.details.trim() || null,
  });
  if (error) throw error;
  if (!data) throw new Error("Your feedback could not be confirmed. Please try again.");
  return String(data);
}
