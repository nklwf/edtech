import { getSupabase } from "./supabase/client";

export async function getDisplayName(userId: string) {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  const name = typeof data?.display_name === "string" ? data.display_name.trim() : "";
  return name || null;
}
