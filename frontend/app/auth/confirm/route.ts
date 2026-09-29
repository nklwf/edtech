import { NextRequest, NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const code = url.searchParams.get("code");
  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, url.origin));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  try {
    const client = getServerSupabase();
    const result = code
      ? await client.auth.exchangeCodeForSession(code)
      : token_hash && (type === "email_change" || type === "signup")
        ? await client.auth.verifyOtp({ token_hash, type })
        : { error: new Error("Missing verification token") };
    if (!result.error) return redirect("/auth/set-password");
  } catch { /* Show a safe, recoverable verification error; do not log credentials. */ }
  return redirect("/signup?verification=failed");
}
