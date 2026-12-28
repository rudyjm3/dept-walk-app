import { cookies } from "next/headers";
import { AWAKE_COOKIE } from "@/lib/env";
import { createClient } from "./server";

/**
 * The sign-in and lock check for /api routes, which the proxy skips. An idle session is
 * locked here too, but calling these does not count as activity.
 */
export async function apiAccess() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { status: 401 as const };
  const idle = !(await cookies()).has(AWAKE_COOKIE);
  const { data: locked, error } = await supabase.rpc("check_lock", { p_idle: idle });
  if (error) return { status: 503 as const };
  if (locked) return { status: 423 as const };
  return { status: 200 as const, supabase };
}

/** Whether a JSON post came from this site's own pages. */
export function ownPost(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return !!request.headers.get("content-type")?.startsWith("application/json") && (!origin || new URL(origin).host === host);
  } catch {
    return false;
  }
}
