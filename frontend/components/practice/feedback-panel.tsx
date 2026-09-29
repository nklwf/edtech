import { CheckCircle2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { CorrectOption, QuestionObject } from "@/lib/types";
import { QuestionReportButton } from "@/components/question-report-button";

const options: CorrectOption[] = ["A", "B", "C", "D"];

function hasExplanation(question: QuestionObject) {
  return Boolean(question.explanation?.working || question.explanation?.correct_answer_explanation || question.explanation?.option_explanations);
}

export function FeedbackPanel({ question, selected, sessionId }: { question: QuestionObject; selected: CorrectOption; sessionId?: string | null }) {
  const isCorrect = selected === question.answer.correct_option;
  const explanationAvailable = hasExplanation(question);
  const optionExplanations = question.explanation?.option_explanations;

  return (
    <Card className={isCorrect ? "border-emerald-200 bg-emerald-50" : "border-primary/30 bg-primary/5"}>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-2 font-semibold">
          {isCorrect ? <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" /> : <XCircle className="h-5 w-5 text-primary" aria-hidden="true" />}
          {isCorrect ? "Correct" : "Incorrect"}
        </div>

        <p className="text-sm">
          Correct option: <strong>{question.answer.correct_option}</strong>. Your answer: <strong>{selected}</strong>.
        </p>

        {question.explanation?.working ? (
          <div className="rounded-md bg-card p-3 text-sm leading-6">
            <p className="font-semibold text-foreground">Working</p>
            <p className="mt-1 text-muted-foreground">{question.explanation.working}</p>
          </div>
        ) : null}

        {question.explanation?.correct_answer_explanation ? (
          <div className="rounded-md bg-card p-3 text-sm leading-6">
            <p className="font-semibold text-foreground">Explanation</p>
            <p className="mt-1 text-muted-foreground">{question.explanation.correct_answer_explanation}</p>
          </div>
        ) : null}

        {optionExplanations ? (
          <div className="rounded-md bg-card p-3">
            <p className="text-sm font-semibold text-foreground">Option review</p>
            <div className="mt-3 grid gap-2">
              {options.map((option) => {
                const isCorrectOption = option === question.answer.correct_option;
                const isSelectedOption = option === selected;
                return (
                  <div key={option} className="rounded-md border border-border bg-background p-3 text-sm leading-6">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <Badge variant={isCorrectOption ? "primary" : undefined}>{option}</Badge>
                      {isCorrectOption ? <span className="font-medium text-emerald-700">Correct answer</span> : null}
                      {isSelectedOption && !isCorrectOption ? <span className="font-medium text-primary">Your answer</span> : null}
                    </div>
                    <p className="text-muted-foreground">{optionExplanations[option] ?? "This option is not present in the source question."}</p>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {!explanationAvailable ? <p className="rounded-md bg-card p-3 text-sm leading-6 text-muted-foreground">Detailed explanation coming soon.</p> : null}
        <div className="flex justify-end"><QuestionReportButton question={question} selectedOption={selected} sessionId={sessionId} context="practice" /></div>
      </CardContent>
    </Card>
  );
}
