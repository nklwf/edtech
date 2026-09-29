"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { loadCompletedSessions, PROGRESS_CHANGED } from "./progress-store";
import type { PracticeSessionRecord } from "./progress-types";

export function useProgress() {
  const auth = useAuth();
  const userId = auth.user?.id;
  const [sessions, setSessions] = useState<PracticeSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const revision = ++generation.current;
    if (!userId) { setSessions([]); setLoading(false); setError(null); return; }
    setLoading(true); setError(null);
    try {
      const next = await loadCompletedSessions(userId);
      if (revision === generation.current) setSessions(next);
    } catch (problem) {
      if (revision === generation.current) setError((problem as Error).message ?? "Could not load progress.");
    } finally { if (revision === generation.current) setLoading(false); }
  }, [userId]);
  useEffect(() => {
    void reload();
    const update = () => { void reload(); };
    window.addEventListener(PROGRESS_CHANGED, update);
    window.addEventListener("online", update);
    const requestGeneration = generation;
    return () => { requestGeneration.current++; window.removeEventListener(PROGRESS_CHANGED, update); window.removeEventListener("online", update); };
  }, [reload]);
  return { sessions, loading: loading || auth.loading, error: error || auth.error, reload };
}
