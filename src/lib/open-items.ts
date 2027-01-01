import { hasOwnStock, ownStock, stockWords } from "./stock-info";
import { approved, bySku, changedBack, counts, ONHANDS_COLUMNS, toPack, waiting, type OnHandsChange } from "./onhands";
import { onHands, type TrendFlag } from "./trends";
import { aisleName } from "./desk";
import { stripSkus, type StackSku, type Strip } from "./fixtures";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "./all-rows";
import { AISLE_NOTE, CHECKS } from "./checks";
import { addDays, dayName, today, workWeek } from "./dates";
import { levelName, zoneName } from "./issues";
import { flagSkus, formatSku, skuText, type FlagSku } from "./sku";
import { issueName } from "./tags";
import { compareSpots, sortAisles, spotCode, type SpotKind } from "./spots";
import { dayStart, thisMonday } from "./done-weeks";
import { isSafety, type MapFlag } from "./spot-tone";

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
  /** "Open since Dec 14" when it was first marked before this work week. */
  carried?: string;
  /** Where the edit button goes, when not its bay. */
  href?: string;
  /** Where the flag itself is kept, such as "shelf:s1:2" or "walk:signage". */
  flagPlace?: string;
  /** The spot on the bay, for a bay view mark that can be opened and changed. */
  edit?: string;
  /** What was said about something out of stock, to start its form from. */
  stock?: Pick<FlagRow, "sku" | "skus" | "stock_due" | "stock_no_due" | "stock_comment" | "onhands_changes">;
  /** The note without what its SKU cards already show. */
  brief?: string;
  /** Which bay or cap, for putting items in bay order. Missing for a walk note with no bay. */
  kind?: SpotKind;
  num?: number;
};

export type FlagRow = {
  id: string; place: string; issues: string[]; note: string; sku?: string; skus?: FlagSku[]; created_at?: string; open_since?: string | null;
  spots: { id: string; kind: SpotKind; num: number; active: boolean; aisles: { id: string; label: string } };
  stock_due?: string | null; stock_no_due?: boolean; stock_comment?: string;
  onhands_changes?: OnHandsChange[];
};

/** What was said about the whole item being out of stock. Nothing once each SKU has its own, shown with it. */
export const stockText = (f: Pick<FlagRow, "issues" | "skus" | "stock_due" | "stock_no_due" | "stock_comment">) =>
  f.issues.map(issueName).includes("Out of stock") && !f.skus?.some(hasOwnStock)
    ? stockWords({ due: f.stock_due ?? "", noDue: !!f.stock_no_due, comment: f.stock_comment ?? "" })
    : "";

/** A SKU with what was said about it being out. */
export const skuLine = (k: FlagSku) => [skuText(k), hasOwnStock(k) ? stockWords(ownStock(k)) : ""].filter(Boolean).join(" · ");
/** What a flag says, leaving out what its SKU cards show. */
export const said = (f: Pick<FlagRow, "issues" | "note" | "sku" | "skus" | "stock_due" | "stock_no_due" | "stock_comment" | "onhands_changes">) =>
  (bySku(f.issues.map(issueName), flagSkus(f), f.onhands_changes) ? [f.note] : [...flagSkus(f).map(skuLine), f.note, stockText(f)]).filter(Boolean);
type CheckRow = { check_key: string; status: string; note: string; note_open?: boolean; walk_check_spots: { spot_id: string }[] };
export type AisleWalks = { id: string; label: string; walks: { walked_on?: string; walk_checks: CheckRow[] }[] };

/** The tag for something first marked on `day` and still open, or nothing if that was this work week. */
export const carriedTag = (day: string, now = today()) => (day < workWeek(now).start ? `Open since ${dayName(day)}` : undefined);
/** The same, from the moment it was saved. */
export const carriedAt = (at: string) => carriedTag(today(new Date(at)));

const placeName = (place: string) => {
  const [kind, level, zone] = place.split(":");
  if (kind === "shelf") return `${levelName(level)}, ${zoneName(level, zone)}`;
  if (kind === "strip") return "Clip strip";
  if (kind === "stack") return "Wing stack";
  if (kind === "audit") return "Bear tag audit";
  return "From walk";
};

/** What a strip or stack holds: the text to show, and its SKUs to tell a flag's own SKU against. */
export type Product = { text: string; skus: string[]; own?: { sku: string; description: string }[]; /** What it is, where that is not a plain wing stack. */ kind?: string; /** Still on a bay or cap of ours, so its completed items can be reopened. */ live?: boolean };
type Holder = { active: boolean; spots: { active: boolean; other_department: string } };
const isLive = (h: Holder) => h.active && h.spots.active && !h.spots.other_department;
const productsText = (list: StackSku[]) => ({
  text: list.map((k) => [k.sku && `SKU ${formatSku(k.sku)}`, k.description, k.other_department && `dept ${k.other_department}`].filter(Boolean).join(" ")).join("; "),
  skus: list.map((k) => k.sku).filter(Boolean),
  // What is this department's own to correct.
  own: list.filter((k) => k.sku && !k.other_department).map((k) => ({ sku: k.sku, description: k.description })),
});

/**
 * The SKU, description and department already saved for a clip strip or wing stack, by place,
 * so a flag on it says what the product is without it being typed again.
 */
export async function loadProducts(supabase: SupabaseClient, rows: FlagRow[]) {
  const ids = (kind: string) => rows.flatMap((f) => (f.place.startsWith(`${kind}:`) ? [f.place.slice(kind.length + 1)] : []));
  const [strips, stacks] = await Promise.all([
    ids("strip").length ? supabase.from("clip_strips").select("id, sku, item, other_department, more_skus, active, spots(active, other_department)").in("id", ids("strip")) : { data: [], error: null },
    ids("stack").length ? supabase.from("wing_stacks").select("id, stand, active, spots(active, other_department), wing_stack_skus(sku, description, other_department)").in("id", ids("stack")) : { data: [], error: null },
  ]);
  const failed = strips.error ?? stacks.error;
  if (failed) throw new Error(failed.message);
  return productMap(strips.data ?? [], stacks.data ?? []);
}

/** `loadProducts` for rows already read. A clip strip or wing stack read without its bay is not marked `live`. */
export function productMap(strips: unknown[], stacks: unknown[]) {
  const products = new Map<string, Product>();
  for (const c of strips as (Holder & Pick<Strip, "id" | "sku" | "item" | "other_department" | "more_skus">)[])
    products.set(`strip:${c.id}`, { ...productsText(stripSkus(c)), live: !!c.spots && isLive(c) });
  for (const w of stacks as (Holder & { id: string; stand: string; wing_stack_skus: StackSku[] })[])
    products.set(`stack:${w.id}`, { ...productsText(w.wing_stack_skus), ...(w.stand === "stack_out" && { kind: "Stack-out" }), live: !!w.spots && isLive(w) });
  return products;
}

/** A department's open out of stock items, counted by SKU for correcting on-hands. */
export async function loadOnHands(supabase: SupabaseClient, department: string) {
  const rows = await allRows((from, to) => supabase.from("flags")
    .select(`spot_id, place, issues, sku, skus, created_at, open_since, fixed_at, stock_due, stock_no_due, stock_comment, ${ONHANDS_COLUMNS}, spots!inner(kind, num, active, aisles!inner(label, department_id))`)
    .eq("spots.aisles.department_id", department).eq("spots.active", true).neq("place", AUDIT_PLACE)
    .is("fixed_at", null).contains("issues", ["Out of stock"]).order("id").range(from, to));
  const out = rows as unknown as (TrendFlag & { place: string })[];
  const products = await loadProducts(supabase, out as unknown as FlagRow[]);
  return onHands(out.map((f) => ({ ...f, holds: products.get(f.place)?.own, stock: stockText(f as unknown as FlagRow) })));
}

/** Open items as the maps mark them. A note for a whole aisle has no bay to mark. */
export const mapFlags = (items: OpenItem[]): MapFlag[] =>
  items.flatMap((i) => (i.spotId && i.flagId ? [{ spot_id: i.spotId, place: i.edit ?? "", safety: i.safety }] : []));

/** Flags as items, each with its product text ahead of its note. */
export async function flagItems(supabase: SupabaseClient, rows: FlagRow[]) {
  const products = await loadProducts(supabase, rows);
  return rows.map((f) => {
    const carried = f.created_at && carriedAt(f.open_since ?? f.created_at);
    return { ...fromFlag(f, products.get(f.place)), ...(carried && { carried }) };
  });
}

/** `product` is what the strip or stack holds; a SKU typed on the flag itself is shown too, if it adds anything. */
export function fromFlag(f: FlagRow, product: Product = { text: "", skus: [] }): OpenItem {
  const { aisles } = f.spots;
  const tags = [...new Set(f.issues.map(issueName))];
  // From a walk only a clip strip or wing stack says what it is about, unless its tag already does.
  const thing = f.place === "walk:clip_strips" ? "Clip strip" : f.place === "walk:wing_stacks" ? "Wing stack" : "";
  const place = f.place.startsWith("walk:") ? (tags.includes(thing) ? "" : thing.toLowerCase()) : (product.kind ?? placeName(f.place)).toLowerCase();
  const back = changedBack(f.onhands_changes).map((c) => `SKU ${formatSku(c.sku)} on-hands changed back to ${c.back_to}${c.back_note ? `: “${c.back_note}”` : ""}`);
  const cards = bySku(tags, flagSkus(f), f.onhands_changes);
  const found = tags.includes("Needs pack down") ? toPack(f.onhands_changes, flagSkus(f)) : [];
  // What a found SKU's own card says is not repeated above it.
  const others = back.filter((_, i) => !found.includes(changedBack(f.onhands_changes)[i]));
  const brief = cards ? [product.text, f.note, ...others] : [product.text, ...flagSkus(f).map(skuLine), f.note, stockText(f), ...others];
  return {
    tags, place,
    ...((cards || found.length > 0) && { brief: brief.filter(Boolean).join(" · ") }),
    key: f.id, flagId: f.id, flagPlace: f.place, aisleId: aisles.id, aisle: aisles.label, spotId: f.spots.id,
    kind: f.spots.kind, num: f.spots.num,
    where: spotCode(aisles.label, f.spots.kind, f.spots.num),
    what: place ? `${tags.join(", ")} (${place})` : tags.join(", "),
    note: [product.text, ...flagSkus(f).filter((k) => !product.skus.includes(k.sku) || hasOwnStock(k)).map(skuLine), f.note, stockText(f),
      ...back,
      ...waiting(f.onhands_changes).map((c) => `SKU ${formatSku(c.sku)} on-hands ${counts(c)}, not checked yet`)].filter(Boolean).join(" · "),
    ...(/^(shelf|strip|stack):/.test(f.place) && { edit: f.place }),
    ...(f.place === AUDIT_PLACE && { href: `/audit?aisle=${aisles.id}&spot=${f.spots.id}` }),
    ...((tags.includes("Out of stock") || found.length > 0) && { stock: { sku: f.sku, skus: f.skus, stock_due: f.stock_due, stock_no_due: f.stock_no_due, stock_comment: f.stock_comment, onhands_changes: f.onhands_changes } }),
    safety: isSafety(f),
  };
}

/**
 * An aisle note written once the one before was marked fixed is a new item, not the old one still open. Only
 * the note from walking by bay says so: the old questions stayed one item for as long as they needed work.
 */
const startsAnew = (key: string, check: CheckRow) => key === AISLE_NOTE && !check.note_open;

/**
 * "Needs work" answers with no bay picked stay open until a later walk answers that
 * check again. `walks` must be newest first.
 */
export function aisleNotes(aisle: AisleWalks): OpenItem[] {
  return CHECKS.flatMap((c) => {
    const answers = aisle.walks.flatMap((w) => {
      const check = w.walk_checks.find((x) => x.check_key === c.key && x.status !== "not_checked" && !(x.note_open && x.walk_check_spots.length));
      return check ? [{ ...check, on: w.walked_on }] : [];
    });
    const latest = answers[0];
    if (latest?.status !== "needs_work" || latest.walk_check_spots.length) return [];
    // Open since the first of the walks in a row that said so.
    const fixed = answers.findIndex((x) => x.status !== "needs_work");
    const row = answers.slice(0, fixed < 0 ? answers.length : fixed);
    const first = (row.find((x) => startsAnew(c.key, x)) ?? row[row.length - 1]).on;
    const carried = first && carriedTag(first);
    // A note left while an earlier one was still open adds to it.
    const notes = [latest.note];
    for (let i = 0; answers[i].note_open && answers[i + 1]?.status === "needs_work" && !answers[i + 1].walk_check_spots.length; i++) notes.unshift(answers[i + 1].note);
    return [{
      ...(carried && { carried }),
      key: `${aisle.id}:${c.key}`, flagId: null, aisleId: aisle.id, aisle: aisle.label, spotId: null,
      where: aisleName(aisle.label), what: c.label, tags: [c.label], place: "", note: notes.filter(Boolean).join(". "), safety: c.key === "safety",
    }];
  });
}

/**
 * The days every whole-aisle note was opened and fixed, by the same rules as `aisleNotes`, so ones already done
 * can be counted. A note whose bays were picked on a later walk is left out: those bays are items of their own.
 */
export function noteDays(aisle: AisleWalks): { opened: string; fixed: string | null }[] {
  return CHECKS.flatMap((c) => {
    const spans: { opened: string; fixed: string | null }[] = [];
    let since = "";
    let open: { opened: string; fixed: string | null } | null = null;
    for (const w of [...aisle.walks].reverse()) {
      const check = w.walk_checks.find((x) => x.check_key === c.key && x.status !== "not_checked" && !(x.note_open && x.walk_check_spots.length));
      if (!check || !w.walked_on) continue;
      if (check.status !== "needs_work") {
        if (open) spans.push({ ...open, fixed: w.walked_on });
        open = null;
        since = "";
      } else {
        if (open && startsAnew(c.key, check)) {
          spans.push({ ...open, fixed: w.walked_on });
          since = "";
        }
        since ||= w.walked_on;
        open = check.walk_check_spots.length ? null : { opened: since, fixed: null };
      }
    }
    return open ? [...spans, open] : spans;
  });
}

/** `noteDays` for each aisle of a department. */
export async function loadNoteDays(supabase: SupabaseClient, department: string) {
  // The report goes back eight weeks. An aisle worked on every day still has two months before that to open a note in.
  const { data, error } = await aisleWalks(supabase, "department_id", department, 120);
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as unknown as AisleWalks[]).map((a) => [a.id, noteDays(a)]));
}

/**
 * Lowest bay first, then end caps, then side caps; a note for the whole aisle goes last.
 * Items for the same bay keep the order they came in.
 */
const bayCompare = (a: { kind?: SpotKind; num?: number }, b: { kind?: SpotKind; num?: number }) =>
  a.kind && b.kind ? compareSpots({ kind: a.kind, num: a.num ?? 0 }, { kind: b.kind, num: b.num ?? 0 }) : Number(!a.kind) - Number(!b.kind);

export function inBayOrder<T extends { kind?: SpotKind; num?: number }>(items: T[]): T[] {
  return [...items].sort(bayCompare);
}

/** Aisle 9 before 10, and within an aisle lowest bay first, the same way as `inBayOrder`. */
export function inAisleBayOrder<T extends { aisle: string; kind?: SpotKind; num?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.aisle.localeCompare(b.aisle, "en-US", { numeric: true }) || bayCompare(a, b));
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
    .select(`id, place, issues, note, sku, skus, created_at, open_since, stock_due, stock_no_due, stock_comment, ${ONHANDS_COLUMNS}, spots!inner(id, kind, num, active, aisles!inner(id, label, department_id))`)
    .is("fixed_at", null).eq("spots.active", true).eq(`spots.aisles.${column}`, value).order("created_at");
};

/** Tag problems from the audit that still need fixing. */
export async function loadAuditItems(supabase: SupabaseClient, department: string) {
  const { data, error } = await flagQuery(supabase, { department }).eq("place", AUDIT_PLACE);
  if (error) throw new Error(error.message);
  return sortItems(await flagItems(supabase, (data ?? []) as unknown as FlagRow[]));
}

export type EarlierOpen = { checkKey: string; spotId: string; kind: SpotKind; num: number; walkedOn: string | null };
type EarlierFlag = { place: string; spots: { id: string; kind: SpotKind; num: number } };
type EarlierWalk = { walked_on: string; walk_checks: CheckRow[] };

/**
 * Walk form flags still open, each with the newest walk that marked that bay for that question.
 * `walks` must be newest first. A flag no walk marks, such as an old one, has no date.
 */
export function earlierOpen(flags: EarlierFlag[], walks: EarlierWalk[]): EarlierOpen[] {
  return flags.map((f) => {
    const checkKey = f.place.slice("walk:".length);
    const walk = walks.find((w) => w.walk_checks.some((c) => c.check_key === checkKey && c.status === "needs_work"
      && c.walk_check_spots.some((s) => s.spot_id === f.spots.id)));
    return { checkKey, spotId: f.spots.id, kind: f.spots.kind, num: f.spots.num, walkedOn: walk?.walked_on ?? null };
  });
}

/** What is still open from walk form answers in an aisle, to show under each question of a walk. */
export async function loadEarlierOpen(supabase: SupabaseClient, aisle: string) {
  const [flags, walks] = await Promise.all([
    supabase.from("flags").select("place, spots!inner(id, kind, num, active, aisles!inner(id))")
      .is("fixed_at", null).like("place", "walk:%").eq("spots.active", true).eq("spots.aisles.id", aisle),
    supabase.from("walks").select("walked_on, walk_checks(check_key, status, note, walk_check_spots(spot_id))")
      .eq("aisle_id", aisle).order("walked_on", { ascending: false }).order("created_at", { ascending: false }).limit(60),
  ]);
  const failed = flags.error ?? walks.error;
  if (failed) throw new Error(failed.message);
  return earlierOpen((flags.data ?? []) as unknown as EarlierFlag[], (walks.data ?? []) as unknown as EarlierWalk[]);
}

/** What was marked in bay view in an aisle on one day (store time), done or not. */
export async function loadBayViewItems(supabase: SupabaseClient, aisle: string, day: string) {
  // Only bay view places, a day either side; read in pages so a long list is not cut off.
  const rows = await allRows((from, to) => supabase.from("flags")
    .select("id, place, issues, note, sku, skus, created_at, open_since, stock_due, stock_no_due, stock_comment, fixed_at, spots!inner(id, kind, num, active, aisles!inner(id, label, department_id))")
    .eq("spots.aisles.id", aisle).or("place.like.shelf:*,place.like.strip:*,place.like.stack:*")
    .gte("created_at", `${addDays(day, -1)}T00:00:00Z`).lt("created_at", `${addDays(day, 2)}T00:00:00Z`)
    .order("created_at").order("id").range(from, to));
  const ofDay = (rows as unknown as (FlagRow & { created_at: string; fixed_at: string | null })[])
    .filter((f) => today(new Date(f.created_at)) === day);
  return (await flagItems(supabase, ofDay)).map((item, i) => ({ ...item, done: !!ofDay[i].fixed_at, ...(ofDay[i].fixed_at && { carried: undefined }) }));
}

/** Items a walk found fixed, still marked as closed by it. */
export async function loadFixedOnWalk(supabase: SupabaseClient, aisle: string, at: string) {
  const { data, error } = await supabase.from("flags")
    .select("id, place, issues, note, sku, skus, created_at, open_since, stock_due, stock_no_due, stock_comment, spots!inner(id, kind, num, active, aisles!inner(id, label, department_id))")
    .eq("spots.aisles.id", aisle).eq("spots.active", true).neq("place", AUDIT_PLACE).eq("fixed_by", "walk").eq("fixed_at", at);
  if (error) throw new Error(error.message);
  return flagItems(supabase, (data ?? []) as unknown as FlagRow[]);
}

export const DONE_LIMIT = 50;
export type DoneItem = OpenItem & { at: string; by: string | null;
  /** The associate who marked it done in their own view, or whose count closed it. */ byName?: string;
  /** Closed by the supervisor approving that count. */ approved?: boolean;
  /** A bay or cap since taken off the aisle, which has no bay view. */ retired: boolean;
  canUndo: boolean };
/** This week's completed items, and where to find the weeks before. */
export type DoneItems = { total: number; items: DoneItem[]; lastWeek: number; earlier: number; history: string };
export type DoneScope = { department: string } | { aisle: string } | { spot: string };

const DONE_COLUMNS = `id, place, issues, note, sku, skus, stock_due, stock_no_due, stock_comment, fixed_at, fixed_by, associates(name), ${ONHANDS_COLUMNS}, spots!inner(id, kind, num, active, other_department, aisles!inner(id, label, department_id))`;
type DoneRow = FlagRow & { fixed_at: string; fixed_by: string | null; associates?: { name: string } | null; spots: { other_department: string } };

const scopeOf = (where: DoneScope): [string, string] => "spot" in where ? ["spots.id", where.spot]
  : "aisle" in where ? ["spots.aisles.id", where.aisle]
  : ["spots.aisles.department_id", where.department];

async function doneItems(supabase: SupabaseClient, rows: DoneRow[]): Promise<DoneItem[]> {
  const products = await loadProducts(supabase, rows);
  return rows.map((f) => ({
    ...fromFlag(f, products.get(f.place)), at: f.fixed_at, by: f.fixed_by, ...(f.associates && { byName: f.associates.name }), approved: !!f.associates && approved(f.onhands_changes).length > 0, retired: !f.spots.active,
    // A strip or stack may have moved since: what counts is where it is now, not where it was done.
    canUndo: /^(strip|stack):/.test(f.place) ? !!products.get(f.place)?.live : f.spots.active && !f.spots.other_department,
  }));
}

/**
 * What was completed this work week in a department, an aisle or one bay, lowest bay first,
 * with counts of what came before. Aisle walk items, unless `audit` asks for the bear tag audit's own.
 */
export async function loadDoneItems(supabase: SupabaseClient, where: DoneScope, audit = false): Promise<DoneItems> {
  const [column, value] = scopeOf(where);
  const monday = thisMonday();
  const [now, last] = [dayStart(monday), dayStart(addDays(monday, -7))];
  const count = () => {
    const query = supabase.from("flags").select("id, spots!inner(id, aisles!inner(id))", { count: "exact", head: true })
      .not("fixed_at", "is", null).eq(column, value).lt("fixed_at", now);
    return audit ? query.eq("place", AUDIT_PLACE) : query.neq("place", AUDIT_PLACE);
  };
  const query = supabase.from("flags").select(DONE_COLUMNS, { count: "exact" })
    .gte("fixed_at", now).eq(column, value).order("fixed_at", { ascending: false }).limit(DONE_LIMIT);
  const [current, lastWeek, earlier] = await Promise.all([
    audit ? query.eq("place", AUDIT_PLACE) : query.neq("place", AUDIT_PLACE), count().gte("fixed_at", last), count(),
  ]);
  const failed = current.error ?? lastWeek.error ?? earlier.error;
  if (failed) throw new Error(failed.message);
  const rows = (current.data ?? []) as unknown as DoneRow[];
  const scope = "spot" in where ? `?spot=${where.spot}` : "aisle" in where ? `?aisle=${where.aisle}` : audit ? "?audit=1" : "";
  return {
    total: current.count ?? rows.length, items: inAisleBayOrder(await doneItems(supabase, rows)),
    lastWeek: lastWeek.count ?? 0, earlier: earlier.count ?? 0, history: `/done${scope}`,
  };
}

/** When everything in a scope was completed, for counting by week. */
export async function loadDoneTimes(supabase: SupabaseClient, where: DoneScope, audit = false): Promise<string[]> {
  const [column, value] = scopeOf(where);
  const rows = await allRows((from, to) => {
    const query = supabase.from("flags").select("fixed_at, spots!inner(id, aisles!inner(id))")
      .not("fixed_at", "is", null).eq(column, value);
    return (audit ? query.eq("place", AUDIT_PLACE) : query.neq("place", AUDIT_PLACE)).order("id").range(from, to);
  });
  return rows.map((r) => r.fixed_at as string);
}

/** Everything completed in one work week, in aisle then bay order. */
export async function loadDoneWeek(supabase: SupabaseClient, where: DoneScope, week: string, audit = false): Promise<DoneItem[]> {
  const [column, value] = scopeOf(where);
  const rows = await allRows((from, to) => {
    const query = supabase.from("flags").select(DONE_COLUMNS)
      .gte("fixed_at", dayStart(week)).lt("fixed_at", dayStart(addDays(week, 7))).eq(column, value);
    return (audit ? query.eq("place", AUDIT_PLACE) : query.neq("place", AUDIT_PLACE))
      .order("fixed_at", { ascending: false }).order("id").range(from, to);
  });
  return inAisleBayOrder(await doneItems(supabase, rows as unknown as DoneRow[]));
}

const aisleWalks = (supabase: SupabaseClient, column: string, value: string, most = 60) => supabase.from("aisles")
  .select("id, label, walks(walked_on, walk_checks(check_key, status, note, note_open, walk_check_spots(spot_id)))")
  .eq(column, value).eq("active", true)
  .order("created_at", { referencedTable: "walks", ascending: false })
  // Over a year of weekly walks, so "Open since" reaches back to when a note first appeared.
  .limit(most, { referencedTable: "walks" });

/** How many items `loadOpenItems` would list for a department, without reading what they say. */
export async function countOpenItems(supabase: SupabaseClient, department: string) {
  const [flags, aisles] = await Promise.all([
    supabase.from("flags").select("id, spots!inner(id, active, aisles!inner(id, department_id))", { count: "exact", head: true })
      .is("fixed_at", null).eq("spots.active", true).eq("spots.aisles.department_id", department).neq("place", AUDIT_PLACE),
    aisleWalks(supabase, "department_id", department),
  ]);
  const failed = flags.error ?? aisles.error;
  if (failed) throw new Error(failed.message);
  return (flags.count ?? 0) + ((aisles.data ?? []) as unknown as AisleWalks[]).flatMap(aisleNotes).length;
}

/** Everything from aisle walks still open in a department, or in one aisle. */
export async function loadOpenItems(supabase: SupabaseClient, where: { department: string } | { aisle: string }) {
  const column = "aisle" in where ? "id" : "department_id";
  const value = "aisle" in where ? where.aisle : where.department;
  const [flags, aisles] = await Promise.all([
    flagQuery(supabase, where).neq("place", AUDIT_PLACE),
    aisleWalks(supabase, column, value),
  ]);
  const failed = flags.error ?? aisles.error;
  if (failed) throw new Error(failed.message);
  return sortItems([
    ...(await flagItems(supabase, (flags.data ?? []) as unknown as FlagRow[])),
    ...((aisles.data ?? []) as unknown as AisleWalks[]).flatMap(aisleNotes),
  ]);
}
