import type { SupabaseClient } from "@supabase/supabase-js";
import { AISLE_NOTE, CHECKS } from "./checks";
import { WALK_TAGS, walkTag } from "./walk-tags";
import type { SentWalk } from "./bay-walk";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const words = (list: unknown) => (Array.isArray(list) ? list.map(String) : []);
const ids = (list: unknown) => words(list).filter((id) => UUID.test(id));

/** Tidies a walk done bay by bay into what the database saves, or null when there is nothing in it. */
export function bayWalkRows(sent: Partial<Record<keyof SentWalk, unknown>>, excluded: Set<string> = new Set()) {
  const known = new Set(CHECKS.map((c) => c.key));
  const bays = (Array.isArray(sent.bays) ? sent.bays : []).flatMap((b) => {
    const spot = String(b?.spot ?? "");
    if (!UUID.test(spot) || excluded.has(spot)) return [];
    const tags = (Array.isArray(b.tags) ? b.tags : []).filter((t: { key?: unknown }) => known.has(String(t?.key)) && t.key !== AISLE_NOTE)
      .map((t: { key: string; issues?: unknown; open?: unknown }) => ({
        key: t.key, open: t.open === true, issues: words(t.issues).filter((i) => walkTag(t.key)?.issues?.includes(i)),
      }));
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
