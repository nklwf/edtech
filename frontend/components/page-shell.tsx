import type { ReactNode } from "react";
import { AppHeader } from "./app-header";
import { PendingProgress } from "./progress-status";
import { BottomNav } from "./bottom-nav";
import { SiteFooter } from "./site-footer";

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <>
      <AppHeader />
      <PendingProgress />
      <main className="mx-auto min-h-[calc(100vh-4rem)] max-w-6xl px-4 pb-24 pt-6 sm:px-6 lg:px-8 md:pb-10">{children}</main>
      <SiteFooter />
      <BottomNav />
    </>
  );
}
