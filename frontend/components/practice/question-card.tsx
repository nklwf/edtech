import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CorrectOption, QuestionObject } from "@/lib/types";
import { AnswerOption } from "./answer-option";
import { QuestionImage } from "./question-image";

const options: CorrectOption[] = ["A", "B", "C", "D"];

type Props = {
  question: QuestionObject;
  index: number;
  total: number;
  selected: CorrectOption | null;
  submitted: boolean;
  onSelect: (option: CorrectOption) => void;
};

export function QuestionCard({ question, index, total, selected, submitted, onSelect }: Props) {
  const isSourceQuestion = question.provenance?.type === "source";

  return (
    <Card className="shadow-none">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary">Question {index + 1} of {total}</Badge>
          <Badge>{question.taxonomy.chapter}</Badge>
          <Badge>{question.difficulty.label}</Badge>
          {isSourceQuestion ? <Badge>Source</Badge> : null}
        </div>
        <div>
          <CardTitle className="text-xl">Choose the best answer</CardTitle>
          {process.env.NODE_ENV !== "production" ? <p className="mt-2 text-xs text-muted-foreground">Question ID: {question.question_id}</p> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {question.prompt.text ? <p className="text-base leading-7 sm:text-lg">{question.prompt.text}</p> : null}
        {question.prompt.images.length ? (
          <div className="space-y-3">
            {question.prompt.images.map((src, imageIndex) => (
              <QuestionImage key={src} src={src} alt={`Question ${index + 1} source image ${imageIndex + 1}`} />
            ))}
          </div>
        ) : null}
        <div className="grid gap-3">
          {options.map((option) => {
            const state = submitted && option === question.answer.correct_option ? "correct" : submitted && option === selected ? "incorrect" : "neutral";
            return (
              <AnswerOption
                key={option}
                option={option}
                text={question.options[option] ?? option}
                selected={selected === option}
                disabled={submitted}
                state={state}
                onSelect={onSelect}
              />
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
