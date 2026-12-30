import type { SupabaseClient } from "@supabase/supabase-js";
import { AISLE_NOTE, CHECKS } from "./checks";
import { parseSku } from "./sku";
import { WALK_TAGS, walkTag } from "./walk-tags";
import { currentTags, type SentWalk } from "./bay-walk";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const words = (list: unknown) => (Array.isArray(list) ? list.map(String) : []);
const ids = (list: unknown) => words(list).filter((id) => UUID.test(id));

/** Tidies a walk done bay by bay into what the database saves, or null when there is nothing in it. */
export function bayWalkRows(sent: Partial<Record<keyof SentWalk, unknown>>, excluded: Set<string> = new Set()) {
  const known = new Set(CHECKS.map((c) => c.key));
  const bays = (Array.isArray(sent.bays) ? sent.bays : []).flatMap((b) => {
    const spot = String(b?.spot ?? "");
    if (!UUID.test(spot) || excluded.has(spot)) return [];
    // A walk kept on a tablet from before may still send old keys and names.
    const given = (Array.isArray(b.tags) ? b.tags : []).map((t: { key?: unknown; issues?: unknown; open?: unknown }) => {
      const [[key, issues]] = Object.entries(currentTags({ [String(t?.key)]: words(t?.issues) }));
      return { key, open: t?.open === true, issues: issues.filter((i) => walkTag(key)?.issues?.includes(i)) };
    });
    const tags = given.filter((t: { key: string }, i: number) => known.has(t.key) && t.key !== AISLE_NOTE && given.findIndex((o: { key: string }) => o.key === t.key) === i);
    return [{ spot, note: String(b.note ?? "").slice(0, 1000), tags }];
  });
  const note = String(sent.note ?? "").trim().slice(0, 1000);
  const fixedNotes = words(sent.fixedNotes).filter((k) => known.has(k));
  const openNotes = new Set(words(sent.openNotes));
  if (!bays.length && !note && !fixedNotes.length) return null;

  const needsWork = new Set(bays.flatMap((b) => b.tags.map((t: { key: string }) => t.key)));
  const label = (key: string) => CHECKS.find((c) => c.key === key)?.label ?? key;
  const row = (key: string, status: string, text = "") => ({ key, label: label(key), status, note: text });
  const checks = [
    // Tagged at a bay, which leaves an aisle note on the same check as open as it was.
    ...[...needsWork].map((key) => ({ ...row(key, "needs_work"), ...(openNotes.has(key) && { note_open: true }) })),
    // Looked at, and nothing found. A tag with an aisle note still open on it has no such answer.
    ...(bays.length ? WALK_TAGS : []).filter((t) => !needsWork.has(t.key) && !openNotes.has(t.key) && !fixedNotes.includes(t.key)).map((t) => row(t.key, "ok")),
    ...fixedNotes.filter((k) => !needsWork.has(k) && !(k === AISLE_NOTE && note)).map((key) => ({ ...row(key, "ok"), fixed: true })),
    ...(note ? [{ ...row(AISLE_NOTE, "needs_work", note), ...(openNotes.has(AISLE_NOTE) && { note_open: true }) }] : []),
  ];
  return { p_checks: checks, p_bays: bays, p_fixed: ids(sent.fixed) };
}

/** Bays that now belong to another department: a walk started before that may still send them. */
export async function notOurs(supabase: SupabaseClient, sent: { bays?: unknown }): Promise<Set<string>> {
  const spots = ids((Array.isArray(sent.bays) ? sent.bays : []).map((b) => b?.spot));
  if (!spots.length) return new Set();
  const { data } = await supabase.from("spots").select("id").in("id", spots).neq("other_department", "");
  return new Set((data ?? []).map((r) => r.id as string));
}

/** The SKUs of bays tagged out of stock go on their items, once the walk is saved. */
export async function saveWalkSkus(supabase: SupabaseClient, bays: unknown) {
  for (const b of Array.isArray(bays) ? bays : []) {
    const spot = String(b?.spot ?? "");
    const sku = parseSku(String(b?.sku ?? ""));
    if (!UUID.test(spot) || !sku) continue;
    await supabase.from("flags").update({ sku, skus: [{ sku, description: "" }] })
      .eq("spot_id", spot).eq("place", "walk:out_of_stock").is("fixed_at", null).eq("sku", "");
  }
}
