"use server";

import { redirect } from "next/navigation";
import { safePath, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { today, workWeek } from "@/lib/dates";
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
  // A tag problem also leaves a red mark on the audit, which goes with it.
  if (data?.place === AUDIT_PLACE) {
    const { error: markError } = await supabase.from("tag_audits").delete().eq("spot_id", data.spot_id)
      .gte("week_start", workWeek(today(new Date(data.created_at))).start).neq("issues", "{}");
    failed = !!markError;
  }
  if (!failed) await flash("Removed.");
  redirect(failed ? `${back}?error=${encodeURIComponent("Could not remove it.")}` : back);
}
