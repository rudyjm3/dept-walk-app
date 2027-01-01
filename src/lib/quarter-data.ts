import type { SupabaseClient } from "@supabase/supabase-js";
import { isDesk } from "./desk";
import { STACK_COLUMNS, STRIP_COLUMNS, stripSkus, stripType, type Stack, type StackSku, type Strip, type WingType } from "./fixtures";
import { compareSpots, sortAisles, spotCode, type SpotKind } from "./spots";

export type Mark = "EC" | "WS" | "SO" | "CS";
export type QuarterItem = {
  kind: "strip" | "stack" | "cap"; id: string; aisle: string; aisleId: string; code: string; mark: Mark;
  skus: string[]; location: "home" | "secondary" | "none" | null; number: number | null; reviewed: boolean;
};
export type CapSpot = { id: string; code: string };

/** The database has not been given the quarterly columns and table yet. */
const NOT_READY = ["42703", "42P01", "PGRST204", "PGRST205"];

type Spot = { id: string; kind: SpotKind; num: number; active: boolean; other_department: string; quarterly: boolean; cap_skus: StackSku[] };

/**
 * Everything in a department that is mapped by the quarter, in aisle then bay order, and the end caps that
 * are not marked yet. Null while the database update is still to be applied.
 */
export async function loadQuarter(supabase: SupabaseClient, departmentId: string, start: string) {
  const [aisleRes, reviewRes, typeRes] = await Promise.all([
    supabase.from("aisles").select("id, label, layout, spots(id, kind, num, active, other_department, quarterly, cap_skus)")
      .eq("department_id", departmentId).eq("active", true),
    supabase.from("quarter_reviews").select("item_kind, item_id").eq("quarter_start", start),
    supabase.from("wing_stack_types").select("id, name, color"),
  ]);
  if ([aisleRes.error, reviewRes.error].some((e) => e && NOT_READY.includes(e.code))) return null;
  const failed = aisleRes.error ?? reviewRes.error ?? typeRes.error;
  if (failed) throw new Error(failed.message);

  const aisles = sortAisles((aisleRes.data ?? []) as unknown as { id: string; label: string; layout: string; spots: Spot[] }[]);
  const spots = aisles.flatMap((a) => a.spots.filter((s) => s.active && !s.other_department).sort(compareSpots)
    .map((s) => ({ ...s, aisleId: a.id, aisle: a.label, code: spotCode(a.label, s.kind, s.num), desk: isDesk(a) })));
  const ids = spots.map((s) => s.id);
  const [strips, stacks, caps] = await Promise.all([
    supabase.from("clip_strips").select(STRIP_COLUMNS).in("spot_id", ids).eq("active", true).order("id"),
    supabase.from("wing_stacks").select(STACK_COLUMNS).in("spot_id", ids).eq("active", true).order("id"),
    // Asked for on its own, so the list still opens before the database has the column.
    supabase.from("spots").select("id, cap_number").in("id", ids).not("cap_number", "is", null),
  ]);
  if (strips.error || stacks.error) throw new Error((strips.error ?? stacks.error)!.message);

  if (caps.error && !NOT_READY.includes(caps.error.code)) throw new Error(caps.error.message);
  const capNumbers = new Map((caps.data ?? []).map((c) => [c.id as string, c.cap_number as number]));

  const types = (typeRes.data ?? []) as WingType[];
  const quarterly = (name?: string) => /^cmap/i.test(name ?? "");
  const done = new Set((reviewRes.data ?? []).map((r) => `${r.item_kind}:${r.item_id}`));
  const digits = (skus: StackSku[]) => skus.map((k) => k.sku).filter(Boolean);
  const items: QuarterItem[] = spots.flatMap((s) => {
    const at = { aisle: s.aisle, aisleId: s.aisleId, code: s.code };
    const item = (kind: QuarterItem["kind"], id: string, rest: Pick<QuarterItem, "mark" | "skus" | "location" | "number">) =>
      ({ ...at, ...rest, kind, id, reviewed: done.has(`${kind}:${id}`) });
    return [
      ...(s.kind === "end_cap" && s.quarterly ? [item("cap", s.id, { mark: "EC", skus: digits(s.cap_skus), location: null, number: capNumbers.get(s.id) ?? null })] : []),
      ...((stacks.data ?? []) as Stack[]).filter((x) => x.spot_id === s.id && quarterly(types.find((t) => t.id === x.type_id)?.name))
        .map((x) => item("stack", x.id, { mark: x.stand === "stack_out" ? "SO" : "WS", skus: digits(x.wing_stack_skus), location: x.location, number: x.map_code })),
      ...((strips.data ?? []) as Strip[]).filter((x) => x.spot_id === s.id && (x.mapped || quarterly(stripType(x, types)?.name)))
        .map((x) => item("strip", x.id, { mark: "CS", skus: digits(stripSkus(x)), location: x.location, number: x.cs_number })),
    ];
  });
  const unmarked: CapSpot[] = spots.filter((s) => s.kind === "end_cap" && !s.quarterly && !s.desk).map((s) => ({ id: s.id, code: s.code }));
  return { items, unmarked };
}
