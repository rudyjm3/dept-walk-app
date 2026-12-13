import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

export async function createClient() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages cannot write cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}

/** A client for a signed-in, unlocked user. Anyone else is sent to sign in. */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const { data: locked, error } = await supabase.rpc("session_locked");
  if (error) throw new Error(`Database not ready: ${error.message}`);
  if (locked) redirect("/unlock");
  return supabase;
}
