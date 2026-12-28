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

/**
 * For pages only. The proxy has just checked the PIN lock for this same request, so it is not asked
 * again; and while locked the database returns nothing, whatever a page asks for.
 */
export async function pageUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

/** A client for a signed-in, unlocked user. Anyone else is sent to sign in. For actions and downloads. */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const { data: locked, error } = await supabase.rpc("session_locked");
  if (error) throw new Error(`Database not ready: ${error.message}`);
  if (locked) redirect("/unlock");
  return supabase;
}
