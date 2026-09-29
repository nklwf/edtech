"use client";

import { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { chapters } from "@/lib/mock-data";
import { useRouter } from "next/navigation";
import { ensurePracticeUser } from "@/lib/auth";
import { useProgress } from "@/lib/use-progress";
import { ProgressStatus } from "@/components/progress-status";
import { getSeenQuestionIds } from "@/lib/progress";
import type { PracticeExposure } from "@/lib/progress-types";
import { sourceQuestionSample } from "@/lib/source-questions";
import type { DifficultyLabel } from "@/lib/types";

const difficulties: Array<"mixed" | DifficultyLabel> = ["mixed", "easy", "medium", "hard"];
const exposures: PracticeExposure[] = ["unseen", "seen", "mixed"];
const counts = [5, 10, 20, 40];

function countMatchingQuestions(chapterId: string | null, difficulty: "mixed" | DifficultyLabel, exposure: PracticeExposure, seenQuestionIds: Set<string>) {
  return sourceQuestionSample.filter((question) => {
    const chapterMatches = chapterId ? question.taxonomy.chapter_id === chapterId : true;
    const difficultyMatches = difficulty === "mixed" ? true : question.difficulty.label === difficulty;
    const wasSeen = seenQuestionIds.has(question.question_id);
    const exposureMatches = exposure === "mixed" || (exposure === "seen" ? wasSeen : !wasSeen);
    return chapterMatches && difficultyMatches && exposureMatches;
  }).length;
}

function getChapterName(chapterId: string | null) {
  if (!chapterId) return "All chapters";
  return chapters.find((chapter) => chapter.id === chapterId)?.name ?? chapterId;
}

function buildSessionHref(chapterId: string | null, difficulty: "mixed" | DifficultyLabel, exposure: PracticeExposure, count: number) {
  const params = new URLSearchParams();
  if (chapterId) params.set("chapter", chapterId);
  params.set("difficulty", difficulty);
  params.set("exposure", exposure);
  params.set("count", String(count));
  return `/practice/session?${params.toString()}`;
}

function pluraliseQuestions(count: number) {
  return count === 1 ? "1 question" : `${count} questions`;
}

export default function PracticeSetupPage() {
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<"mixed" | DifficultyLabel>("mixed");
  const [selectedExposure, setSelectedExposure] = useState<PracticeExposure>("unseen");
  const [selectedCount, setSelectedCount] = useState(10);
  const history = useProgress();
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const seenQuestionIds = useMemo(() => getSeenQuestionIds(history.sessions), [history.sessions]);
  async function startPractice(href: string) {
    setStarting(true); setStartError(null);
    try { await ensurePracticeUser(); router.push(href); }
    catch (error) { setStartError((error as Error).message); }
    finally { setStarting(false); }
  }

  const availableCount = useMemo(() => countMatchingQuestions(selectedChapterId, selectedDifficulty, selectedExposure, seenQuestionIds), [selectedChapterId, selectedDifficulty, selectedExposure, seenQuestionIds]);
  const chapterCount = useMemo(() => countMatchingQuestions(selectedChapterId, "mixed", selectedExposure, seenQuestionIds), [selectedChapterId, selectedExposure, seenQuestionIds]);
  const sessionCount = Math.min(selectedCount, availableCount || selectedCount);
  const canStart = availableCount > 0;
  const sessionHref = buildSessionHref(selectedChapterId, selectedDifficulty, selectedExposure, sessionCount);

  return (
    <PageShell>
      <ProgressStatus loading={history.loading} error={startError || history.error} retry={history.reload} />
      <div className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">Practice setup</p>
        <h1 className="mt-2 text-3xl font-bold">Build a focused question set</h1>
        <p className="mt-2 text-muted-foreground">Choose the chapter, difficulty and question count first. The practice session starts only when you confirm.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-lg">Chapter</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <button
                type="button"
                onClick={() => setSelectedChapterId(null)}
                className={`w-full rounded-md border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  selectedChapterId === null ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Badge>Paper 1</Badge>
                    <h2 className="mt-3 font-semibold">All chapters</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{sourceQuestionSample.length} available questions</p>
                  </div>
                  {selectedChapterId === null ? <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" /> : null}
                </div>
              </button>

              <div className="grid gap-3 sm:grid-cols-2">
                {chapters.map((chapter) => {
                  const isSelected = selectedChapterId === chapter.id;
                  const availableForChapter = countMatchingQuestions(chapter.id, "mixed", selectedExposure, seenQuestionIds);
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => setSelectedChapterId(chapter.id)}
                      className={`rounded-md border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                        isSelected ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <Badge>Form {chapter.form}</Badge>
                          <h2 className="mt-3 font-semibold">{chapter.name}</h2>
                          <p className="mt-1 text-sm text-muted-foreground">{availableForChapter} available questions</p>
                        </div>
                        {isSelected ? <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" /> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-lg">Difficulty</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2 sm:grid-cols-4" role="group" aria-label="Difficulty">
                {difficulties.map((difficulty) => {
                  const isSelected = selectedDifficulty === difficulty;
                  const optionCount = countMatchingQuestions(selectedChapterId, difficulty, selectedExposure, seenQuestionIds);
                  return (
                    <Button
                      key={difficulty}
                      type="button"
                      variant={isSelected ? "primary" : "secondary"}
                      onClick={() => setSelectedDifficulty(difficulty)}
                      aria-pressed={isSelected}
                    >
                      <span className="capitalize">{difficulty}</span>
                      <span className="text-xs opacity-80">{optionCount}</span>
                    </Button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-lg">Question history</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Question history">
                {exposures.map((exposure) => {
                  const isSelected = selectedExposure === exposure;
                  return (
                    <Button
                      key={exposure}
                      type="button"
                      variant={isSelected ? "primary" : "secondary"}
                      onClick={() => setSelectedExposure(exposure)}
                      aria-pressed={isSelected}
                    >
                      <span className="capitalize">{exposure}</span>
                    </Button>
                  );
                })}
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                {selectedExposure === "unseen" ? "Only questions you have not completed before." : selectedExposure === "seen" ? "Only questions from completed sessions." : "Unseen questions first, followed by previous questions if needed."}
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-lg">Number of questions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2 sm:grid-cols-4" role="group" aria-label="Number of questions">
                {counts.map((count) => {
                  const isSelected = selectedCount === count;
                  const disabled = availableCount > 0 && count > availableCount;
                  return (
                    <Button
                      key={count}
                      type="button"
                      variant={isSelected ? "primary" : "secondary"}
                      disabled={disabled}
                      onClick={() => setSelectedCount(count)}
                      aria-pressed={isSelected}
                    >
                      {count}
                    </Button>
                  );
                })}
              </div>
              {availableCount > 0 && selectedCount > availableCount ? (
                <p className="mt-3 text-sm text-muted-foreground">Only {pluraliseQuestions(availableCount)} match this selection, so the session will use all available matches.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle>Practice summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <SummaryRow label="Subject" value="Physics" />
            <SummaryRow label="Paper" value="Paper 1 MCQ" />
            <SummaryRow label="Chapter" value={getChapterName(selectedChapterId)} detail={`${chapterCount} questions in chapter scope`} />
            <SummaryRow label="Difficulty" value={selectedDifficulty === "mixed" ? "Mixed" : selectedDifficulty} detail={`${availableCount} matching questions`} />
            <SummaryRow label="Question history" value={selectedExposure} />
            <SummaryRow label="Session length" value={pluraliseQuestions(sessionCount)} />

            {canStart ? (
              <Button disabled={starting || history.loading || !!history.error} onClick={() => void startPractice(sessionHref)} className="w-full">{starting ? "Starting…" : "Start Practice"}</Button>
            ) : (
              <Button className="w-full" disabled>
                Start Practice
              </Button>
            )}

            {!canStart ? <p className="text-sm text-muted-foreground">No questions match this selection. Choose another difficulty or chapter.</p> : null}
            <p className="text-xs leading-5 text-muted-foreground">Changing choices on the left updates this summary only. Your session starts after you press Start Practice.</p>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}

function SummaryRow({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-md border border-border bg-muted p-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 font-semibold capitalize">{value}</div>
      {detail ? <div className="mt-1 text-xs text-muted-foreground">{detail}</div> : null}
    </div>
  );
}

