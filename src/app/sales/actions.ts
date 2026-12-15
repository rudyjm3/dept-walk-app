"use server";

import { redirect } from "next/navigation";
import { checkDraft, RANKS, type Draft, type Kind } from "@/lib/sales";
import { text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";

export async function saveReview(_: { error: string }, form: FormData) {
  const supabase = await requireUser();
  const aisle = text(form, "aisle");
  const kind: Kind = text(form, "kind") === "weekly" ? "weekly" : "monthly";
  const start = text(form, "start");
  let draft: Draft;
  try {
    draft = JSON.parse(text(form, "draft"));
  } catch {
    return { error: "Could not read the form. Try saving again." };
  }
  // A bay that now belongs to another department cannot stay in a review: it must be picked again.
  const lines = [...RANKS.flatMap((r) => [...(draft.bays?.[r] ?? []), ...(draft.skus?.[r] ?? [])])];
  const used = [...new Set(lines.map((l) => l.spot).filter(Boolean))];
  if (used.length) {
    const { data } = await supabase.from("spots").select("id").in("id", used).neq("other_department", "");
    const gone = new Set((data ?? []).map((r) => r.id as string));
    for (const l of lines) if (gone.has(l.spot)) l.spot = "";
  }
  const checked = checkDraft(draft);
  if (checked.error !== undefined) return { error: checked.error };
  const { error } = await supabase.rpc("save_review", {
    p_aisle: aisle, p_kind: kind, p_start: start, p_as_of: draft.asOf, p_bays: checked.bays, p_skus: checked.skus,
  });
  if (error) return { error: "The review did not save. Your entries are still here; try again." };
  await flash("Sales review saved.");
  redirect(`/sales/${aisle}?kind=${kind}&start=${start}&saved=1`);
}
