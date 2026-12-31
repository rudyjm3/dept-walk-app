import { cookies } from "next/headers";
import { AWAKE_COOKIE, AWAKE_OPTIONS } from "@/lib/env";
import { deleteItem, finishItem, noStock, restoreItem, saveStock, undoItem } from "@/lib/item-work";
import { approve, packed } from "@/lib/onhands-work";
import { readStock } from "@/lib/stock-info";
import { apiAccess, ownPost } from "@/lib/supabase/api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The buttons on an open item: done, deleted, and Undo for either. */
export async function POST(request: Request) {
  if (!ownPost(request)) return new Response(null, { status: 403 });
  const access = await apiAccess();
  if (access.status !== 200) return new Response(null, { status: access.status });
  const { supabase } = access;
  // Unlike background syncing, a tap is someone using the app, so it holds off the PIN lock.
  (await cookies()).set(AWAKE_COOKIE, "1", AWAKE_OPTIONS);

  const body = await request.json().catch(() => null);
  if (!body || !UUID.test(body.id)) return new Response(null, { status: 400 });
  if (body.do === "finish") return Response.json(await finishItem(supabase, body.id, body.by));
  if (body.do === "nostock") return Response.json(await noStock(supabase, body.id, body.sku, readStock(body.due, body.noDue, body.comment)));
  if (body.do === "stock") {
    const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, 20) as Record<string, unknown>[];
    return Response.json(await saveStock(supabase, body.id, rows.map((r) => ({ sku: String(r?.sku ?? ""), info: readStock(r?.due, r?.noDue, r?.comment) }))));
  }
  if (body.do === "pack" && UUID.test(body.change)) return Response.json(await packed(supabase, body.id, body.change));
  if (body.do === "ok" && UUID.test(body.change)) {
    const problem = await approve(supabase, body.id, body.change, String(body.seen ?? ""));
    return Response.json(problem ? { error: problem } : { at: Date.now() });
  }
  if (body.do === "undo") return Response.json(await undoItem(supabase, body.id));
  if (body.do === "delete") return Response.json(await deleteItem(supabase, body.id));
  if (body.do === "restore" && body.removed?.flag) return Response.json(await restoreItem(supabase, body.removed));
  return new Response(null, { status: 400 });
}
