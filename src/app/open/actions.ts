"use server";

import { giveBack, type Absorbed } from "@/lib/absorb";
import { fail, safePath, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { dropEmptyWalk } from "@/lib/day-walk";
import { stay } from "@/lib/stay";
import { AUDIT_PLACE } from "@/lib/open-items";
import { requireUser } from "@/lib/supabase/server";

export async function finishItem(form: FormData) {
  const supabase = await requireUser();
  const back = safePath(text(form, "back"), "/open");
  const { error } = await supabase.from("flags")
    .update({ fixed_at: new Date().toISOString(), fixed_by: text(form, "by") === "associate" ? "associate" : "me" })
    .eq("id", text(form, "id"));
  if (error) fail(back, "Could not mark it done.");
  await flash("Marked done.");
  await stay(back);
}

/** Puts an item marked done by mistake back on the open list. */
export async function reopenItem(form: FormData) {
  const supabase = await requireUser();
  const back = safePath(text(form, "back"), "/open");
  const id = text(form, "id");
  const { data: flag } = await supabase.from("flags").select("spot_id, place").eq("id", id).not("fixed_at", "is", null).maybeSingle();
  if (!flag) fail(back, "That item is not marked done any more.");
  // A clip strip or wing stack may have been moved since: the item goes where it is now.
  let spot: string = flag.spot_id;
  const [kind, fixtureId] = (flag.place as string).split(":");
  if (kind === "strip" || kind === "stack") {
    const { data } = await supabase.from(kind === "strip" ? "clip_strips" : "wing_stacks")
      .select("spot_id, spots!inner(active)").eq("id", fixtureId).eq("active", true).eq("spots.active", true).maybeSingle();
    if (!data) fail(back, "That item was removed from its bay, so it cannot be reopened.");
    spot = data.spot_id;
  }
  const { data, error } = await supabase.from("flags").update({ fixed_at: null, fixed_by: null, spot_id: spot })
    .eq("id", id).select("fixed_at").maybeSingle();
  if (error?.code === "23505") fail(back, "The same thing is already open there.");
  if (error || !data) fail(back, "Could not undo it.");
  // The database keeps items closed on a bay that now belongs to another department.
  if (data.fixed_at) fail(back, "That bay belongs to another department.");
  await flash("Back on the open list.");
  await stay(back);
}

/** For an item entered by mistake: erased, so it never counts as done. */
export async function removeItem(form: FormData) {
  const supabase = await requireUser();
  const back = safePath(text(form, "back"), "/open");
  const { data, error } = await supabase.from("flags").delete().eq("id", text(form, "id"))
    .select("spot_id, place, created_at, fixed_at, absorbed").maybeSingle();
  let failed = !!error;
  // What the mark had taken over from a walk was no mistake: it goes back to being that walk's item.
  if (data && !data.fixed_at) for (const a of (data.absorbed ?? []) as Absorbed[]) await giveBack(supabase, data.spot_id, a);
  // A tag problem also leaves a red mark on the audit. Only the latest one goes, so
  // earlier weeks' audit history stays.
  if (data?.place === AUDIT_PLACE) {
    const latest = await supabase.from("tag_audits").select("week_start").eq("spot_id", data.spot_id)
      .neq("issues", "{}").order("week_start", { ascending: false }).limit(1).maybeSingle();
    const cleared = latest.data
      ? await supabase.from("tag_audits").delete().eq("spot_id", data.spot_id).eq("week_start", latest.data.week_start)
      : latest;
    failed = !!cleared.error;
  }
  if (data && /^(shelf|strip|stack):/.test(data.place)) await dropEmptyWalk(supabase, data.spot_id, data.created_at);
  if (failed) fail(back, "Could not remove it.");
  await flash("Removed.");
  await stay(back);
}
