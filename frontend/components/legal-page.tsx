import type { ReactNode } from "react";
import { PageShell } from "./page-shell";

export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return <PageShell><article className="mx-auto max-w-3xl py-6 sm:py-10">
    <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
    {updated ? <p className="mt-2 text-sm text-muted-foreground"><strong>Last updated:</strong> {updated}</p> : null}
    <div className="mt-8 space-y-7 text-foreground [&_h2]:text-xl [&_h2]:font-semibold [&_li]:leading-7 [&_p]:leading-7 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">{children}</div>
  </article></PageShell>;
}
