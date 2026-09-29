import { getSupabase } from "./supabase/client";
import type { User } from "@supabase/supabase-js";

let creating: Promise<User> | null = null;
/** Called only from a user action, never during rendering. */
export function ensurePracticeUser(): Promise<User> {
  if (creating) return creating;
  const restoreOrCreate = async () => {
    const client = getSupabase();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session) return data.session.user;
    const result = await client.auth.signInAnonymously();
    if (result.error) throw result.error;
    if (!result.data.user) throw new Error("Could not start your anonymous session.");
    return result.data.user;
  };
  const pending = (async () => await (typeof navigator !== "undefined" && navigator.locks
    ? navigator.locks.request("spmcoach-create-user", restoreOrCreate)
    : restoreOrCreate()))().finally(() => { creating = null; });
  creating = pending;
  return pending;
}

export async function beginAccountUpgrade(email: string, displayName: string) {
  const user = await ensurePracticeUser();
  if (!user.is_anonymous) throw new Error("You already have an account. Use your existing login.");
  const client = getSupabase();
  const { error } = await client.auth.updateUser({ email }, {
    emailRedirectTo: `${window.location.origin}/auth/confirm`,
  });
  if (error) throw error;
  // Optional profile data must never block auth or progress.
  try {
    const profile = await client.from("profiles").upsert({ id: user.id, display_name: displayName.trim() || null }).abortSignal(AbortSignal.timeout(5000));
    if (profile.error) throw profile.error;
  } catch {
    return "Check your email to verify your address. Your display name could not be saved.";
  }
  return "Check your email to verify your address, then choose your password.";
}

export async function setAccountPassword(password: string) {
  const client = getSupabase();
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user?.email_confirmed_at) throw new Error("Verify your email before setting a password.");
  const result = await client.auth.updateUser({ password });
  if (result.error) throw result.error;
  if (result.data.user.id !== data.user.id) throw new Error("Unexpected account identity change.");
}

export async function requestPasswordReset(email: string, origin: string) {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/update-password`,
  });
  return error;
}

export async function updateRecoveredPassword(password: string) {
  const result = await getSupabase().auth.updateUser({ password });
  if (result.error) throw result.error;
  return result.data.user;
}

export function validateNewPassword(password: string, confirmation: string) {
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password !== confirmation) return "Passwords do not match.";
  return null;
}
