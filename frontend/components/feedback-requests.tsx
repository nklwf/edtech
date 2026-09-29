"use client";

import { useState, type FormEvent } from "react";
import { MessageSquare, X } from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { feedbackPapers, feedbackPaperLabels, feedbackRequestTypes, feedbackRequestTypeLabels, feedbackSubjects, feedbackSubjectLabels, submitFeedbackRequest, validateFeedbackRequest, type FeedbackPaper, type FeedbackRequestType, type FeedbackSubject } from "@/lib/feedback-requests";

export function FeedbackRequests() {
  const [open, setOpen] = useState(false);
  const [requestType, setRequestType] = useState<FeedbackRequestType | "">("");
  const [subject, setSubject] = useState<FeedbackSubject | "">("");
  const [paper, setPaper] = useState<FeedbackPaper | "">("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const showSubject = requestType === "subject" || requestType === "paper";
  const showPaper = requestType === "paper";

  function close() {
    if (busy) return;
    setOpen(false); setRequestType(""); setSubject(""); setPaper(""); setDetails(""); setError(""); setSuccess(false);
  }

  function changeRequestType(value: FeedbackRequestType | "") {
    setRequestType(value);
    if (value !== "subject" && value !== "paper") setSubject("");
    if (value !== "paper") setPaper("");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateFeedbackRequest({ requestType, subject, paper, details });
    if (validationError) { setError(validationError); return; }
    setBusy(true); setError("");
    try {
      await submitFeedbackRequest({ requestType: requestType as FeedbackRequestType, subject: subject || null, paper: paper || null, details });
      setSuccess(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not send your feedback. Please try again.");
    } finally { setBusy(false); }
  }

  return <>
    <Card>
      <CardHeader><CardTitle>Feedback &amp; requests</CardTitle></CardHeader>
      <CardContent className="space-y-4"><p className="text-muted-foreground">Tell us what you’d like to see next in SPMCoach.</p><Button type="button" onClick={() => setOpen(true)}><MessageSquare className="h-4 w-4" aria-hidden="true" />Send feedback</Button></CardContent>
    </Card>
    {open ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="feedback-title">
      <Card className="w-full max-w-lg"><CardContent className="p-6">
        <div className="flex items-start justify-between gap-4"><div><h2 id="feedback-title" className="text-xl font-bold">Feedback &amp; requests</h2><p className="mt-1 text-sm text-muted-foreground">Tell us what you’d like to see next in SPMCoach.</p></div><Button type="button" variant="ghost" size="sm" onClick={close} aria-label="Close feedback form"><X className="h-4 w-4" aria-hidden="true" /></Button></div>
        {success ? <div className="mt-5 space-y-4"><p role="status" className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-800">Thanks — your feedback has been sent.</p><Button type="button" className="w-full" onClick={close}>Close</Button></div> : <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block text-sm font-medium">Request type<select required value={requestType} onChange={(event) => changeRequestType(event.target.value as FeedbackRequestType | "")} className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3"><option value="">Choose a request type</option>{feedbackRequestTypes.map((type) => <option key={type} value={type}>{feedbackRequestTypeLabels[type]}</option>)}</select></label>
          {showSubject ? <label className="block text-sm font-medium">Subject <span className="font-normal text-muted-foreground">(optional)</span><select value={subject} onChange={(event) => setSubject(event.target.value as FeedbackSubject | "")} className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3"><option value="">Choose a subject</option>{feedbackSubjects.map((value) => <option key={value} value={value}>{feedbackSubjectLabels[value]}</option>)}</select></label> : null}
          {showPaper ? <label className="block text-sm font-medium">Paper <span className="font-normal text-muted-foreground">(optional)</span><select value={paper} onChange={(event) => setPaper(event.target.value as FeedbackPaper | "")} className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3"><option value="">Choose a paper</option>{feedbackPapers.map((value) => <option key={value} value={value}>{feedbackPaperLabels[value]}</option>)}</select></label> : null}
          <label className="block text-sm font-medium">Details <span className="font-normal text-muted-foreground">(optional)</span><textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={1000} rows={5} className="mt-1 w-full rounded-md border border-input bg-card p-3" placeholder="Tell us a little more." /><span className="mt-1 block text-right text-xs text-muted-foreground">{details.length}/1000</span></label>
          {error ? <p role="alert" className="text-sm text-primary">{error}</p> : null}
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" disabled={busy} onClick={close}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Sending…" : "Submit"}</Button></div>
        </form>}
      </CardContent></Card>
    </div> : null}
  </>;
}
