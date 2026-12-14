"use server";

import { redirect } from "next/navigation";
import { safePath, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { dropEmptyWalk } from "@/lib/day-walk";
import { AUDIT_PLACE } from "@/lib/open-items";
import { requireUser } from "@/lib/supabase/server";

export async function finishItem(form: FormData) {
  const supabase = await requireUser();
  const back = safePath(text(form, "back"), "/open");
  const { error } = await supabase.from("flags")
    .update({ fixed_at: new Date().toISOString(), fixed_by: text(form, "by") === "associate" ? "associate" : "me" })
    .eq("id", text(form, "id"));
  if (!error) await flash("Marked done.");
  redirect(error ? `${back}?error=${encodeURIComponent("Could not mark it done.")}` : back);
}

/** For an item entered by mistake: erased, so it never counts as done. */
export async function removeItem(form: FormData) {
  const supabase = await requireUser();
  const back = safePath(text(form, "back"), "/open");
  const { data, error } = await supabase.from("flags").delete().eq("id", text(form, "id"))
    .select("spot_id, place, created_at").maybeSingle();
  let failed = !!error;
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
  if (!failed) await flash("Removed.");
  redirect(failed ? `${back}?error=${encodeURIComponent("Could not remove it.")}` : back);
}
