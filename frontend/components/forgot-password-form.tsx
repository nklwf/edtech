"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { requestPasswordReset } from "@/lib/auth";
import { useAuth } from "./auth-provider";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

const SENT_MESSAGE = "If an account exists for that email, we sent a password reset link. Check your inbox and spam folder.";

export function ForgotPasswordForm() {
  const { loading, error: configError } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim();
    setBusy(true);
    setMessage("");
    try {
      // Deliberately ignore the auth response so this screen cannot reveal account existence.
      await requestPasswordReset(email, window.location.origin);
      form.reset();
      setMessage(SENT_MESSAGE);
    } catch {
      // Network/auth responses are also presented generically to prevent email enumeration.
      setMessage(SENT_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  return <div className="mx-auto max-w-md"><Card>
    <CardHeader><CardTitle>Reset your password</CardTitle></CardHeader>
    <CardContent>
      <p className="mb-4 text-sm text-muted-foreground">Enter your account email and we’ll send you a reset link.</p>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium">Email<input name="email" type="email" required autoComplete="email" className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3" /></label>
        <Button type="submit" disabled={busy || loading || !!configError} className="w-full">{busy ? "Sending…" : "Send reset link"}</Button>
      </form>
      {(message || configError) && <p role="status" className="mt-4 text-sm">{message || configError}</p>}
      <p className="mt-4 text-center text-sm"><Link className="font-semibold text-primary" href="/login">Back to login</Link></p>
    </CardContent>
  </Card></div>;
}
