import type { SupabaseClient } from "@supabase/supabase-js";
import { fiscalMonthOf } from "./fiscal";
import { allRows } from "./all-rows";
import { addDays, today } from "./dates";
import { AUDIT_PLACE, loadNoteDays, loadOpenItems } from "./open-items";
import { buildPage, weekCounts, type NumberRow, type ReportAisle, type SalesData } from "./report";
import { sortAisles, spotCode, type SpotKind } from "./spots";

type AisleRow = { id: string; label: string; assignments: { role: string; end_date: string | null; associate_id: string; associates: { name: string } }[] };
type SpotRef = { kind: SpotKind; num: number };
type ReviewRow = Omit<SalesData, "bays" | "skus"> & {
  aisle_id: string;
  sales_bays: (Omit<SalesData["bays"][number], "code"> & { spots: SpotRef })[];
  sales_skus: (Omit<SalesData["skus"][number], "code" | "description"> & { spots: SpotRef })[];
};
type WalkRow = { aisle_id: string; walk_checks: { check_key: string; walk_check_spots: { spot_id: string }[] }[] };

/** Active associates of a department, for the picker. */
export async function reportPeople(supabase: SupabaseClient, department: string) {
  const { data, error } = await supabase.from("department_associates")
    .select("associates!inner(id, name, active)").eq("department_id", department);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as { associates: { id: string; name: string; active: boolean } }[])
    .map((r) => r.associates).filter((a) => a.active).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * One page per chosen associate. `week` is the Monday of the walk week: the fix list and progress are for that week,
 * while "Your numbers" (assists, pack downs) are the associate's stats entered for the week before it.
 */
export async function loadReport(supabase: SupabaseClient, department: { id: string; number: string; sales_on: boolean }, week: string, who: string) {
  const people = (await reportPeople(supabase, department.id)).filter((p) => who === "all" || p.id === who);
  const [aisleRes, numberRes, items, notes] = await Promise.all([
    supabase.from("aisles").select("id, label, assignments(role, end_date, associate_id, associates(name))")
      .eq("department_id", department.id).eq("active", true),
    supabase.from("associate_weeks").select("associate_id, assists, packdowns")
      .eq("department_id", department.id).eq("week_start", addDays(week, -7)),
    loadOpenItems(supabase, { department: department.id }),
    loadNoteDays(supabase, department.id),
  ]);
  if (aisleRes.error ?? numberRes.error) throw new Error((aisleRes.error ?? numberRes.error)!.message);
  const aisles = sortAisles((aisleRes.data ?? []) as unknown as AisleRow[]);
  const ids = aisles.map((a) => a.id);
  const open = (a: AisleRow, role: string) => a.assignments.filter((x) => x.role === role && !x.end_date);

  const names = people.map((p) => p.id);
  const needed = aisles.filter((a) => a.assignments.some((x) => !x.end_date && names.includes(x.associate_id))).map((a) => a.id);
  // A day of slack either side, then compared by the date at the store.
  const from = `${addDays(week, -1)}T00:00:00Z`;
  const [flagRows, walkRes, reviewRes, skuRes] = await Promise.all([
    allRows((a, b) =>
      supabase.from("flags").select("created_at, open_since, fixed_at, spots!inner(aisle_id, active)")
        .in("spots.aisle_id", ids).neq("place", AUDIT_PLACE).or(`fixed_at.is.null,fixed_at.gte.${from}`).order("id").range(a, b)),
    supabase.from("walks").select("aisle_id, walk_checks(check_key, walk_check_spots(spot_id))")
      .in("aisle_id", ids).gte("walked_on", addDays(today(), -27)),
    supabase.from("sales_reviews")
      .select("aisle_id, kind, period_start, data_as_of, sales_bays(rank, position, sales, comp, units, unit_comp, spots(kind, num)), sales_skus(rank, position, sku, sales, comp, units, unit_comp, spots(kind, num))")
      .in("aisle_id", needed).order("period_start", { ascending: false }),
    supabase.from("skus").select("sku, description"),
  ]);
  const failed = walkRes.error ?? reviewRes.error ?? skuRes.error;
  if (failed) throw new Error(failed.message);

  const flags = flagRows as unknown as { created_at: string; open_since: string | null; fixed_at: string | null; spots: { aisle_id: string; active: boolean } }[];
  const day = (at: string) => today(new Date(at));
  const countsOf = (aisle: string) => weekCounts([
    // Nothing on a bay that is no longer in use is on the list, unless it was done there.
    ...flags.filter((f) => f.spots.aisle_id === aisle && (f.spots.active || f.fixed_at))
      .map((f) => ({ opened: day(f.open_since ?? f.created_at), fixed: f.fixed_at && day(f.fixed_at) })),
    ...(notes.get(aisle) ?? []),
  ], week);

  // A repeat is a bay marked for the same check on two or more walks in the last 4 weeks.
  const marks = new Map<string, number>();
  for (const w of (walkRes.data ?? []) as unknown as WalkRow[])
    for (const c of w.walk_checks)
      for (const s of c.walk_check_spots) marks.set(`${s.spot_id}:${c.check_key}`, (marks.get(`${s.spot_id}:${c.check_key}`) ?? 0) + 1);
  const repeats = new Set<string>();
  const { data: openFlags, error } = await supabase.from("flags").select("id, spot_id, place").is("fixed_at", null);
  if (error) throw new Error(error.message);
  for (const f of openFlags ?? [])
    if (f.place.startsWith("walk:") && (marks.get(`${f.spot_id}:${f.place.slice(5)}`) ?? 0) > 1) repeats.add(f.id);

  const descriptions = new Map((skuRes.data ?? []).map((s) => [s.sku as string, s.description as string]));
  // The newest period, not whatever was typed in last: a past month can be filled in at any time.
  const ends = (r: ReviewRow) => (r.kind === "monthly" ? fiscalMonthOf(r.period_start).end : addDays(r.period_start, 6));
  const reviews = ((reviewRes.data ?? []) as unknown as ReviewRow[])
    .sort((a, b) => ends(b).localeCompare(ends(a)) || b.data_as_of.localeCompare(a.data_as_of));

  const data: ReportAisle[] = aisles.map((a) => {
    const review = department.sales_on ? reviews.find((r) => r.aisle_id === a.id) : undefined;
    const code = (s: SpotRef) => spotCode(a.label, s.kind, s.num);
    return {
      id: a.id, label: a.label,
      main: open(a, "main").map((x) => x.associates.name).join(", "),
      support: open(a, "support").map((x) => x.associates.name),
      items: items.filter((i) => i.aisleId === a.id).map((i) => ({ ...i, repeat: !!i.flagId && repeats.has(i.flagId) })),
      week: countsOf(a.id),
      sales: review ? {
        kind: review.kind, period_start: review.period_start, data_as_of: review.data_as_of,
        bays: review.sales_bays.map((b) => ({ ...b, code: code(b.spots) })),
        skus: review.sales_skus.map((k) => ({ ...k, code: code(k.spots), description: descriptions.get(k.sku) ?? "" })),
      } : null,
    };
  });

  const assigned = (person: string, role: string) => aisles.filter((a) => open(a, role).some((x) => x.associate_id === person)).map((a) => a.id);
  return people.map((person) => buildPage({
    person, department: department.number, week, aisles: data,
    mains: assigned(person.id, "main"), supports: assigned(person.id, "support"),
    numbers: (numberRes.data ?? []) as NumberRow[],
  }));
}
