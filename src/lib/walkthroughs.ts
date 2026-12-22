import type { SupabaseClient } from "@supabase/supabase-js";
import type { AisleShape } from "./layout";

/**
 * A department's walk-through settings, to work out which ones run through a neighbour.
 * Aisle numbers are only unique within a department.
 */
export async function loadWalkthroughs(supabase: SupabaseClient, department: string) {
  const { data, error } = await supabase.from("aisles")
    .select("id, label, bay_count, layout, walkthrough_side, walkthrough_after").eq("department_id", department).eq("active", true);
  if (error) throw new Error(error.message);
  return (data ?? []) as (AisleShape & { id: string; label: string })[];
}
