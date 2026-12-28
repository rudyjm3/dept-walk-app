import type { SupabaseClient } from "@supabase/supabase-js";
import { coverWalkItems, giveBack, type Absorbed } from "./absorb";
import { today } from "./dates";
import { dropEmptyWalk } from "./day-walk";
import { AUDIT_PLACE } from "./open-items";
import { AUDIT_FIELDS, FLAG_FIELDS, restorable, type Removed } from "./removed";

/** What a button on an open item gets back: when it was done, by the server's clock, or what went wrong. */
export type ItemResult = { error: string } | { at: number; removed?: Removed };
const done = (removed?: Removed): ItemResult => ({ at: Date.now(), ...(removed && { removed }) });

export async function finishItem(supabase: SupabaseClient, id: string, by: unknown): Promise<ItemResult> {
  const { error } = await supabase.from("flags")
    .update({ fixed_at: new Date().toISOString(), fixed_by: by === "associate" ? "associate" : "me" }).eq("id", id).is("fixed_at", null);
  return error ? { error: "Could not mark it done. Try again." } : done();
}

export async function undoItem(supabase: SupabaseClient, id: string): Promise<ItemResult> {
  const problem = await reopen(supabase, id);
  return problem ? { error: problem } : done();
}

/** For an item entered by mistake: erased, so it never counts as done. What was erased goes back to the screen for Undo. */
export async function deleteItem(supabase: SupabaseClient, id: string): Promise<ItemResult> {
  const failed = { error: "Could not delete it. Try again." };
  const { data, error: missing } = await supabase.from("flags").select(FLAG_FIELDS).eq("id", id).maybeSingle();
  if (missing) return failed;
  // Already gone: nothing to bring back.
  if (!data) return done();
  const flag = data as unknown as { spot_id: string; place: string; created_at: string; absorbed?: Absorbed[] };
  let audit: Record<string, unknown> | undefined;
  // A tag problem also leaves a red mark on the audit, which goes first: the item is what offers another try.
  // Only the latest mark goes, so earlier weeks' audit history stays.
  if (flag.place === AUDIT_PLACE) {
    const { data: latest, error } = await supabase.from("tag_audits").select(AUDIT_FIELDS).eq("spot_id", flag.spot_id)
      .neq("issues", "{}").order("week_start", { ascending: false }).limit(1).maybeSingle();
    if (error) return failed;
    if (latest) {
      audit = latest as unknown as Record<string, unknown>;
      if ((await supabase.from("tag_audits").delete().eq("spot_id", flag.spot_id).eq("week_start", audit.week_start as string)).error) return failed;
    }
  }
  if ((await supabase.from("flags").delete().eq("id", id)).error) {
    if (audit) await supabase.from("tag_audits").insert(audit);
    return failed;
  }
  if (/^(shelf|strip|stack):/.test(flag.place)) await dropEmptyWalk(supabase, flag.spot_id, flag.created_at);
  // What the mark had taken over from a walk was no mistake: it goes back to being that walk's item.
  if (flag.absorbed?.length) await giveBack(supabase, flag.spot_id, flag.absorbed);
  return done({ flag: data as unknown as Record<string, unknown>, ...(audit && { audit }) });
}

export async function restoreItem(supabase: SupabaseClient, removed: Removed): Promise<ItemResult> {
  const { flag, audit } = restorable(removed);
  const spot = await spotNow(supabase, String(flag.place), String(flag.spot_id));
  if (!spot) return { error: REMOVED };
  flag.spot_id = spot;
  // Every step can be run again, so if one fails Undo stays on the screen to finish the rest.
  const again = { error: "It is not all back yet. Tap Undo again." };
  const { error } = await supabase.from("flags").upsert(flag, { onConflict: "id", ignoreDuplicates: true });
  if (error) return { error: error.code === "23505" ? "The same thing is already open there." : "Could not bring it back. Tap Undo again." };
  if (audit && (await supabase.from("tag_audits").upsert(audit, { onConflict: "spot_id,week_start", ignoreDuplicates: true })).error) return again;
  if ((flag.absorbed as Absorbed[] | undefined)?.length) await coverWalkItems(supabase, String(flag.spot_id), String(flag.place), flag.issues as string[]);
  // A mark in bay view belongs to that day's walk, which went too if this was all it held.
  if (/^(shelf|strip|stack):/.test(String(flag.place))
    && (await supabase.rpc("start_day_walk", { p_spot: flag.spot_id, p_day: today(new Date(String(flag.created_at))) })).error) return again;
  return done();
}

const REMOVED = "That item was removed from its bay, so it cannot be reopened.";

/** A clip strip or wing stack may have been moved since: its item goes where it is now. Null when it was removed. */
async function spotNow(supabase: SupabaseClient, place: string, spot: string): Promise<string | null> {
  const [kind, id] = place.split(":");
  if (kind !== "strip" && kind !== "stack") return spot;
  const { data } = await supabase.from(kind === "strip" ? "clip_strips" : "wing_stacks")
    .select("spot_id, spots!inner(active)").eq("id", id).eq("active", true).eq("spots.active", true).maybeSingle();
  return data?.spot_id ?? null;
}

/** Puts an item marked done by mistake back on the open list. Returns what went wrong, if anything. */
export async function reopen(supabase: SupabaseClient, id: string): Promise<string | null> {
  const { data: flag } = await supabase.from("flags").select("spot_id, place").eq("id", id).not("fixed_at", "is", null).maybeSingle();
  if (!flag) return "That item is not marked done any more.";
  const spot = await spotNow(supabase, flag.place, flag.spot_id);
  if (!spot) return REMOVED;
  const { data, error } = await supabase.from("flags").update({ fixed_at: null, fixed_by: null, spot_id: spot })
    .eq("id", id).select("fixed_at").maybeSingle();
  if (error?.code === "23505") return "The same thing is already open there.";
  if (error || !data) return "Could not undo it.";
  // The database keeps items closed on a bay that now belongs to another department.
  return data.fixed_at ? "That bay belongs to another department." : null;
}
