export type CorrectOption = "A" | "B" | "C" | "D";
export type DifficultyLabel = "easy" | "medium" | "hard";

export type QuestionObject = {
  question_id: string;
  schema_version?: "1.0";
  subject: "physics";
  paper: 1;
  format: "mcq";
  prompt: {
    mode: "text" | "image" | "mixed";
    images: string[];
    text: string | null;
  };
  options: Record<CorrectOption, string | null>;
  answer: {
    correct_option: CorrectOption;
    verified: boolean;
  };
  taxonomy: {
    chapter_id: string;
    chapter: string;
    form?: number;
    confidence?: number;
  };
  difficulty: {
    label: DifficultyLabel;
    score?: number;
    components?: Record<string, number>;
  };
  explanation: {
    working?: string | null;
    correct_answer_explanation?: string | null;
    option_explanations?: Partial<Record<CorrectOption, string | null>> | null;
    exam_tip?: string | null;
  } | null;
  provenance?: {
    type?: "source" | "generated" | string;
    source_id?: string | null;
    year?: number | null;
    source_type?: "spm" | "trial" | "other" | string;
    state?: string | null;
    question_number?: number | null;
    reference_question_ids?: string[];
  };
  generation?: unknown;
  quality?: {
    status?: string;
    issues?: string[];
  };
};

export type Chapter = {
  id: string;
  form: 4 | 5;
  name: string;
  accuracy: number;
  attempted: number;
};
