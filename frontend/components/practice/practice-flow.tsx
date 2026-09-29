"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createSessionId, getSeenQuestionIds } from "@/lib/progress";
import { useAuth } from "@/components/auth-provider";
import { ProgressStatus } from "@/components/progress-status";
import { useProgress } from "@/lib/use-progress";
import { ensurePracticeUser } from "@/lib/auth";
import { saveCompletedPractice } from "@/lib/progress-store";
import type { PracticeSessionRecord, PracticeDifficulty, PracticeExposure } from "@/lib/progress-types";
import { sourceQuestionSample } from "@/lib/source-questions";
import type { CorrectOption, QuestionObject } from "@/lib/types";
import { FeedbackPanel } from "./feedback-panel";
import { HintPanel } from "./hint-panel";
import { QuestionCard } from "./question-card";

function matchesChapter(question: QuestionObject, chapter: string | null) {
  return chapter ? question.taxonomy.chapter_id === chapter : true;
}

function matchesDifficulty(question: QuestionObject, difficulty: string | null) {
  return difficulty && difficulty !== "mixed" ? question.difficulty.label === difficulty : true;
}

function appendUnique(target: QuestionObject[], candidates: QuestionObject[], limit: number) {
  const seen = new Set(target.map((question) => question.question_id));

  for (const candidate of candidates) {
    if (target.length >= limit) break;
    if (seen.has(candidate.question_id)) continue;
    target.push(candidate);
    seen.add(candidate.question_id);
  }

  return target;
}

function selectQuestions(chapter: string | null, difficulty: string | null, exposure: PracticeExposure, count: number, seenQuestionIds: Set<string>) {
  const matching = sourceQuestionSample.filter((question) => matchesChapter(question, chapter) && matchesDifficulty(question, difficulty));
  const unseen = matching.filter((question) => !seenQuestionIds.has(question.question_id));
  const seen = matching.filter((question) => seenQuestionIds.has(question.question_id));

  if (exposure === "unseen") return unseen.slice(0, count);
  if (exposure === "seen") return seen.slice(0, count);

  return appendUnique([...unseen], seen, count).slice(0, count);
}

export function PracticeFlow() {
  const { user } = useAuth();
  const progress = useProgress();
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (user && !progress.loading && !progress.error && seen === null) setSeen(getSeenQuestionIds(progress.sessions));
  }, [user, progress.loading, progress.error, progress.sessions, seen]);
  if (!user) return <div className="space-y-3"><ProgressStatus loading={progress.loading} error={error || progress.error} retry={progress.reload} /><Button disabled={progress.loading || !!progress.error} onClick={async () => { try { await ensurePracticeUser(); } catch (problem) { setError((problem as Error).message); } }}>Start practice</Button></div>;
  if (seen === null) return <ProgressStatus loading={progress.loading} error={progress.error} retry={progress.reload} />;
  return <PracticeRun userId={user.id} seen={seen} />;
}

function PracticeRun({ userId, seen }: { userId: string; seen: Set<string> }) {
  const currentParams = useSearchParams();
  const [searchParams] = useState(() => new URLSearchParams(currentParams.toString()));
  const count = Number(searchParams.get("count") ?? "5");
  const exposure = (searchParams.get("exposure") ?? "unseen") as PracticeExposure;
  const [questions] = useState<QuestionObject[]>(() => selectQuestions(searchParams.get("chapter"), searchParams.get("difficulty"), exposure, count, seen));
  const [sessionId, setSessionId] = useState(createSessionId);
  const completion = useRef<PracticeSessionRecord | null>(null);
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, CorrectOption>>({});
  const [selected, setSelected] = useState<CorrectOption | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);

  if (!questions.length) {
    return (
      <div className="mx-auto max-w-3xl">
        <Card>
          <CardContent className="space-y-4 p-6">
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">No matching questions</p>
            <h1 className="text-2xl font-bold">This question set is empty</h1>
            <p className="text-muted-foreground">You may have completed every question matching these filters. Choose Seen or Mixed to revisit previous questions, or change the chapter or difficulty.</p>
            <Button asChild><Link href="/practice">Change practice setup</Link></Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const question = questions[index];
  const score = questions.reduce((total, item) => total + (answers[item.question_id] === item.answer.correct_option ? 1 : 0), 0);
  const complete = index >= questions.length;

  function resetPractice() {
    setSessionId(createSessionId());
    completion.current = null;
    setSaveMessage("");
    setIndex(0);
    setAnswers({});
    setSelected(null);
    setSubmitted(false);
    setHintVisible(false);
  }

  async function saveCompletedSession(finalAnswers: Record<string, CorrectOption>) {
    const requestedDifficulty = (searchParams.get("difficulty") ?? "mixed") as PracticeDifficulty;
    const requestedChapterId = searchParams.get("chapter");
    const chapterName = requestedChapterId ? questions.find((item) => item.taxonomy.chapter_id === requestedChapterId)?.taxonomy.chapter ?? requestedChapterId : "All chapters";

    completion.current ??= {
      session_id: sessionId,
      completed_at: new Date().toISOString(),
      config: {
        subject: "physics",
        paper: 1,
        chapter_id: requestedChapterId,
        chapter: chapterName,
        difficulty: requestedDifficulty,
        exposure,
        requested_count: count,
        delivered_count: questions.length,
      },
      answers: questions.map((item) => {
        const selectedOption = finalAnswers[item.question_id];
        return {
          question_id: item.question_id,
          selected_option: selectedOption,
          correct_option: item.answer.correct_option,
          is_correct: selectedOption === item.answer.correct_option,
          chapter_id: item.taxonomy.chapter_id,
          chapter: item.taxonomy.chapter,
          difficulty: item.difficulty.label,
        };
      }),
    };
    const result = await saveCompletedPractice(userId, completion.current);
    setSaveMessage(result.synced ? "Your completed session has been saved." : "Saved on this browser, awaiting sync. " + result.error);
  }

  async function goToNextQuestion() {
    if (!selected || savingRef.current) return;

    const finalAnswers = { ...answers, [question.question_id]: selected };
    setAnswers(finalAnswers);

    if (index === questions.length - 1) {
      savingRef.current = true; setSaving(true);
      try { await saveCompletedSession(finalAnswers); }
      catch (error) { setSaveMessage("Could not save. Keep this page open and retry: " + (error as Error).message); return; }
      finally { savingRef.current = false; setSaving(false); }
    }

    setIndex(index + 1);
    setSelected(null);
    setSubmitted(false);
    setHintVisible(false);
  }

  if (complete) {
    const percentage = Math.round((score / questions.length) * 100);
    return (
      <div className="mx-auto max-w-3xl">
        <Card>
          <CardContent className="space-y-5 p-6">
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">Practice results</p>
            <h1 className="text-3xl font-bold">{score}/{questions.length} correct</h1>
            <p className="text-muted-foreground">You scored {percentage}%. {percentage >= 75 ? "Strong work. Keep sharpening the weaker chapters." : "Good start. Review the explanations, then try another short set."}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Button asChild><Link href={`/practice/results?id=${sessionId}`}>Review your answers</Link></Button>
              <Button onClick={resetPractice} variant="secondary">Retry</Button>
              <Button asChild variant="secondary"><Link href="/practice">Practice Another Chapter</Link></Button>
              <Button asChild variant="secondary"><Link href="/dashboard">Return to Dashboard</Link></Button>
            </div>
            <div className="rounded-md bg-muted p-4 text-sm text-muted-foreground">{saveMessage}</div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {saveMessage && <p role="status">{saveMessage}</p>}
      <div className="h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(index / questions.length) * 100}%` }} /></div>
      <QuestionCard question={question} index={index} total={questions.length} selected={selected} submitted={submitted} onSelect={setSelected} />
      {!submitted ? <HintPanel tip={question.explanation?.exam_tip} visible={hintVisible} onToggle={() => setHintVisible((current) => !current)} /> : null}
      {submitted && selected ? <FeedbackPanel question={question} selected={selected} sessionId={sessionId} /> : null}
      <div className="flex justify-end gap-3">
        {!submitted ? <Button disabled={!selected} onClick={() => selected && setSubmitted(true)}>Submit answer</Button> : <Button disabled={saving} onClick={() => void goToNextQuestion()}>{saving ? "Saving…" : "Next Question"}</Button>}
      </div>
    </div>
  );
}
