import type { CorrectOption, DifficultyLabel } from "./types";

export type PracticeDifficulty = DifficultyLabel | "mixed";
export type PracticeExposure = "unseen" | "seen" | "mixed";

export type PracticeSessionConfig = {
  session_type?: "practice" | "mock";
  subject: "physics";
  paper: 1;
  chapter_id: string | null;
  chapter: string;
  difficulty: PracticeDifficulty;
  exposure?: PracticeExposure;
  requested_count: number;
  delivered_count: number;
};

export type PracticeAnswerRecord = {
  question_id: string;
  selected_option: CorrectOption | null;
  correct_option: CorrectOption;
  is_correct: boolean;
  chapter_id: string;
  chapter: string;
  difficulty: DifficultyLabel;
};

export type PracticeSessionRecord = {
  session_id: string;
  completed_at: string;
  config: PracticeSessionConfig;
  answers: PracticeAnswerRecord[];
};

export type ChapterProgress = {
  chapter_id: string;
  chapter: string;
  attempted: number;
  correct: number;
  accuracy: number;
};

export type DifficultyProgress = {
  difficulty: DifficultyLabel;
  attempted: number;
  correct: number;
  accuracy: number;
};

export type ProgressSummary = {
  sessions: PracticeSessionRecord[];
  total_sessions: number;
  total_answered: number;
  total_correct: number;
  overall_accuracy: number;
  recent_sessions: PracticeSessionRecord[];
  chapter_progress: ChapterProgress[];
  difficulty_progress: DifficultyProgress[];
  weak_chapters: ChapterProgress[];
  strongest_chapters: ChapterProgress[];
  mistake_count: number;
};
