"use server";

import { aisleName } from "@/lib/desk";
import { TIME_ZONE } from "@/lib/dates";
import { redirect } from "next/navigation";
import { fail, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";
import type { SentWalk } from "@/lib/bay-walk";
import { bayWalkRows, notOurs, saveWalkSkus } from "@/lib/save-bay-walk";

/** Corrects a saved walk. New walks go through /api/walks so they can wait out a dead spot. */
export async function saveWalk(form: FormData) {
  const supabase = await requireUser();
  const walk = text(form, "walk");
  const path = `/walks/${walk}/edit`;
  let sent: Partial<SentWalk> = {};
  try {
    sent = JSON.parse(text(form, "sent"));
  } catch {
    fail(path, "Could not read the walk. Try saving again.");
  }
  const rows = bayWalkRows(sent, await notOurs(supabase, sent)) ?? { p_checks: [], p_bays: [], p_fixed: [] };
  const { error } = await supabase.rpc("save_bay_walk", { p_client: null, p_walk: walk, p_aisle: null, p_on: null, p_at: null, ...rows });
  if (error) fail(path, "The changes did not save. Try again.");
  await saveWalkSkus(supabase, sent.bays);
  await flash("Walk updated.");
  redirect(`/walks/${walk}?updated=1`);
}

export async function deleteWalk(form: FormData) {
  const supabase = await requireUser();
  const walk = text(form, "walk");
  const { error } = await supabase.rpc("delete_bay_walk", { p_walk: walk, p_zone: TIME_ZONE });
  if (error) fail(`/walks/${walk}`, "Could not delete the walk. Try again.");
  await flash(`${aisleName(text(form, "label"))} walk deleted.`);
  redirect("/");
}
