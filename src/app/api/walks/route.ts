import { today } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { walkChecks } from "@/lib/walk-checks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reply = (status: number, body: object = {}) => Response.json(body, { status });

/** Saves a new walk, whether sent straight away or later from the tablet's queue. */
export async function POST(request: Request) {
  // Only this site's own pages may post here.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!request.headers.get("content-type")?.startsWith("application/json") || (origin && new URL(origin).host !== host))
    return reply(403);

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return reply(401);
  const { data: locked, error: lockError } = await supabase.rpc("session_locked");
  if (lockError) return reply(503);
  if (locked) return reply(423);

  const body = await request.json().catch(() => null);
  if (!body || !UUID.test(body.id) || !UUID.test(body.aisle) || !Array.isArray(body.keys) || typeof body.entries !== "object" || !body.entries)
    return reply(400);
  const now = today();
  const on = typeof body.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.on) && body.on <= now ? body.on : now;

  const save = () => supabase.rpc("save_walk_once", {
    p_client: body.id, p_aisle: body.aisle, p_on: on, p_checks: walkChecks(body.keys, body.entries),
  });
  let { data, error } = await save();
  // The same walk sent twice at once: the second try finds the first one.
  if (error?.code === "23505") ({ data, error } = await save());
  // Bad data or a rule in the database turns it down; anything else is worth another try.
  if (error) return reply(/^(22|23|P0)/.test(error.code ?? "") ? 400 : 503);
  return reply(200, { walk: data });
}
