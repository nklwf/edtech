"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, CheckCircle2, ClipboardList, Sparkles } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getSeenQuestionIds, summarizeProgress } from "@/lib/progress";
import { recommendationHref, suggestPractice } from "@/lib/practice-recommendation";
import { useProgress } from "@/lib/use-progress";
import { ProgressStatus } from "@/components/progress-status";

const features = [
  { icon: ClipboardList, title: "Chapter practice", text: "Choose a Form 4 or Form 5 Physics chapter and practise with focused MCQs." },
  { icon: CheckCircle2, title: "Instant marking", text: "Submit answers and get clear feedback without waiting for a teacher." },
  { icon: Sparkles, title: "Explanations", text: "Review working, common traps, and exam tips after each attempt." },
  { icon: BarChart3, title: "Progress tracking", text: "See which chapters are improving and where to revise next." },
];

export default function HomePage() {
  const history = useProgress();
  const [accountDeleted, setAccountDeleted] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("account") === "deleted") {
      setAccountDeleted(true);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);
  const progress = useMemo(() => ({ summary: summarizeProgress(history.sessions), seenQuestionIds: getSeenQuestionIds(history.sessions) }), [history.sessions]);

  const recommendation = useMemo(() => suggestPractice(progress.summary, progress.seenQuestionIds), [progress]);
  const focusCopy = getFocusCopy(recommendation);

  return (
    <PageShell>
      <ProgressStatus loading={history.loading} error={history.error} retry={history.reload} />
      {accountDeleted ? <p role="status" className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-800">Your account and stored progress have been deleted.</p> : null}
      <section className="grid gap-8 py-8 md:grid-cols-[1.1fr_0.9fr] md:items-center md:py-14">
        <div className="max-w-2xl">
          <h1 className="text-4xl font-bold tracking-normal text-foreground sm:text-5xl">SPM Physics Paper 1 Practice</h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-muted-foreground">Practise Paper 1 questions by chapter, understand your mistakes, and focus your revision where it matters.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg"><Link href="/practice">Start Practising</Link></Button>
            <Button asChild variant="secondary" size="lg"><Link href="/mock">Take a Mock Exam</Link></Button>
          </div>
        </div>
        <Card className="overflow-hidden border-primary/20">
          <CardContent className="p-6">
            <div className="text-sm font-semibold text-muted-foreground">{recommendation.kind === "weak" ? "Today’s focus" : "Recommended next step"}</div>
            <div className="mt-2 text-2xl font-bold">{focusCopy.title}</div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {focusCopy.description}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <FocusStat value={String(recommendation.count)} label="questions" />
              <FocusStat value={recommendation.kind === "weak" ? `${recommendation.accuracy}%` : "Mixed"} label={recommendation.kind === "weak" ? "accuracy" : "difficulty"} />
              <FocusStat value={recommendation.kind === "weak" ? String(recommendation.attempted) : recommendation.kind === "new" ? "New" : "All"} label={recommendation.kind === "weak" ? "attempts" : "chapters"} />
            </div>
            <Button asChild className="mt-4 w-full">
              <Link href={recommendationHref(recommendation)}>{focusCopy.action}</Link>
            </Button>
          </CardContent>
        </Card>
      </section>
      <section className="mt-4">
        <h2 className="text-2xl font-bold tracking-normal">Everything you need to revise effectively</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => {
          const Icon = feature.icon;
          return (
            <Card key={feature.title}>
              <CardContent className="p-5">
                <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                <h3 className="mt-4 text-base font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.text}</p>
              </CardContent>
            </Card>
          );
          })}
        </div>
      </section>
    </PageShell>
  );
}

function FocusStat({ value, label }: { value: string; label: string }) {
  return <div className="rounded-md bg-muted p-3"><div className="text-xl font-bold">{value}</div><div className="text-xs text-muted-foreground">{label}</div></div>;
}

function getFocusCopy(recommendation: ReturnType<typeof suggestPractice>) {
  if (recommendation.kind === "weak") return { title: recommendation.chapter, description: `Your lowest-performing eligible chapter, based on ${recommendation.attempted} answered questions.`, action: recommendation.exposure === "unseen" ? "Practise this chapter" : "Review this chapter" };
  if (recommendation.kind === "new") return { title: `Explore ${recommendation.chapter}`, description: recommendation.allPractisedPerfect ? "You have mastered your practised chapters so far. Build broader coverage with a new chapter." : "There is no established weak chapter yet. Build broader coverage with a new chapter.", action: "Explore this chapter" };
  if (recommendation.kind === "mixed-unseen") return { title: "Find your starting point", description: "Complete a short mixed diagnostic so SPMCoach can identify the chapter that needs the most attention.", action: "Start diagnostic" };
  return { title: "Keep your knowledge fresh", description: "You have seen every available question. Revisit a mixed set to strengthen recall.", action: "Start mixed review" };
}
