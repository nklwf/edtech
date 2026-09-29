"use client";
import { useEffect, useState } from "react";
import { pendingCount, PROGRESS_CHANGED, retryPending } from "@/lib/progress-store";
import { useAuth } from "./auth-provider";
import { Button } from "./ui/button";

export function ProgressStatus({ loading, error, retry }: { loading: boolean; error: string | null; retry: () => unknown }) {
  if (error) return <div role="alert" className="my-3 text-sm">{error} <Button variant="secondary" size="sm" onClick={() => { void retry(); }}>Retry</Button></div>;
  return loading ? <p role="status" className="my-3 text-sm">Loading your progress…</p> : null;
}
export function PendingProgress() {
  const { user } = useAuth();
  const userId = user?.id;
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    let running = false;
    function inspect() {
      try { if (alive) setCount(pendingCount(userId!)); }
      catch { if (alive) setMessage("Local pending progress could not be read. Its data has been preserved."); }
    }
    async function sync() {
      if (running) return;
      running = true; if (alive) setBusy(true);
      try {
        const results = await retryPending(userId!);
        if (alive) setMessage(results.find((r) => !r.synced)?.error ?? "");
      } catch (error) { if (alive) setMessage((error as Error).message); }
      finally { running = false; if (alive) setBusy(false); inspect(); }
    }
    inspect(); void sync();
    window.addEventListener("online", sync);
    window.addEventListener(PROGRESS_CHANGED, inspect);
    return () => { alive = false; window.removeEventListener("online", sync); window.removeEventListener(PROGRESS_CHANGED, inspect); };
  }, [userId, retry]);
  if (!count && !message) return null;
  return <div role="status" className="mx-auto max-w-6xl px-4 pt-3 text-sm">{count ? `${count} completed session(s) saved on this browser, awaiting sync. ` : ""}{message} <Button size="sm" variant="secondary" disabled={busy} onClick={() => setRetry((n) => n + 1)}>{busy ? "Syncing…" : "Retry sync"}</Button></div>;
}
