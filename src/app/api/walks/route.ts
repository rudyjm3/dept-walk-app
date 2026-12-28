import { today } from "@/lib/dates";
import { bayWalkRows, notOurs } from "@/lib/save-bay-walk";
import { apiAccess } from "@/lib/supabase/api";
import { excludedSpots, walkChecks } from "@/lib/walk-checks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reply = (status: number, body: object = {}) => Response.json(body, { status });

/** Saves a new walk, whether sent straight away or later from the tablet's queue. */
export async function POST(request: Request) {
  // Only this site's own pages may post here.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!request.headers.get("content-type")?.startsWith("application/json") || (origin && new URL(origin).host !== host))
    return reply(403);

  const access = await apiAccess();
  if (access.status !== 200) return reply(access.status);
  const { supabase } = access;

  const body = await request.json().catch(() => null);
  if (!body || !UUID.test(body.id) || !UUID.test(body.aisle)) return reply(400);
  const byBay = Array.isArray(body.bays);
  // A walk from the old form may still be waiting on a tablet.
  if (!byBay && (!Array.isArray(body.keys) || typeof body.entries !== "object" || !body.entries)) return reply(400);
  const now = today();
  const on = typeof body.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.on) && body.on <= now ? body.on : now;

  // Sent late: it takes its place by when it was walked.
  const walked = Date.parse(body.at);
  const at = Date.now() - walked > 2 * 60_000 ? new Date(walked).toISOString() : null;

  // Either way this fills in the walk bay view started that day, if there is one.
  const rows = byBay ? bayWalkRows(body, await notOurs(supabase, body)) : null;
  if (byBay && !rows) return reply(400);
  const { data, error } = rows ? await supabase.rpc("save_bay_walk", {
    p_client: body.id, p_walk: null, p_aisle: body.aisle, p_on: on, p_at: at, ...rows,
  }) : await supabase.rpc("save_day_walk", {
    p_client: body.id, p_aisle: body.aisle, p_on: on, p_checks: walkChecks(body.keys, body.entries, await excludedSpots(supabase, body.entries)), p_at: at,
  });
  // Bad data or a rule in the database turns it down; anything else is worth another try.
  if (error) return reply(/^(22|23|P0)/.test(error.code ?? "") ? 400 : 503);
  return reply(200, { walk: data });
}
