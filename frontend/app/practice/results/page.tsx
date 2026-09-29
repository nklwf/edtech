import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PracticeResults } from "@/components/practice/practice-results";

export default function PracticeResultsPage() {
  return <PageShell><Suspense fallback={<div className="rounded-md bg-muted p-6">Loading results…</div>}><PracticeResults /></Suspense></PageShell>;
}
