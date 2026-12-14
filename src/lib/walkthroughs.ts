import type { SupabaseClient } from "@supabase/supabase-js";
import type { AisleShape } from "./layout";

/** Every aisle's walk-through settings, to work out which ones run through a neighbour. */
export async function loadWalkthroughs(supabase: SupabaseClient) {
  const { data, error } = await supabase.from("aisles")
    .select("label, bay_count, layout, walkthrough_side, walkthrough_after").eq("active", true);
  if (error) throw new Error(error.message);
  return (data ?? []) as (AisleShape & { label: string })[];
}
