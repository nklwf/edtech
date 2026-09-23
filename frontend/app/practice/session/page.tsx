import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PracticeFlow } from "@/components/practice/practice-flow";

export default function PracticeSessionPage() {
  return <PageShell><Suspense fallback={<div className="rounded-md bg-muted p-6">Loading practice...</div>}><PracticeFlow /></Suspense></PageShell>;
}
