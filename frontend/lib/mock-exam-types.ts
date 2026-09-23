import type { CorrectOption } from "./types";

export type MockExamMode = "timed" | "untimed";
export type MockExamStatus = "in_progress" | "completed";

export type MockExamState = {
  mock_id: string;
  mode: MockExamMode;
  status: MockExamStatus;
  started_at: string;
  updated_at: string;
  expires_at: string | null;
  completed_at: string | null;
  question_ids: string[];
  answers: Partial<Record<string, CorrectOption>>;
  flagged_question_ids: string[];
  current_index: number;
};
