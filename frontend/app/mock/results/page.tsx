import { Suspense } from "react";
import { MockResults } from "@/components/mock/mock-results";
import { PageShell } from "@/components/page-shell";

export default function MockResultsPage() {
  return <PageShell><Suspense fallback={<div className="rounded-md bg-muted p-6">Loading results...</div>}><MockResults /></Suspense></PageShell>;
}
