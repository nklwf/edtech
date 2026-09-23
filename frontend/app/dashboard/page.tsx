"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PageShell } from "@/components/page-shell";
import { ProgressCard } from "@/components/progress-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPracticeSessions, summarizeProgress } from "@/lib/progress";
import type { ChapterProgress, PracticeSessionRecord, ProgressSummary } from "@/lib/progress-types";
import { sourceQuestionSample } from "@/lib/source-questions";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function sessionScore(session: PracticeSessionRecord) {
  const correct = session.answers.filter((answer) => answer.is_correct).length;
  return `${correct}/${session.config.delivered_count}`;
}

function emptySummary(): ProgressSummary {
  return summarizeProgress([]);
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<ProgressSummary>(() => emptySummary());

  useEffect(() => {
    setSummary(summarizeProgress(getPracticeSessions()));
  }, []);

  const recommendation = useMemo(() => summary.weak_chapters[0], [summary.weak_chapters]);

  return (
    <PageShell>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Student dashboard</p>
          <h1 className="mt-2 text-3xl font-bold">Physics Paper 1</h1>
          <p className="mt-2 text-muted-foreground">Your progress is saved locally on this browser.</p>
        </div>
        <Button asChild><Link href="/practice">Start Practice</Link></Button>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ProgressCard title="Overall accuracy" value={summary.overall_accuracy} helper={`${summary.total_correct}/${summary.total_answered || 0} questions correct`} />
        <ProgressCard title="Mistake rate" value={summary.total_answered ? Math.round((summary.mistake_count / summary.total_answered) * 100) : 0} helper={`${summary.mistake_count} questions to revisit`} />
        <StatCard title="Sessions completed" value={String(summary.total_sessions)} helper="Practice and mock sessions saved locally" />
        <StatCard title="Question bank" value={String(sourceQuestionSample.length)} helper="Real Paper 1 questions ready" />
      </div>

      {recommendation ? (
        <Card className="mt-6 border-primary/30 bg-primary/5">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-primary">Recommended next</p>
              <h2 className="mt-1 text-xl font-semibold">Practise {recommendation.chapter}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{recommendation.accuracy}% accuracy across {recommendation.attempted} attempts.</p>
            </div>
            <Button asChild><Link href={`/practice/session?chapter=${recommendation.chapter_id}&difficulty=mixed&count=10`}>Practise this chapter</Link></Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {summary.recent_sessions.length ? summary.recent_sessions.map((session) => (
              <div key={session.session_id} className="rounded-md bg-muted p-3">
                <div className="flex items-center justify-between gap-3"><div className="font-medium">{session.config.session_type === "mock" ? "Physics Paper 1 mock" : session.config.chapter}</div><div className="font-semibold">{sessionScore(session)}</div></div>
                <div className="mt-1 text-sm text-muted-foreground">{session.config.session_type === "mock" ? "Mock exam" : session.config.difficulty} · {session.answers.filter((answer) => answer.selected_option).length}/{session.config.delivered_count} answered · {formatDate(session.completed_at)}</div>
              </div>
            )) : <EmptyState text="No sessions yet. Complete a short practice set to populate your dashboard." />}
          </CardContent>
        </Card>
        <ChapterList title="Strongest chapters" chapters={summary.strongest_chapters} emptyText="Strong chapters appear after a few attempts." />
        <ChapterList title="Weakest chapters" chapters={summary.weak_chapters} emptyText="Weak chapters appear after a few attempts." />
      </div>
    </PageShell>
  );
}

function StatCard({ title, value, helper }: { title: string; value: string; helper: string }) {
  return <Card><CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader><CardContent><div className="text-3xl font-bold">{value}</div><p className="mt-3 text-sm text-muted-foreground">{helper}</p></CardContent></Card>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">{text}</div>;
}

function ChapterList({ title, chapters, emptyText }: { title: string; chapters: ChapterProgress[]; emptyText: string }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent className="space-y-3">{chapters.length ? chapters.map((chapter) => <div key={chapter.chapter_id}><div className="flex justify-between text-sm"><span className="font-medium">{chapter.chapter}</span><span>{chapter.accuracy}%</span></div><div className="mt-1 text-xs text-muted-foreground">{chapter.correct}/{chapter.attempted} correct</div><div className="mt-2 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${chapter.accuracy}%` }} /></div></div>) : <EmptyState text={emptyText} />}</CardContent></Card>;
}
