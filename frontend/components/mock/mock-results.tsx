"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QuestionImage } from "@/components/practice/question-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAvailableOptions, getMockQuestions } from "@/lib/mock-exam";
import { loadCompletedMock } from "@/lib/progress-store";
import { useAuth } from "@/components/auth-provider";
import { ProgressStatus } from "@/components/progress-status";
import type { MockExamState } from "@/lib/mock-exam-types";
import type { DifficultyLabel } from "@/lib/types";
import { QuestionReportButton } from "@/components/question-report-button";

function percentage(correct: number, total: number) {
  return total ? Math.round((correct / total) * 100) : 0;
}

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function MockResults() {
  const searchParams = useSearchParams();
  const { user, loading: authLoading, error: authError } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [exam, setExam] = useState<MockExamState | null>(null);
  const [reviewIndex, setReviewIndex] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    let alive = true;
    setLoaded(false); setError(null);
    if (!user) { setExam(null); setLoaded(true); return; }
    loadCompletedMock(user.id, searchParams.get("id"))
      .then((result) => { if (alive) setExam(result); })
      .catch((problem: Error) => { if (alive) setError(problem.message); })
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [searchParams, user, authLoading, retry]);

  const questions = useMemo(() => exam ? getMockQuestions(exam) : [], [exam]);

  if (error || authError) return <ProgressStatus loading={false} error={error || authError} retry={() => setRetry((n) => n + 1)} />;
  if (!loaded) return <div className="rounded-md bg-muted p-6" role="status">Loading results...</div>;
  if (!exam || !questions.length) return <Card><CardContent className="space-y-4 p-6"><h1 className="text-2xl font-bold">No completed mock found</h1><p className="text-muted-foreground">Complete a mock exam to see its results and explanations.</p><Button asChild><Link href="/mock">Start a mock</Link></Button></CardContent></Card>;

  const correct = questions.filter((question) => exam.answers[question.question_id] === question.answer.correct_option).length;
  const answered = Object.keys(exam.answers).length;
  const unanswered = questions.length - answered;
  const accuracy = percentage(correct, questions.length);
  const completedAt = new Date(exam.completed_at ?? exam.updated_at).getTime();
  const durationSeconds = Math.max(0, Math.round((completedAt - new Date(exam.started_at).getTime()) / 1000));
  const reviewQuestion = questions[reviewIndex];

  const chapterRows = [...questions.reduce((rows, question) => {
    const current = rows.get(question.taxonomy.chapter_id) ?? { id: question.taxonomy.chapter_id, chapter: question.taxonomy.chapter, correct: 0, total: 0 };
    current.total += 1;
    if (exam.answers[question.question_id] === question.answer.correct_option) current.correct += 1;
    rows.set(question.taxonomy.chapter_id, current);
    return rows;
  }, new Map<string, { id: string; chapter: string; correct: number; total: number }>()).values()].sort((a, b) => percentage(a.correct, a.total) - percentage(b.correct, b.total));

  const difficultyRows = (["easy", "medium", "hard"] as DifficultyLabel[]).map((difficulty) => {
    const matches = questions.filter((question) => question.difficulty.label === difficulty);
    return { difficulty, total: matches.length, correct: matches.filter((question) => exam.answers[question.question_id] === question.answer.correct_option).length };
  });

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <Card><CardContent className="p-6"><p className="text-sm font-semibold uppercase tracking-wide text-primary">Mock results</p><h1 className="mt-2 text-4xl font-bold">{correct}/{questions.length}</h1><p className="mt-2 text-muted-foreground">{accuracy}% accuracy · {exam.mode} · {formatDuration(durationSeconds)}</p><div className="mt-5 grid grid-cols-2 gap-3 text-sm"><ResultStat label="Incorrect" value={String(answered - correct)} /><ResultStat label="Unanswered" value={String(unanswered)} /></div><div className="mt-5 flex flex-col gap-3"><Button asChild><Link href="/mock">New Mock</Link></Button><Button asChild variant="secondary"><Link href="/dashboard">Return to Dashboard</Link></Button></div></CardContent></Card>

        <div className="grid gap-5 md:grid-cols-2">
          <Card><CardHeader><CardTitle>Breakdown by chapter</CardTitle></CardHeader><CardContent className="space-y-4">{chapterRows.map((row) => <BreakdownRow key={row.id} label={row.chapter} correct={row.correct} total={row.total} />)}</CardContent></Card>
          <Card><CardHeader><CardTitle>Breakdown by difficulty</CardTitle></CardHeader><CardContent className="space-y-4">{difficultyRows.map((row) => <BreakdownRow key={row.difficulty} label={row.difficulty} correct={row.correct} total={row.total} />)}<div className="border-t border-border pt-4"><p className="text-sm font-semibold">Recommended revision</p><div className="mt-3 flex flex-col gap-2">{chapterRows.slice(0, 3).map((row) => <Button key={row.id} asChild variant="secondary" size="sm"><Link href={`/practice/session?chapter=${row.id}&difficulty=mixed&exposure=unseen&count=10`}>Practise {row.chapter}</Link></Button>)}</div></div></CardContent></Card>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Review your answers</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-10" aria-label="Choose a question to review">
            {questions.map((question, index) => {
              const selected = exam.answers[question.question_id];
              const isCorrect = selected === question.answer.correct_option;
              return <button key={question.question_id} type="button" onClick={() => setReviewIndex(index)} className={`h-10 rounded-md border text-sm font-semibold ${index === reviewIndex ? "border-primary bg-primary text-primary-foreground" : isCorrect ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-border bg-card"}`} aria-label={`Review question ${index + 1}`}>{index + 1}</button>;
            })}
          </div>

          <div className="border-t border-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-muted-foreground">Question {reviewIndex + 1}</p><h2 className="mt-1 text-lg font-semibold">{reviewQuestion.taxonomy.chapter}</h2></div><Badge>{reviewQuestion.difficulty.label}</Badge></div>
            {reviewQuestion.prompt.text ? <p className="mt-4 leading-7">{reviewQuestion.prompt.text}</p> : null}
            <div className="mt-4 space-y-3">{reviewQuestion.prompt.images.map((src, imageIndex) => <QuestionImage key={src} src={src} alt={`Question ${reviewIndex + 1}${reviewQuestion.prompt.images.length > 1 ? `, image ${imageIndex + 1}` : ""}`} />)}</div>
            <div className="mt-4 rounded-md bg-muted p-4 text-sm"><p>Your answer: <strong>{exam.answers[reviewQuestion.question_id] ?? "Unanswered"}</strong></p><p className="mt-1">Correct answer: <strong>{reviewQuestion.answer.correct_option}</strong></p></div>
            {reviewQuestion.explanation?.working ? <Explanation title="Working" text={reviewQuestion.explanation.working} /> : null}
            {reviewQuestion.explanation?.correct_answer_explanation ? <Explanation title="Explanation" text={reviewQuestion.explanation.correct_answer_explanation} /> : null}
            {reviewQuestion.explanation?.option_explanations ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{getAvailableOptions(reviewQuestion).map((option) => <div key={option} className="rounded-md border border-border p-3 text-sm"><span className="font-semibold">{option}</span><p className="mt-1 text-muted-foreground">{reviewQuestion.explanation?.option_explanations?.[option] ?? (option === reviewQuestion.answer.correct_option ? reviewQuestion.explanation?.correct_answer_explanation : "No additional explanation.")}</p></div>)}</div> : null}
            <div className="mt-4 flex justify-end"><QuestionReportButton question={reviewQuestion} selectedOption={exam.answers[reviewQuestion.question_id] ?? null} sessionId={exam.mock_id} context="mock" /></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ResultStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md bg-muted p-3"><div className="text-xl font-bold">{value}</div><div className="text-muted-foreground">{label}</div></div>;
}

function BreakdownRow({ label, correct, total }: { label: string; correct: number; total: number }) {
  const value = percentage(correct, total);
  return <div><div className="flex justify-between gap-3 text-sm"><span className="font-medium capitalize">{label}</span><span>{correct}/{total}</span></div><div className="mt-2 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${value}%` }} /></div></div>;
}

function Explanation({ title, text }: { title: string; text: string }) {
  return <div className="mt-4 rounded-md border border-border p-4 text-sm leading-6"><p className="font-semibold">{title}</p><p className="mt-1 text-muted-foreground">{text}</p></div>;
}
