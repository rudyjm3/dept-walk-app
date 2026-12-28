import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DESK_STACKS, isDesk } from "./desk";
import { STACK_COLUMNS, STRIP_COLUMNS, type Stack, type Strip, type WingType } from "./fixtures";
import { SHAPE_COLUMNS, shareWalkthroughs, type AisleShape } from "./layout";
import { loadWalkthroughs } from "./walkthroughs";
import { sortAisles, sortSpots, spotCode, type Spot } from "./spots";

export type BaySpot = Spot & { aisles: AisleShape & { id: string; department_id: string; label: string; has_clip_strips: boolean } };

/** One bay or cap with what hangs on it. */
export async function loadBay(supabase: SupabaseClient, spotId: string) {
  const [{ data: spot }, strips, stacks, types] = await Promise.all([
    supabase.from("spots")
      .select(`id, kind, num, overhead_shelves, selling_shelves, other_department, aisles(id, department_id, label, ${SHAPE_COLUMNS}, has_clip_strips)`)
      .eq("id", spotId).eq("active", true).maybeSingle(),
    supabase.from("clip_strips").select(STRIP_COLUMNS).eq("spot_id", spotId).eq("active", true).order("id"),
    supabase.from("wing_stacks").select(STACK_COLUMNS).eq("spot_id", spotId).eq("active", true).order("id"),
    supabase.from("wing_stack_types").select("id, name, color").order("name"),
  ]);
  if (!spot || spot.other_department) notFound();
  const aisle = (spot as unknown as BaySpot).aisles;
  const [others, aisleSpots] = await Promise.all([
    loadWalkthroughs(supabase, aisle.department_id),
    supabase.from("spots").select("id, kind, num, other_department").eq("aisle_id", aisle.id).eq("active", true),
  ]);
  const failed = strips.error ?? stacks.error ?? types.error ?? aisleSpots.error;
  if (failed) throw new Error(failed.message);
  const wingTypes = (types.data ?? []) as WingType[];
  return {
    spot: { ...(spot as unknown as BaySpot), aisles: shareWalkthroughs(aisle, others) },
    strips: (strips.data ?? []) as Strip[],
    /** Normally one; more than one means two were put in the same bay. */
    stacks: (stacks.data ?? []) as Stack[],
    types: wingTypes,
    /** Every bay and cap of its aisle, for the links to the ones either side. */
    aisleSpots: aisleSpots.data ?? [],
  };
}

export type Places = { department: string; aisles: { id: string; label: string; desk: boolean; spots: { id: string; code: string }[] }[] };

/** Every bay and end cap of the department that a clip strip or wing stack can go on, and wherever it is now. */
export async function loadPlaces(supabase: SupabaseClient, departmentId: string, now: string): Promise<Places> {
  const [{ data: department }, { data: aisles, error }] = await Promise.all([
    supabase.from("departments").select("number").eq("id", departmentId).maybeSingle(),
    supabase.from("aisles").select("id, label, layout, spots(id, kind, num, active, other_department)").eq("department_id", departmentId).eq("active", true),
  ]);
  if (error) throw new Error(error.message);
  return {
    department: String(department?.number ?? ""),
    aisles: sortAisles((aisles ?? []) as { id: string; label: string; layout: string; spots: (Spot & { active: boolean })[] }[]).map((a) => ({
      id: a.id, label: a.label, desk: isDesk(a),
      spots: sortSpots(a.spots.filter((s) => s.active && !s.other_department && ((s.kind !== "side_cap" && (!isDesk(a) || s.num === DESK_STACKS)) || s.id === now)))
        .map((s) => ({ id: s.id, code: spotCode(a.label, s.kind, s.num) })),
    })).filter((a) => a.spots.length),
  };
}
