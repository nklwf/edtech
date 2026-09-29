"use client";

import Link from "next/link";
import { useMemo } from "react";
import { PageShell } from "@/components/page-shell";
import { ProgressCard } from "@/components/progress-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSeenQuestionIds, summarizeProgress } from "@/lib/progress";
import type { ChapterProgress, PracticeSessionRecord } from "@/lib/progress-types";
import { useProgress } from "@/lib/use-progress";
import { ProgressStatus } from "@/components/progress-status";
import { useAuth } from "@/components/auth-provider";
import { useProfileName } from "@/lib/use-profile-name";
import { recommendationHref, suggestPractice } from "@/lib/practice-recommendation";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function sessionScore(session: PracticeSessionRecord) {
  const correct = session.answers.filter((answer) => answer.is_correct).length;
  return `${correct}/${session.config.delivered_count}`;
}

export default function DashboardPage() {
  const progress = useProgress();
  const { user, loading: authLoading } = useAuth();
  const isAnonymous = !authLoading && (!user || user.is_anonymous);
  const displayName = useProfileName(user && !user.is_anonymous ? user.id : undefined);
  const summary = useMemo(() => summarizeProgress(progress.sessions), [progress.sessions]);

  const recommendation = useMemo(() => suggestPractice(summary, getSeenQuestionIds(progress.sessions)), [progress.sessions, summary]);
  const recommendationCopy = getRecommendationCopy(recommendation);

  return (
    <PageShell>
      <ProgressStatus loading={progress.loading} error={progress.error} retry={progress.reload} />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Physics Paper 1</p>
          <h1 className="mt-2 text-3xl font-bold">{isAnonymous ? "Welcome, anonymous user!" : displayName ? `Welcome, ${displayName}!` : "Welcome!"}</h1>
          {isAnonymous ? (
            <p className="mt-2 text-muted-foreground">P.S. <Link className="font-semibold text-primary" href="/signup">Sign up</Link> for a more personalised experience.</p>
          ) : (
            <p className="mt-2 text-muted-foreground">Completed progress is saved to your account.</p>
          )}
        </div>
        <Button asChild><Link href="/practice">Start Practice</Link></Button>
      </div>

      <div className="mx-auto mt-6 grid max-w-3xl gap-4 sm:grid-cols-2">
        <ProgressCard title="Overall accuracy" value={summary.overall_accuracy} helper={`${summary.total_correct}/${summary.total_answered || 0} questions correct`} />
        <ProgressCard title="Mistake rate" value={summary.total_answered ? Math.round((summary.mistake_count / summary.total_answered) * 100) : 0} helper={`${summary.mistake_count} questions to revisit`} />
      </div>

      <div className="mx-auto mt-4 max-w-3xl">
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-primary">Suggested practice</p>
              <h2 className="mt-1 text-xl font-semibold">{recommendationCopy.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{recommendationCopy.description}</p>
            </div>
            <Button asChild>
              <Link href={recommendationHref(recommendation)}>{recommendationCopy.action}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {summary.recent_sessions.length ? summary.recent_sessions.map((session) => (
              <Link key={session.session_id} href={session.config.session_type === "mock" ? `/mock/results?id=${session.session_id}` : `/practice/results?id=${session.session_id}`} className="block rounded-md bg-muted p-3 transition hover:bg-muted/70">
                <div className="flex items-center justify-between gap-3"><div className="font-medium">{session.config.session_type === "mock" ? "Physics Paper 1 mock" : session.config.chapter}</div><div className="font-semibold">{sessionScore(session)}</div></div>
                <div className="mt-1 text-sm text-muted-foreground">{session.config.session_type === "mock" ? "Mock exam" : session.config.difficulty} · {session.answers.filter((answer) => answer.selected_option).length}/{session.config.delivered_count} answered · {formatDate(session.completed_at)}</div>
              </Link>
            )) : <EmptyState text="No sessions yet. Complete a short practice set to populate your dashboard." />}
          </CardContent>
        </Card>
        <ChapterList title="Strongest chapters" chapters={summary.strongest_chapters} emptyText="Strong chapters appear after a few attempts." />
        <ChapterList title="Weakest chapters" chapters={summary.weak_chapters} emptyText="Weak chapters appear after a few attempts." />
      </div>
    </PageShell>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">{text}</div>;
}

function ChapterList({ title, chapters, emptyText }: { title: string; chapters: ChapterProgress[]; emptyText: string }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent className="space-y-3">{chapters.length ? chapters.map((chapter) => <div key={chapter.chapter_id}><div className="flex justify-between text-sm"><span className="font-medium">{chapter.chapter}</span><span>{chapter.accuracy}%</span></div><div className="mt-1 text-xs text-muted-foreground">{chapter.correct}/{chapter.attempted} correct</div><div className="mt-2 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${chapter.accuracy}%` }} /></div></div>) : <EmptyState text={emptyText} />}</CardContent></Card>;
}

function getRecommendationCopy(recommendation: ReturnType<typeof suggestPractice>) {
  if (recommendation.kind === "weak") return { title: `Practise ${recommendation.chapter}`, description: `${recommendation.accuracy}% accuracy across ${recommendation.attempted} attempts. This is currently your weakest eligible chapter.`, action: recommendation.exposure === "unseen" ? "Practise this chapter" : "Review this chapter" };
  if (recommendation.kind === "new") return { title: `Explore ${recommendation.chapter}`, description: recommendation.allPractisedPerfect ? "Your practised chapters are currently at 100%. Build broader coverage with a new chapter." : "There is no established weak chapter yet. Build broader coverage with a new chapter.", action: "Explore this chapter" };
  if (recommendation.kind === "mixed-unseen") return { title: "Try mixed practice", description: "Keep building coverage with unseen questions from across the syllabus.", action: "Start mixed practice" };
  return { title: "Review mixed questions", description: "You have seen every available question. Strengthen recall with a mixed review session.", action: "Start mixed review" };
}
