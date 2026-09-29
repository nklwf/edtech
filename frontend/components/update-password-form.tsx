"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { updateRecoveredPassword, validateNewPassword } from "@/lib/auth";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function UpdatePasswordForm() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let alive = true;
    let recoveryEventSeen = false;
    try {
      const client = getSupabase();
      const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
        if (!alive) return;
        if (event === "PASSWORD_RECOVERY") {
          recoveryEventSeen = true;
          setReady(!!session);
          setChecking(false);
          if (!session) setError("This password reset link is invalid or expired. Request a new one.");
        }
      });
      const timer = window.setTimeout(() => {
        if (!alive || recoveryEventSeen) return;
        setChecking(false);
        setError("This password reset link is invalid or expired. Request a new one.");
      }, 1500);
      return () => { alive = false; window.clearTimeout(timer); subscription.unsubscribe(); };
    } catch (caught) {
      setChecking(false);
      setError(caught instanceof Error ? caught.message : "Password recovery is unavailable.");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = String(fields.get("password") ?? "");
    const confirmation = String(fields.get("confirmation") ?? "");
    setError("");
    setSuccess("");
    const validationError = validateNewPassword(password, confirmation);
    if (validationError) { setError(validationError); return; }
    setBusy(true);
    try {
      await updateRecoveredPassword(password);
      form.reset();
      setReady(false);
      setSuccess("Your password has been updated. Redirecting to your dashboard…");
      window.setTimeout(() => { router.push("/dashboard"); router.refresh(); }, 800);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update your password. Request a new reset link and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="mx-auto max-w-md"><Card>
    <CardHeader><CardTitle>Choose a new password</CardTitle></CardHeader>
    <CardContent>
      {checking && <p role="status" className="text-sm text-muted-foreground">Checking your reset link…</p>}
      {!checking && ready && !success && <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium">New password<input name="password" type="password" required minLength={8} autoComplete="new-password" className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3" /></label>
        <label className="block text-sm font-medium">Confirm new password<input name="confirmation" type="password" required minLength={8} autoComplete="new-password" className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3" /></label>
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Updating…" : "Update password"}</Button>
      </form>}
      {error && <p role="alert" className="text-sm">{error}</p>}
      {success && <p role="status" className="text-sm">{success}</p>}
      {!checking && !ready && !success && <p className="mt-4 text-center text-sm"><Link className="font-semibold text-primary" href="/forgot-password">Request a new reset link</Link></p>}
    </CardContent>
  </Card></div>;
}
