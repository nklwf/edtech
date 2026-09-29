"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Flag, Timer } from "lucide-react";
import { useRouter } from "next/navigation";
import { AnswerOption } from "@/components/practice/answer-option";
import { QuestionImage } from "@/components/practice/question-image";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getActiveMockExam, getAvailableOptions, getMockQuestions, saveActiveMockExam } from "@/lib/mock-exam";
import type { MockExamState } from "@/lib/mock-exam-types";
import { saveCompletedMock } from "@/lib/progress-store";
import { useAuth } from "@/components/auth-provider";
import type { PracticeSessionRecord } from "@/lib/progress-types";
import type { CorrectOption } from "@/lib/types";
import { cn } from "@/lib/utils";

function formatTime(totalSeconds: number) {
  const safeSeconds = Math.max(0, totalSeconds);
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

export function MockExamFlow() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const completion = useRef<{ record: PracticeSessionRecord; exam: MockExamState } | null>(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [loaded, setLoaded] = useState(false);
  const [exam, setExam] = useState<MockExamState | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    setExam(userId ? getActiveMockExam(userId) : null);
    setLoaded(true);
  }, [userId, authLoading]);

  const questions = useMemo(() => exam ? getMockQuestions(exam) : [], [exam]);

  const submitExam = useCallback(async () => {
    if (!exam || !user || submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true); setSaveError("");
    const finished = completion.current?.exam.completed_at ?? new Date().toISOString();
    const completed: MockExamState = { ...exam, status: "completed", completed_at: finished, updated_at: finished };
    completion.current ??= { exam: completed, record: {
      session_id: exam.mock_id,
      completed_at: completed.completed_at ?? new Date().toISOString(),
      config: {
        session_type: "mock",
        subject: "physics",
        paper: 1,
        chapter_id: null,
        chapter: "Full mock exam",
        difficulty: "mixed",
        exposure: "mixed",
        requested_count: questions.length,
        delivered_count: questions.length,
      },
      answers: questions.map((question) => {
        const selectedOption = exam.answers[question.question_id];
        return {
          question_id: question.question_id,
          selected_option: selectedOption ?? null,
          correct_option: question.answer.correct_option,
          is_correct: selectedOption === question.answer.correct_option,
          chapter_id: question.taxonomy.chapter_id,
          chapter: question.taxonomy.chapter,
          difficulty: question.difficulty.label,
        };
      }),
    } };
    try {
      await saveCompletedMock(user.id, completion.current.record, completion.current.exam);
      if (mounted.current) router.replace(`/mock/results?id=${exam.mock_id}`);
    } catch (error) {
      setSaveError("Could not save. Keep this page open and retry: " + (error as Error).message);
      submittingRef.current = false;
    } finally { setSaving(false); }
  }, [exam, questions, router, user]);

  useEffect(() => {
    if (!exam?.expires_at || exam.status !== "in_progress") {
      setSecondsLeft(null);
      return;
    }
    const expiresAt = exam.expires_at;

    function updateTimer() {
      const remaining = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0 && !saveError) void submitExam();
    }

    updateTimer();
    const timerId = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timerId);
  }, [exam, submitExam, saveError]);

  function commit(nextExam: MockExamState) {
    if (completion.current) return;
    setExam(nextExam);
    if (user) {
      try { saveActiveMockExam(nextExam, user.id); }
      catch { setSaveError("Changes could not be saved locally. Keep this page open."); }
    }
  }

  if (!loaded) return <div className="rounded-md bg-muted p-6" role="status">Loading your mock exam...</div>;

  if (!exam || !questions.length) {
    return <Card><CardContent className="space-y-4 p-6"><h1 className="text-2xl font-bold">No mock exam in progress</h1><p className="text-muted-foreground">Set up a new paper before opening the exam session.</p><Button asChild><Link href="/mock">Set up mock</Link></Button></CardContent></Card>;
  }

  const index = Math.min(exam.current_index, questions.length - 1);
  const question = questions[index];
  const selected = exam.answers[question.question_id];
  const isFlagged = exam.flagged_question_ids.includes(question.question_id);
  const answeredCount = Object.keys(exam.answers).length;
  const unansweredCount = questions.length - answeredCount;

  function selectAnswer(option: CorrectOption) {
    commit({ ...exam!, answers: { ...exam!.answers, [question.question_id]: option } });
  }

  function goToQuestion(nextIndex: number) {
    commit({ ...exam!, current_index: nextIndex });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleFlag() {
    const flagged = new Set(exam!.flagged_question_ids);
    if (isFlagged) flagged.delete(question.question_id); else flagged.add(question.question_id);
    commit({ ...exam!, flagged_question_ids: [...flagged] });
  }

  return (
    <>
      {saveError && <p role="alert">{saveError}</p>}
      {saving && <p role="status">Saving your completed mock…</p>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_288px]">
        <Card className="shadow-none">
          <CardContent className="space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-sm text-muted-foreground">Question {index + 1} of {questions.length}</p><h1 className="mt-1 text-xl font-semibold">Physics Paper 1</h1></div>
              <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm font-semibold"><Timer className="h-4 w-4" aria-hidden="true" />{secondsLeft === null ? "Untimed" : formatTime(secondsLeft)}</div>
            </div>

            {question.prompt.text ? <p className="text-base leading-7">{question.prompt.text}</p> : null}
            {question.prompt.images.map((src, imageIndex) => <QuestionImage key={src} src={src} alt={`Question ${index + 1}${question.prompt.images.length > 1 ? `, image ${imageIndex + 1}` : ""}`} />)}

            <div className="grid gap-3" role="group" aria-label={`Answer question ${index + 1}`}>
              {getAvailableOptions(question).map((option) => <AnswerOption key={option} option={option} text={question.options[option] ?? `Option ${option}`} selected={selected === option} onSelect={selectAnswer} />)}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <Button type="button" variant={isFlagged ? "primary" : "secondary"} onClick={toggleFlag}><Flag className="h-4 w-4" aria-hidden="true" />{isFlagged ? "Marked for later" : "Mark for later"}</Button>
              <div className="flex gap-2">
                <Button type="button" variant="secondary" disabled={index === 0} onClick={() => goToQuestion(index - 1)}>Previous</Button>
                <Button type="button" disabled={index === questions.length - 1} onClick={() => goToQuestion(index + 1)}>Next</Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="h-fit lg:sticky lg:top-20">
          <CardContent className="p-5">
            <h2 className="font-semibold">Question navigator</h2>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {questions.map((item, itemIndex) => {
                const answered = Boolean(exam.answers[item.question_id]);
                const flagged = exam.flagged_question_ids.includes(item.question_id);
                return <button key={item.question_id} type="button" onClick={() => goToQuestion(itemIndex)} className={cn("relative h-10 rounded-md border text-sm font-semibold", itemIndex === index ? "border-primary bg-primary text-primary-foreground" : answered ? "border-emerald-300 bg-emerald-50 text-emerald-700" : "border-border bg-card", flagged && itemIndex !== index && "ring-2 ring-amber-400")} aria-label={`Go to question ${itemIndex + 1}${answered ? ", answered" : ", unanswered"}${flagged ? ", flagged" : ""}`}>{itemIndex + 1}</button>;
              })}
            </div>
            <div className="mt-4 space-y-1 text-sm text-muted-foreground"><p>Answered: {answeredCount}/{questions.length}</p><p>Marked for later: {exam.flagged_question_ids.length}</p></div>
            <Button type="button" className="mt-4 w-full" onClick={() => setConfirmingSubmit(true)}>Submit Mock</Button>
            <Button asChild variant="ghost" className="mt-2 w-full"><Link href="/mock">Save & exit</Link></Button>
          </CardContent>
        </Card>
      </div>

      {confirmingSubmit ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <Card className="w-full max-w-md"><CardContent className="space-y-4 p-6"><h2 id="submit-title" className="text-xl font-bold">Submit mock exam?</h2><p className="text-muted-foreground">You have answered {answeredCount} of {questions.length} questions. {unansweredCount ? `${unansweredCount} questions are unanswered.` : "Every question has an answer."}</p><p className="text-sm text-muted-foreground">Answers cannot be changed after submission.</p><div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setConfirmingSubmit(false)}>Keep working</Button><Button type="button" disabled={saving} onClick={() => void submitExam()}>Submit exam</Button></div></CardContent></Card>
        </div>
      ) : null}
    </>
  );
}
