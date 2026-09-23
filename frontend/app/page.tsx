"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BarChart3, CheckCircle2, ClipboardList, Sparkles } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getPracticeSessions, getSeenQuestionIds, summarizeProgress } from "@/lib/progress";
import type { ProgressSummary } from "@/lib/progress-types";
import { sourceQuestionSample } from "@/lib/source-questions";

const features = [
  { icon: ClipboardList, title: "Chapter practice", text: "Choose a Form 4 or Form 5 Physics chapter and practise with focused MCQs." },
  { icon: CheckCircle2, title: "Instant marking", text: "Submit answers and get clear feedback without waiting for a teacher." },
  { icon: Sparkles, title: "Explanations", text: "Review working, common traps, and exam tips after each attempt." },
  { icon: BarChart3, title: "Progress tracking", text: "See which chapters are improving and where to revise next." },
];

export default function HomePage() {
  const [progress, setProgress] = useState<{ summary: ProgressSummary; seenQuestionIds: Set<string> }>(() => ({
    summary: summarizeProgress([]),
    seenQuestionIds: new Set(),
  }));

  useEffect(() => {
    const sessions = getPracticeSessions();
    setProgress({ summary: summarizeProgress(sessions), seenQuestionIds: getSeenQuestionIds(sessions) });
  }, []);

  const focus = progress.summary.weak_chapters[0];
  const chapterQuestions = focus ? sourceQuestionSample.filter((question) => question.taxonomy.chapter_id === focus.chapter_id) : [];
  const unseenQuestions = chapterQuestions.filter((question) => !progress.seenQuestionIds.has(question.question_id));
  const focusCount = Math.min(10, unseenQuestions.length || chapterQuestions.length);
  const focusExposure = unseenQuestions.length ? "unseen" : "mixed";
  const focusHref = focus
    ? `/practice/session?chapter=${focus.chapter_id}&difficulty=mixed&exposure=${focusExposure}&count=${focusCount}`
    : "/practice/session?difficulty=mixed&exposure=unseen&count=10";

  return (
    <PageShell>
      <section className="grid gap-8 py-8 md:grid-cols-[1.1fr_0.9fr] md:items-center md:py-14">
        <div className="max-w-2xl">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-primary">SPM Physics Paper 1</p>
          <h1 className="text-4xl font-bold tracking-normal text-foreground sm:text-5xl">Practise smarter for SPM Physics.</h1>
          <p className="mt-5 text-lg leading-8 text-muted-foreground">
            Build Paper 1 confidence with chapter-based MCQs, instant feedback, and mock exams designed around the Malaysian syllabus.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg"><Link href="/practice">Start Practising</Link></Button>
            <Button asChild variant="secondary" size="lg"><Link href="/mock">Try a Mock</Link></Button>
          </div>
        </div>
        <Card className="overflow-hidden border-primary/20">
          <CardContent className="p-6">
            <div className="rounded-md bg-muted p-4">
              <div className="text-sm font-semibold text-muted-foreground">Today&apos;s focus</div>
              <div className="mt-2 text-2xl font-bold">{focus?.chapter ?? "Find your starting point"}</div>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {focus ? `Your lowest-performing eligible chapter, based on ${focus.attempted} answered questions.` : "Complete a short mixed diagnostic so SPMCoach can identify the chapter that needs the most attention."}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <FocusStat value={focus ? String(focusCount) : "10"} label="questions" />
                <FocusStat value={focus ? `${focus.accuracy}%` : "Mixed"} label={focus ? "accuracy" : "difficulty"} />
                <FocusStat value={focus ? String(focus.attempted) : "All"} label={focus ? "attempts" : "chapters"} />
              </div>
              <Button asChild className="mt-4 w-full">
                <Link href={focusHref}>{focus ? (unseenQuestions.length ? "Practise this chapter" : "Review this chapter") : "Start diagnostic"}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((feature) => {
          const Icon = feature.icon;
          return (
            <Card key={feature.title}>
              <CardContent className="p-5">
                <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                <h2 className="mt-4 text-base font-semibold">{feature.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.text}</p>
              </CardContent>
            </Card>
          );
        })}
      </section>
    </PageShell>
  );
}

function FocusStat({ value, label }: { value: string; label: string }) {
  return <div className="rounded-md bg-card p-3"><div className="text-xl font-bold">{value}</div><div className="text-xs text-muted-foreground">{label}</div></div>;
}
