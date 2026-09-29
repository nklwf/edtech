"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { beginAccountUpgrade, setAccountPassword } from "@/lib/auth";
import { useAuth } from "./auth-provider";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

export function AuthForm({ mode }: { mode: "login" | "signup" | "password" }) {
  const { user, loading, error: configError } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("verification") === "failed") {
      setMessage("That verification link is invalid or expired. Request another email below.");
    }
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true); setMessage("");
    try {
      if (mode === "signup") {
        setMessage(await beginAccountUpgrade(String(fields.get("email")), String(fields.get("name") ?? "")));
      } else if (mode === "password") {
        await setAccountPassword(String(fields.get("password")));
        form.reset(); router.push("/dashboard"); router.refresh();
      } else {
        const { error } = await getSupabase().auth.signInWithPassword({ email: String(fields.get("email")), password: String(fields.get("password")) });
        if (error) throw error;
        form.reset(); router.push("/dashboard"); router.refresh();
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Authentication failed. Please retry."); }
    finally { setBusy(false); }
  }
  return <div className="mx-auto max-w-md"><Card>
    <CardHeader><CardTitle>{mode === "login" ? "Log in" : mode === "signup" ? "Create account" : "Set your password"}</CardTitle></CardHeader>
    <CardContent>
      {mode === "signup" && <p className="mb-4 text-sm text-muted-foreground">Verify your email first, then choose a password. Your current progress stays with this account.</p>}
      {mode === "login" && user?.is_anonymous && <p className="mb-4 text-sm text-muted-foreground"><strong className="text-foreground">You’re currently using a guest account.</strong> Logging in to another account won’t transfer your guest progress. To keep it, create a new account instead.</p>}
      <form onSubmit={submit} className="space-y-4">
        {mode === "signup" && <label className="block text-sm font-medium">Name<input name="name" autoComplete="name" className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3" /></label>}
        {mode !== "password" && <label className="block text-sm font-medium">Email<input name="email" type="email" required autoComplete="email" className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3" /></label>}
        {mode !== "signup" && <label className="block text-sm font-medium">Password<input name="password" type="password" required minLength={mode === "password" ? 8 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3" /></label>}
        {mode === "login" && <div className="text-right"><Link className="text-sm font-semibold text-primary" href="/forgot-password">Forgot password?</Link></div>}
        <Button type="submit" disabled={busy || loading || !!configError} className="w-full">{busy ? "Please wait…" : mode === "login" ? "Log in" : mode === "signup" ? "Send verification email" : "Save password"}</Button>
      </form>
      {(message || configError) && <p role="status" className="mt-4 text-sm">{message || configError}</p>}
      <p className="mt-4 text-center text-sm"><Link className="font-semibold text-primary" href={mode === "login" ? "/signup" : "/login"}>{mode === "login" ? "Create an account" : "Log in to an existing account"}</Link></p>
    </CardContent>
  </Card></div>;
}
