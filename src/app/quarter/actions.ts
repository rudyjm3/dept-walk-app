"use server";

import { redirect } from "next/navigation";
import { flash } from "@/lib/flash";
import { fail, text } from "@/lib/form";
import { markReviewed } from "@/lib/quarter-mark";
import { parseSku } from "@/lib/sku";
import { requireUser } from "@/lib/supabase/server";

/** Looked at, and nothing is different this quarter. */
export async function noChange(form: FormData) {
  const supabase = await requireUser();
  const kind = text(form, "kind");
  const id = text(form, "id");
  if (!(await markReviewed(supabase, kind, id, text(form, "quarter")))) fail(`/quarter/${kind}/${id}`, "Could not mark it reviewed.");
  await flash("Marked reviewed.");
  redirect("/quarter");
}

export async function saveCap(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const path = `/quarter/cap/${id}`;
  const descriptions = form.getAll("description").map((v) => String(v).trim().slice(0, 120));
  const skus = form.getAll("sku").map((v, i) => ({ sku: parseSku(String(v)), description: descriptions[i] ?? "" }))
    .filter((k) => k.sku !== "" || k.description).slice(0, 20);
  if (skus.some((k) => !k.sku)) fail(path, "A SKU is 6 or 10 digits. Nothing was saved.");
  const quarterly = !!form.get("quarterly");
  // The field is only there once the database has the column.
  const typed = form.get("code");
  const number = Number(typed);
  if (typed && !(Number.isInteger(number) && number >= 1 && number <= 999)) fail(path, "An EC number is 1 to 999. Nothing was saved.");
  const { error } = await supabase.from("spots").update({ quarterly, cap_skus: skus, ...(typed === null ? {} : { cap_number: typed ? number : null }) }).eq("id", id).eq("kind", "end_cap");
  if (error || (quarterly && !(await markReviewed(supabase, "cap", id, text(form, "quarter"))))) fail(path, "Could not save the end cap.");
  await flash("End cap saved.");
  redirect("/quarter");
}
