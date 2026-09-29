import { NextRequest, NextResponse } from "next/server";
import { AccountDeletionError, deleteCurrentAccount } from "@/lib/account-deletion-core";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const client = getServerSupabase();
    const admin = getAdminSupabase();
    await deleteCurrentAccount({
      currentUser: async () => {
        const { data, error } = await client.auth.getUser();
        if (error || !data.user) return null;
        return { id: data.user.id, is_anonymous: data.user.is_anonymous };
      },
      deleteAuthUser: async (userId) => {
        const { error } = await admin.auth.admin.deleteUser(userId);
        if (error) throw new Error("Account deletion failed.");
      },
      clearSession: async () => { await client.auth.signOut({ scope: "local" }); },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AccountDeletionError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Account deletion failed." }, { status: 500 });
  }
}
