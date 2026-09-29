"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "./auth-provider";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { FeedbackRequests } from "./feedback-requests";

export function AccountSettings() {
  const { user, loading, error: authError } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function deleteAccount() {
    if (confirmation !== "DELETE" || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/account/delete", { method: "POST", headers: { "Content-Type": "application/json" } });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Account deletion failed.");
      try { await getSupabase().auth.signOut({ scope: "local" }); } catch { /* The server already deleted the account. */ }
      window.location.replace("/?account=deleted");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Account deletion failed.");
      setBusy(false);
    }
  }

  if (loading) return <div className="rounded-md bg-muted p-6" role="status">Loading account settings…</div>;
  if (authError) return <p role="alert" className="rounded-md bg-primary/5 p-4 text-primary">{authError}</p>;
  if (!user) return <Card><CardContent className="space-y-4 p-6"><h1 className="text-2xl font-bold">Account settings</h1><p className="text-muted-foreground">Log in to manage your account.</p><Button asChild><Link href="/login">Log in</Link></Button></CardContent></Card>;
  return <div className="mx-auto max-w-3xl space-y-6">
    <div><p className="text-sm font-semibold uppercase tracking-wide text-primary">Account</p><h1 className="mt-2 text-3xl font-bold">Settings</h1><p className="mt-2 text-muted-foreground">Manage your SPMCoach account.</p></div>
    {user.is_anonymous ? <Card><CardContent className="space-y-4 p-6"><h2 className="text-xl font-bold">Guest session</h2><p className="text-muted-foreground">Create an account to keep this guest progress across devices.</p><Button asChild><Link href="/signup">Create account</Link></Button></CardContent></Card> : null}
    <FeedbackRequests />
    {!user.is_anonymous ? <Card className="border-red-200">
      <CardHeader><CardTitle>Delete account</CardTitle></CardHeader>
      <CardContent className="space-y-4"><p className="text-muted-foreground">Permanently delete your account and stored progress. This action cannot be undone.</p><Button type="button" variant="destructive" onClick={() => setConfirming(true)}>Delete account</Button></CardContent>
    </Card> : null}
    {confirming ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
      <Card className="w-full max-w-lg border-red-200"><CardContent className="space-y-5 p-6"><div><h2 id="delete-account-title" className="text-xl font-bold">Permanently delete your account?</h2><p className="mt-2 text-sm text-muted-foreground">This removes account access, your profile, completed practice and mock history, attempt data, your question reports, and feedback submissions. It cannot be undone.</p></div><label className="block text-sm font-medium">Type <strong>DELETE</strong> to confirm<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" className="mt-2 h-11 w-full rounded-md border border-input bg-card px-3" /></label>{error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}<div className="flex justify-end gap-3"><Button type="button" variant="secondary" disabled={busy} onClick={() => { setConfirming(false); setConfirmation(""); setError(""); }}>Cancel</Button><Button type="button" variant="destructive" disabled={busy || confirmation !== "DELETE"} onClick={() => void deleteAccount()}>{busy ? "Deleting…" : "Permanently delete account"}</Button></div></CardContent></Card>
    </div> : null}
  </div>;
}
