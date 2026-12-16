import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "./all-rows";
import { CHECKS } from "./checks";
import { addDays, today } from "./dates";
import { levelName, ZONES } from "./issues";
import { formatSku } from "./sku";
import { issueName } from "./tags";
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
  /** The issue names, shown as pills, and where on the bay they are (empty for a walk check). */
  tags: string[];
  place: string;
  note: string;
  safety: boolean;
  /** Where tapping the item goes, when not its bay. */
  href?: string;
};

type FlagRow = {
  id: string; place: string; issues: string[]; note: string; sku?: string;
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

/** What a strip or stack holds: the text to show, and its SKUs to tell a flag's own SKU against. */
export type Product = { text: string; skus: string[]; /** Still on a bay or cap of ours, so its completed items can be reopened. */ live?: boolean };
type Holder = { active: boolean; spots: { active: boolean; other_department: string } };
const isLive = (h: Holder) => h.active && h.spots.active && !h.spots.other_department;
const productText = (sku: string, description: string, department: string) =>
  [sku && `SKU ${formatSku(sku)}`, description, department && `dept ${department}`].filter(Boolean).join(" ");

/**
 * The SKU, description and department already saved for a clip strip or wing stack, by place,
 * so a flag on it says what the product is without it being typed again.
 */
export async function loadProducts(supabase: SupabaseClient, rows: FlagRow[]) {
  const ids = (kind: string) => rows.flatMap((f) => (f.place.startsWith(`${kind}:`) ? [f.place.slice(kind.length + 1)] : []));
  const [strips, stacks] = await Promise.all([
    ids("strip").length ? supabase.from("clip_strips").select("id, sku, item, other_department, active, spots(active, other_department)").in("id", ids("strip")) : { data: [], error: null },
    ids("stack").length ? supabase.from("wing_stacks").select("id, active, spots(active, other_department), wing_stack_skus(sku, description, other_department)").in("id", ids("stack")) : { data: [], error: null },
  ]);
  const failed = strips.error ?? stacks.error;
  if (failed) throw new Error(failed.message);
  const products = new Map<string, Product>();
  for (const c of (strips.data ?? []) as unknown as (Holder & { id: string; sku: string; item: string; other_department: string })[])
    products.set(`strip:${c.id}`, { text: productText(c.sku, c.item, c.other_department), skus: c.sku ? [c.sku] : [], live: isLive(c) });
  for (const w of (stacks.data ?? []) as unknown as (Holder & { id: string; wing_stack_skus: { sku: string; description: string; other_department: string }[] })[])
    products.set(`stack:${w.id}`, { text: w.wing_stack_skus.map((k) => productText(k.sku, k.description, k.other_department)).join("; "), skus: w.wing_stack_skus.map((k) => k.sku), live: isLive(w) });
  return products;
}

/** Flags as items, each with its product text ahead of its note. */
export async function flagItems(supabase: SupabaseClient, rows: FlagRow[]) {
  const products = await loadProducts(supabase, rows);
  return rows.map((f) => fromFlag(f, products.get(f.place)));
}

/** `product` is what the strip or stack holds; a SKU typed on the flag itself is shown too, if it adds anything. */
export function fromFlag(f: FlagRow, product: Product = { text: "", skus: [] }): OpenItem {
  const { aisles } = f.spots;
  const tags = [...new Set(f.issues.map(issueName))];
  const place = f.place.startsWith("walk:") ? "" : placeName(f.place).toLowerCase();
  return {
    tags, place,
    key: f.id, flagId: f.id, aisleId: aisles.id, aisle: aisles.label, spotId: f.spots.id,
    where: spotCode(aisles.label, f.spots.kind, f.spots.num),
    what: place ? `${tags.join(", ")} (${place})` : tags.join(", "),
    note: [product.text, f.sku && !product.skus.includes(f.sku) ? `SKU ${formatSku(f.sku)}` : "", f.note].filter(Boolean).join(" · "),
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
      where: `Aisle ${aisle.label}`, what: c.label, tags: [c.label], place: "", note: latest.note, safety: c.key === "safety",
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
    .select("id, place, issues, note, sku, spots!inner(id, kind, num, active, aisles!inner(id, label, department_id))")
    .is("fixed_at", null).eq("spots.active", true).eq(`spots.aisles.${column}`, value).order("created_at");
};

/** Tag problems from the audit that still need fixing. */
export async function loadAuditItems(supabase: SupabaseClient, department: string) {
  const { data, error } = await flagQuery(supabase, { department }).eq("place", AUDIT_PLACE);
  if (error) throw new Error(error.message);
  return sortItems(await flagItems(supabase, (data ?? []) as unknown as FlagRow[]));
}

/** What was marked in bay view in an aisle on one day (store time), done or not. */
export async function loadBayViewItems(supabase: SupabaseClient, aisle: string, day: string) {
  // Only bay view places, a day either side; read in pages so a long list is not cut off.
  const rows = await allRows((from, to) => supabase.from("flags")
    .select("id, place, issues, note, sku, created_at, fixed_at, spots!inner(id, kind, num, active, aisles!inner(id, label, department_id))")
    .eq("spots.aisles.id", aisle).or("place.like.shelf:*,place.like.strip:*,place.like.stack:*")
    .gte("created_at", `${addDays(day, -1)}T00:00:00Z`).lt("created_at", `${addDays(day, 2)}T00:00:00Z`)
    .order("created_at").order("id").range(from, to));
  const ofDay = (rows as unknown as (FlagRow & { created_at: string; fixed_at: string | null })[])
    .filter((f) => today(new Date(f.created_at)) === day);
  return (await flagItems(supabase, ofDay)).map((item, i) => ({ ...item, done: !!ofDay[i].fixed_at }));
}

export const DONE_LIMIT = 50;
export type DoneItems = { total: number; items: (OpenItem & { at: string; by: string | null;
  /** A bay or cap since taken off the aisle, which has no bay view. */ retired: boolean;
  canUndo: boolean })[] };

/**
 * What was completed in a department, an aisle or one bay, newest first. Aisle walk
 * items, unless `audit` asks for the bear tag audit's own.
 */
export async function loadDoneItems(
  supabase: SupabaseClient,
  where: { department: string } | { aisle: string } | { spot: string },
  audit = false,
): Promise<DoneItems> {
  const [column, value] = "spot" in where ? ["spots.id", where.spot]
    : "aisle" in where ? ["spots.aisles.id", where.aisle]
    : ["spots.aisles.department_id", where.department];
  const query = supabase.from("flags")
    .select("id, place, issues, note, sku, fixed_at, fixed_by, spots!inner(id, kind, num, active, other_department, aisles!inner(id, label, department_id))", { count: "exact" })
    .not("fixed_at", "is", null).eq(column, value)
    .order("fixed_at", { ascending: false }).limit(DONE_LIMIT);
  const { data, count, error } = await (audit ? query.eq("place", AUDIT_PLACE) : query.neq("place", AUDIT_PLACE));
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as (FlagRow & { fixed_at: string; fixed_by: string | null; spots: { other_department: string } })[];
  const products = await loadProducts(supabase, rows);
  return {
    total: count ?? rows.length,
    items: rows.map((f) => ({
      ...fromFlag(f, products.get(f.place)), at: f.fixed_at, by: f.fixed_by, retired: !f.spots.active,
      // A strip or stack may have moved since: what counts is where it is now, not where it was done.
      canUndo: /^(strip|stack):/.test(f.place) ? !!products.get(f.place)?.live : f.spots.active && !f.spots.other_department,
    })),
  };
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
    ...(await flagItems(supabase, (flags.data ?? []) as unknown as FlagRow[])),
    ...((aisles.data ?? []) as unknown as AisleWalks[]).flatMap(aisleNotes),
  ]);
}
