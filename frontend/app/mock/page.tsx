"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, ListChecks, Timer, type LucideIcon } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createMockExam, getActiveMockExam } from "@/lib/mock-exam";
import { useAuth } from "@/components/auth-provider";
import { ensurePracticeUser } from "@/lib/auth";
import { loadSeenQuestionIds } from "@/lib/progress-store";
import type { MockExamMode, MockExamState } from "@/lib/mock-exam-types";

export default function MockSetupPage() {
  const router = useRouter();
  const { user, loading, error: authError } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<MockExamMode>("timed");
  const [activeExam, setActiveExam] = useState<MockExamState | null>(null);
  const [confirmingNew, setConfirmingNew] = useState(false);

  useEffect(() => setActiveExam(user ? getActiveMockExam(user.id) : null), [user]);

  async function beginNewMock() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const owner = await ensurePracticeUser();
      const seen = await loadSeenQuestionIds(owner.id);
      createMockExam(mode, owner.id, seen);
      router.push("/mock/session");
    } catch (problem) { setError((problem as Error).message); }
    finally { setBusy(false); }
  }

  function startMock() {
    if (activeExam) setConfirmingNew(true); else void beginNewMock();
  }

  return (
    <PageShell>
      <div className="mx-auto max-w-3xl">
        {(error || authError) && <p role="alert">{error || authError}</p>}
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">Mock exam</p>
        <h1 className="mt-2 text-3xl font-bold">Physics Paper 1 mock</h1>
        <p className="mt-2 text-muted-foreground">A full 40-question paper drawn from every Physics chapter, with results and explanations available only after submission.</p>

        {activeExam ? (
          <Card className="mt-6 border-primary/30 bg-primary/5">
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div><h2 className="font-semibold">Mock in progress</h2><p className="mt-1 text-sm text-muted-foreground">{Object.keys(activeExam.answers).length}/40 answered · {activeExam.mode}</p></div>
              <Button asChild><Link href="/mock/session">Resume Mock</Link></Button>
            </CardContent>
          </Card>
        ) : null}

        <Card className="mt-6">
          <CardContent className="grid gap-4 p-6 sm:grid-cols-3">
            <Info icon={ListChecks} title="40 questions" text="40 marks" />
            <Info icon={Clock} title="1 hour 15 minutes" text="Official Paper 1 timing" />
            <Info icon={Timer} title="All chapters" text="Balanced syllabus coverage" />
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardContent className="p-6">
            <h2 className="font-semibold">Choose your mode</h2>
            <p className="mt-1 text-sm text-muted-foreground">Timed mode submits automatically when time expires. Untimed mode keeps the same paper without a countdown.</p>
            <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="Mock exam mode">
              {(["timed", "untimed"] as MockExamMode[]).map((option) => (
                <Button key={option} type="button" variant={mode === option ? "primary" : "secondary"} aria-pressed={mode === option} onClick={() => setMode(option)}>
                  <span className="capitalize">{option}</span>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Button type="button" size="lg" className="mt-6 w-full sm:w-auto" disabled={busy || loading || !!authError} onClick={startMock}>{activeExam ? "Start a New Mock" : "Start Mock"}</Button>
        {activeExam ? <p className="mt-2 text-xs text-muted-foreground">Starting a new mock replaces the unfinished one.</p> : null}
      </div>

      {confirmingNew ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="replace-mock-title">
          <Card className="w-full max-w-md"><CardContent className="space-y-4 p-6"><h2 id="replace-mock-title" className="text-xl font-bold">Replace unfinished mock?</h2><p className="text-muted-foreground">Your saved answers and marks for later in the current mock will be removed.</p><div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setConfirmingNew(false)}>Keep current mock</Button><Button type="button" disabled={busy} onClick={() => void beginNewMock()}>Start new mock</Button></div></CardContent></Card>
        </div>
      ) : null}
    </PageShell>
  );
}

function Info({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return <div className="rounded-md bg-muted p-4"><Icon className="h-6 w-6 text-primary" aria-hidden="true" /><div className="mt-3 font-semibold">{title}</div><div className="text-sm text-muted-foreground">{text}</div></div>;
}
