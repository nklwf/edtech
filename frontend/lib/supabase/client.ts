import { createBrowserClient } from "@supabase/ssr";
import { supabaseConfig } from "./config";

export function getSupabase() {
  const config = supabaseConfig();
  if (!config) throw new Error("Progress storage is not configured. Set the Supabase environment variables.");
  return createBrowserClient(config.url, config.key);
}
