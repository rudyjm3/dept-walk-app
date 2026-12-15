import type { SupabaseClient } from "@supabase/supabase-js";
import { CHECKS, STATUSES, type Status } from "./checks";

type Entry = { status?: string; note?: string; spots?: string[] };

/** Tidies what the walk form sent into what the database saves. */
export function walkChecks(keys: unknown[], entries: Record<string, Entry>, excluded: Set<string> = new Set()) {
  const wanted = new Set(keys.map(String));
  return CHECKS.filter((c) => wanted.has(c.key)).map((c) => {
    const e = entries[c.key] ?? {};
    let status: Status = STATUSES.find((s) => s === e.status) ?? "not_checked";
    const sent = status === "needs_work" && Array.isArray(e.spots) ? e.spots : [];
    const spots = sent.filter((id) => !excluded.has(id));
    let note = String(e.note ?? "").slice(0, 1000);
    // Only bays that are no longer ours were picked: nothing is left to fix, and it must not become an aisle-wide problem.
    if (sent.length && !spots.length) { status = "not_checked"; note = ""; }
    return { key: c.key, label: c.label, status, note, spots };
  });
}

/** Bays that now belong to another department: a walk form opened before that may still send them. */
export async function excludedSpots(supabase: SupabaseClient, entries: Record<string, Entry>): Promise<Set<string>> {
  const ids = [...new Set(Object.values(entries ?? {}).flatMap((e) => (Array.isArray(e?.spots) ? e.spots.map(String) : [])))];
  if (!ids.length) return new Set();
  const { data } = await supabase.from("spots").select("id").in("id", ids).neq("other_department", "");
  return new Set((data ?? []).map((r) => r.id as string));
}
