"use server";

import { redirect } from "next/navigation";
import { CHECKS, STATUSES, type Status } from "@/lib/checks";
import { today } from "@/lib/dates";
import { fail, text } from "@/lib/form";
import { requireUser } from "@/lib/supabase/server";

type Entry = { status?: string; note?: string; spots?: string[] };

export async function saveWalk(form: FormData) {
  const supabase = await requireUser();
  const aisle = text(form, "aisle");
  const path = `/walk/${aisle}`;
  let entries: Record<string, Entry> = {};
  try {
    entries = JSON.parse(text(form, "entries"));
  } catch {
    fail(path, "Could not read the form. Try saving again.");
  }
  const keys = new Set(form.getAll("key").map(String));
  const checks = CHECKS.filter((c) => keys.has(c.key)).map((c) => {
    const e = entries[c.key] ?? {};
    const status: Status = STATUSES.find((s) => s === e.status) ?? "not_checked";
    return {
      key: c.key, label: c.label, status,
      note: String(e.note ?? "").slice(0, 1000),
      spots: status === "needs_work" ? (e.spots ?? []) : [],
    };
  });
  const { data, error } = await supabase.rpc("save_walk", { p_aisle: aisle, p_on: today(), p_checks: checks });
  if (error) fail(path, "The walk did not save. Your entries are still here; try again.");
  redirect(`/walks/${data}?saved=${aisle}`);
}
