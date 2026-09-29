import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseConfig } from "./config";

export function getServerSupabase() {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured.");
  const store = cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(values) {
        // Cookie writes are available in route handlers; middleware handles refresh for Server Components.
        try { values.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* Server Component */ }
      },
    },
  });
}
