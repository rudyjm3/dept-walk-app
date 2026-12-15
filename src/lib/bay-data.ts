import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STACK_COLUMNS, STRIP_COLUMNS, type Stack, type Strip, type WingType } from "./fixtures";
import { shareWalkthroughs, type AisleShape } from "./layout";
import { loadWalkthroughs } from "./walkthroughs";
import type { Spot } from "./spots";

export type BaySpot = Spot & { aisles: AisleShape & { id: string; department_id: string; label: string; has_clip_strips: boolean } };

/** One bay or cap with what hangs on it. */
export async function loadBay(supabase: SupabaseClient, spotId: string) {
  const { data: spot } = await supabase.from("spots")
    .select("id, kind, num, overhead_shelves, selling_shelves, other_department, aisles(id, department_id, label, bay_count, layout, walkthrough_side, walkthrough_after, has_clip_strips)")
    .eq("id", spotId).eq("active", true).maybeSingle();
  if (!spot || spot.other_department) notFound();
  const aisle = (spot as unknown as BaySpot).aisles;
  const [strips, stacks, types, others] = await Promise.all([
    supabase.from("clip_strips").select(STRIP_COLUMNS).eq("spot_id", spotId).eq("active", true),
    supabase.from("wing_stacks").select(STACK_COLUMNS).eq("spot_id", spotId).eq("active", true).order("id"),
    supabase.from("wing_stack_types").select("id, name, color").order("name"),
    loadWalkthroughs(supabase, aisle.department_id),
  ]);
  const failed = strips.error ?? stacks.error ?? types.error;
  if (failed) throw new Error(failed.message);
  const wingTypes = (types.data ?? []) as WingType[];
  return {
    spot: { ...(spot as unknown as BaySpot), aisles: shareWalkthroughs(aisle, others) },
    strips: (strips.data ?? []) as Strip[],
    /** Normally one; more than one means two were put in the same bay. */
    stacks: (stacks.data ?? []) as Stack[],
    types: wingTypes,
    mappedColor: wingTypes.find((t) => t.name.startsWith("CMAP"))?.color ?? "#1d4ed8",
  };
}
