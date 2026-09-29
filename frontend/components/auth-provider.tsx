"use client";

import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { supabaseConfig } from "@/lib/supabase/config";

type AuthState = { user: User | null; loading: boolean; error: string | null };
const AuthContext = createContext<AuthState>({ user: null, loading: true, error: null });
export function useAuth() { return useContext(AuthContext); }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState & { scope: number }>({ user: null, loading: true, error: null, scope: 0 });
  useEffect(() => {
    function apply(next: AuthState) {
      // Initial anonymous creation should not interrupt the Start button's in-flight action.
      // Leaving any established identity does reset every user-specific component.
      setState((previous) => ({ ...next, scope: previous.scope + (previous.user && previous.user.id !== next.user?.id ? 1 : 0) }));
    }
    if (!supabaseConfig()) {
      apply({ user: null, loading: false, error: "Progress storage is not configured. Add the Supabase environment variables." });
      return;
    }
    const client = getSupabase();
    let alive = true;
    let revision = 0;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      revision++;
      if (alive) apply({ user: session?.user ?? null, loading: false, error: null });
    });
    const started = revision;
    client.auth.getSession().then(({ data, error }) => {
      if (alive && revision === started) apply({ user: data.session?.user ?? null, loading: false, error: error?.message ?? null });
    }).catch((error: Error) => {
      if (alive && revision === started) apply({ user: null, loading: false, error: error.message });
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);
  // Remount user-specific UI on identity changes, including logout. Never carry a draft across users.
  return <AuthContext.Provider value={state}><Fragment key={state.scope}>{children}</Fragment></AuthContext.Provider>;
}
