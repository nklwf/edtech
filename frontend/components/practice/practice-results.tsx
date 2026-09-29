"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { ProgressStatus } from "@/components/progress-status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loadCompletedPractice } from "@/lib/progress-store";
import type { PracticeSessionRecord } from "@/lib/progress-types";
import { questionsForPracticeReview } from "@/lib/practice-review";
import { FeedbackPanel } from "./feedback-panel";
import { QuestionCard } from "./question-card";

export function PracticeResults() {
  const searchParams = useSearchParams();
  const { user, loading: authLoading, error: authError } = useAuth();
  const [session, setSession] = useState<PracticeSessionRecord | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [reviewIndex, setReviewIndex] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    setLoaded(false); setError(null);
    if (!user) { setSession(null); setLoaded(true); return; }
    loadCompletedPractice(user.id, searchParams.get("id"))
      .then((value) => { if (active) setSession(value); })
      .catch((problem: Error) => { if (active) setError(problem.message); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [authLoading, retry, searchParams, user]);

  const reviewItems = useMemo(() => session ? questionsForPracticeReview(session) : [], [session]);
  if (error || authError) return <ProgressStatus loading={false} error={error || authError} retry={() => setRetry((value) => value + 1)} />;
  if (!loaded) return <div className="rounded-md bg-muted p-6" role="status">Loading results…</div>;
  if (!session || !reviewItems.length) return <Card><CardContent className="space-y-4 p-6"><h1 className="text-2xl font-bold">No completed practice found</h1><p className="text-muted-foreground">Complete a practice session to review its questions and explanations.</p><Button asChild><Link href="/practice">Start practice</Link></Button></CardContent></Card>;

  const score = session.answers.filter((answer) => answer.is_correct).length;
  const percentage = Math.round((score / session.answers.length) * 100);
  const current = reviewItems[Math.min(reviewIndex, reviewItems.length - 1)];
  const selected = current.answer.selected_option;

  return <div className="space-y-5">
    <Card><CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold uppercase tracking-wide text-primary">Practice results</p><h1 className="mt-2 text-3xl font-bold">{score}/{session.answers.length} correct</h1><p className="mt-2 text-muted-foreground">{percentage}% accuracy · {session.config.chapter}</p></div><div className="flex flex-col gap-3 sm:min-w-48"><Button asChild><Link href="/practice">New Practice</Link></Button><Button asChild variant="secondary"><Link href="/dashboard">Return to Dashboard</Link></Button></div></CardContent></Card>
    <Card>
      <CardHeader><CardTitle>Review your answers</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-10" aria-label="Choose a question to review">
          {reviewItems.map(({ answer }, index) => <button key={`${answer.question_id}-${index}`} type="button" onClick={() => setReviewIndex(index)} className={`h-10 rounded-md border text-sm font-semibold ${index === reviewIndex ? "border-primary bg-primary text-primary-foreground" : answer.is_correct ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-primary/30 bg-primary/5 text-primary"}`} aria-label={`Review question ${index + 1}`}>{index + 1}</button>)}
        </div>
        <QuestionCard question={current.question} index={reviewIndex} total={reviewItems.length} selected={selected} submitted onSelect={() => undefined} />
        {selected ? <FeedbackPanel question={current.question} selected={selected} sessionId={session.session_id} /> : <p className="rounded-md bg-muted p-4 text-sm text-muted-foreground">No answer was recorded for this question. The correct option is <strong>{current.answer.correct_option}</strong>.</p>}
        <div className="flex justify-between gap-3"><Button type="button" variant="secondary" disabled={reviewIndex === 0} onClick={() => setReviewIndex((value) => Math.max(0, value - 1))}>Previous</Button><Button type="button" variant="secondary" disabled={reviewIndex === reviewItems.length - 1} onClick={() => setReviewIndex((value) => Math.min(reviewItems.length - 1, value + 1))}>Next</Button></div>
      </CardContent>
    </Card>
  </div>;
}
