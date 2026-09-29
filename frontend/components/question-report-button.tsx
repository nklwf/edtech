"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, X } from "lucide-react";
import { useAuth } from "./auth-provider";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { reportTypeLabels, reportTypes, submitQuestionReport, validateQuestionReport, type QuestionReportContext, type QuestionReportType } from "@/lib/question-reports";
import type { CorrectOption, QuestionObject } from "@/lib/types";

export function QuestionReportButton({ question, selectedOption, sessionId, context }: {
  question: QuestionObject;
  selectedOption: CorrectOption | null;
  sessionId?: string | null;
  context: QuestionReportContext;
}) {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [reportType, setReportType] = useState<QuestionReportType | "">("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function close() {
    if (busy) return;
    setOpen(false); setError(""); setSuccess(""); setReportType(""); setDetails("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateQuestionReport(reportType, details);
    if (validationError) { setError(validationError); return; }
    if (!user) { setError("Start a session before reporting a question."); return; }
    setBusy(true); setError("");
    try {
      const result = await submitQuestionReport({ question, selectedOption, sessionId, context, reportType: reportType as QuestionReportType, details });
      setSuccess(result.duplicate ? "You already reported this issue. It is still awaiting review." : "Thanks — your report has been sent for review.");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not send your report. Please try again.");
    } finally { setBusy(false); }
  }

  return <>
    <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={() => setOpen(true)}><AlertTriangle className="h-4 w-4" aria-hidden="true" />Report a problem</Button>
    {open ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="question-report-title">
      <Card className="w-full max-w-lg">
        <CardContent className="p-6">
          <div className="flex items-start justify-between gap-4"><div><h2 id="question-report-title" className="text-xl font-bold">Report a problem</h2><p className="mt-1 text-sm text-muted-foreground">Question {question.question_id}</p></div><Button type="button" variant="ghost" size="sm" onClick={close} aria-label="Close report form"><X className="h-4 w-4" aria-hidden="true" /></Button></div>
          {success ? <div className="mt-5 space-y-4"><p role="status" className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-800">{success}</p><Button type="button" className="w-full" onClick={close}>Close</Button></div> : <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block text-sm font-medium">What seems wrong?<select value={reportType} onChange={(event) => setReportType(event.target.value as QuestionReportType | "")} required className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3"><option value="">Choose an issue</option>{reportTypes.map((type) => <option key={type} value={type}>{reportTypeLabels[type]}</option>)}</select></label>
            <label className="block text-sm font-medium">Tell us more <span className="font-normal text-muted-foreground">(optional)</span><textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={1000} rows={5} className="mt-1 w-full rounded-md border border-input bg-card p-3" placeholder="What should we check?" /><span className="mt-1 block text-right text-xs text-muted-foreground">{details.length}/1000</span></label>
            {error ? <p role="alert" className="text-sm text-primary">{error}</p> : null}
            <div className="flex justify-end gap-3"><Button type="button" variant="secondary" disabled={busy} onClick={close}>Cancel</Button><Button type="submit" disabled={busy || !user}>{busy ? "Sending…" : "Submit report"}</Button></div>
          </form>}
        </CardContent>
      </Card>
    </div> : null}
  </>;
}
