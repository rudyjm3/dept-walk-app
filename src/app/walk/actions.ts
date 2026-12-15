"use server";

import { TIME_ZONE } from "@/lib/dates";
import { redirect } from "next/navigation";
import { fail, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";
import { excludedSpots, walkChecks } from "@/lib/walk-checks";

/** Corrects a saved walk. New walks go through /api/walks so they can wait out a dead spot. */
export async function saveWalk(form: FormData) {
  const supabase = await requireUser();
  const walk = text(form, "walk");
  const path = `/walks/${walk}/edit`;
  let entries = {};
  try {
    entries = JSON.parse(text(form, "entries"));
  } catch {
    fail(path, "Could not read the form. Try saving again.");
  }
  const { error } = await supabase.rpc("update_walk", { p_walk: walk, p_checks: walkChecks(form.getAll("key"), entries, await excludedSpots(supabase, entries)) });
  if (error) fail(path, "The changes did not save. Try again.");
  await flash("Walk updated.");
  redirect(`/walks/${walk}?updated=1`);
}

export async function deleteWalk(form: FormData) {
  const supabase = await requireUser();
  const walk = text(form, "walk");
  const { error } = await supabase.rpc("delete_walk_day", { p_walk: walk, p_zone: TIME_ZONE });
  if (error) fail(`/walks/${walk}`, "Could not delete the walk. Try again.");
  await flash(`Aisle ${text(form, "label")} walk deleted.`);
  redirect("/");
}
