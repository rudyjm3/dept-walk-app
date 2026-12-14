import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "./all-rows";
import { CHECKS } from "./checks";
import { addDays, today } from "./dates";
import { levelName, ZONES } from "./issues";
import { sortAisles, spotCode, type SpotKind } from "./spots";

export type OpenItem = {
  key: string;
  /** Missing for a walk note that was not tied to a bay. */
  flagId: string | null;
  aisleId: string;
  aisle: string;
  spotId: string | null;
  where: string;
  what: string;
  note: string;
  safety: boolean;
  /** Where tapping the item goes, when not its bay. */
  href?: string;
};

type FlagRow = {
  id: string; place: string; issues: string[]; note: string;
  spots: { id: string; kind: SpotKind; num: number; active: boolean; aisles: { id: string; label: string } };
};
type CheckRow = { check_key: string; status: string; note: string; walk_check_spots: { spot_id: string }[] };
export type AisleWalks = { id: string; label: string; walks: { walk_checks: CheckRow[] }[] };

const placeName = (place: string) => {
  const [kind, level, zone] = place.split(":");
  if (kind === "shelf") return `${levelName(level)}, ${ZONES[Number(zone)].toLowerCase()}`;
  if (kind === "strip") return "Clip strip";
  if (kind === "stack") return "Wing stack";
  if (kind === "audit") return "Bear tag audit";
  return "From walk";
};

export function fromFlag(f: FlagRow): OpenItem {
  const { aisles } = f.spots;
  return {
    key: f.id, flagId: f.id, aisleId: aisles.id, aisle: aisles.label, spotId: f.spots.id,
    where: spotCode(aisles.label, f.spots.kind, f.spots.num),
    what: f.place.startsWith("walk:") ? f.issues.join(", ") : `${f.issues.join(", ")} (${placeName(f.place).toLowerCase()})`,
    note: f.note,
    ...(f.place === AUDIT_PLACE && { href: `/audit?aisle=${aisles.id}&spot=${f.spots.id}` }),
    safety: f.place === "walk:safety" || f.issues.includes("Safety issue"),
  };
}

/**
 * "Needs work" answers with no bay picked stay open until a later walk answers that
 * check again. `walks` must be newest first.
 */
export function aisleNotes(aisle: AisleWalks): OpenItem[] {
  return CHECKS.flatMap((c) => {
    const latest = aisle.walks
      .map((w) => w.walk_checks.find((x) => x.check_key === c.key && x.status !== "not_checked"))
      .find(Boolean);
    if (latest?.status !== "needs_work" || latest.walk_check_spots.length) return [];
    return [{
      key: `${aisle.id}:${c.key}`, flagId: null, aisleId: aisle.id, aisle: aisle.label, spotId: null,
      where: `Aisle ${aisle.label}`, what: c.label, note: latest.note, safety: c.key === "safety",
    }];
  });
}

export const sortItems = (items: OpenItem[]) =>
  sortAisles(items.map((i) => ({ ...i, label: i.aisle })))
    .sort((a, b) => Number(b.safety) - Number(a.safety));

/** The bear tag audit is the supervisor's own list, kept out of everything about aisle walks. */
export const AUDIT_PLACE = "audit:tags";

const flagQuery = (supabase: SupabaseClient, where: { department: string } | { aisle: string }) => {
  const column = "aisle" in where ? "id" : "department_id";
  const value = "aisle" in where ? where.aisle : where.department;
  return supabase.from("flags")
    .select("id, place, issues, note, spots!inner(id, kind, num, active, aisles!inner(id, label, department_id))")
    .is("fixed_at", null).eq("spots.active", true).eq(`spots.aisles.${column}`, value).order("created_at");
};

/** Tag problems from the audit that still need fixing. */
export async function loadAuditItems(supabase: SupabaseClient, department: string) {
  const { data, error } = await flagQuery(supabase, { department }).eq("place", AUDIT_PLACE);
  if (error) throw new Error(error.message);
  return sortItems(((data ?? []) as unknown as FlagRow[]).map(fromFlag));
}

/** What was marked in bay view in an aisle on one day (store time), done or not. */
export async function loadBayViewItems(supabase: SupabaseClient, aisle: string, day: string) {
  // Only bay view places, a day either side; read in pages so a long list is not cut off.
  const rows = await allRows((from, to) => supabase.from("flags")
    .select("id, place, issues, note, created_at, fixed_at, spots!inner(id, kind, num, active, aisles!inner(id, label, department_id))")
    .eq("spots.aisles.id", aisle).or("place.like.shelf:*,place.like.strip:*,place.like.stack:*")
    .gte("created_at", `${addDays(day, -1)}T00:00:00Z`).lt("created_at", `${addDays(day, 2)}T00:00:00Z`)
    .order("created_at").order("id").range(from, to));
  return (rows as unknown as (FlagRow & { created_at: string; fixed_at: string | null })[])
    .filter((f) => today(new Date(f.created_at)) === day)
    .map((f) => ({ ...fromFlag(f), done: !!f.fixed_at }));
}

export const DONE_LIMIT = 50;
export type DoneItems = { total: number; /** `retired` marks a bay or cap since taken off the aisle, which has no bay view. */
  items: (OpenItem & { at: string; by: string | null; retired: boolean })[] };

/** What was completed in a department, an aisle or one bay, newest first. */
export async function loadDoneItems(
  supabase: SupabaseClient,
  where: { department: string } | { aisle: string } | { spot: string },
): Promise<DoneItems> {
  const [column, value] = "spot" in where ? ["spots.id", where.spot]
    : "aisle" in where ? ["spots.aisles.id", where.aisle]
    : ["spots.aisles.department_id", where.department];
  const { data, count, error } = await supabase.from("flags")
    .select("id, place, issues, note, fixed_at, fixed_by, spots!inner(id, kind, num, active, aisles!inner(id, label, department_id))", { count: "exact" })
    .not("fixed_at", "is", null).neq("place", AUDIT_PLACE).eq(column, value)
    .order("fixed_at", { ascending: false }).limit(DONE_LIMIT);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as (FlagRow & { fixed_at: string; fixed_by: string | null })[];
  return { total: count ?? rows.length, items: rows.map((f) => ({ ...fromFlag(f), at: f.fixed_at, by: f.fixed_by, retired: !f.spots.active })) };
}

/** Everything from aisle walks still open in a department, or in one aisle. */
export async function loadOpenItems(supabase: SupabaseClient, where: { department: string } | { aisle: string }) {
  const column = "aisle" in where ? "id" : "department_id";
  const value = "aisle" in where ? where.aisle : where.department;
  const [flags, aisles] = await Promise.all([
    flagQuery(supabase, where).neq("place", AUDIT_PLACE),
    supabase.from("aisles")
      .select("id, label, walks(walk_checks(check_key, status, note, walk_check_spots(spot_id)))")
      .eq(column, value).eq("active", true)
      .order("created_at", { referencedTable: "walks", ascending: false })
      .limit(12, { referencedTable: "walks" }),
  ]);
  const failed = flags.error ?? aisles.error;
  if (failed) throw new Error(failed.message);
  return sortItems([
    ...((flags.data ?? []) as unknown as FlagRow[]).map(fromFlag),
    ...((aisles.data ?? []) as unknown as AisleWalks[]).flatMap(aisleNotes),
  ]);
}
