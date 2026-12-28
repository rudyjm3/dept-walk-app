import type { SupabaseClient } from "@supabase/supabase-js";
import { issueName } from "./tags";

type Found = { id: string; place: string; issues: string[]; note: string; created_at: string; open_since: string | null };

/** What is left of a walk's item once bay view has marked `issues` at the exact place. */
export function leftOver(item: Pick<Found, "place" | "issues">, place: string, issues: string[]): string[] {
  const kind = place.split(":")[0];
  const same = kind === "strip" ? "walk:clip_strips" : kind === "stack" ? "walk:wing_stacks" : null;
  if (same) {
    if (item.place !== same) return item.issues;
    // "Clip strip" on its own says no more than that something is wrong with it.
    return item.issues.filter((i) => !issues.includes(i) && !["Clip strip", "Wing stack"].includes(issueName(i)));
  }
  if (item.place === "walk:clip_strips" || item.place === "walk:wing_stacks") return item.issues;
  return item.issues.filter((i) => !issues.includes(issueName(i)));
}

/**
 * A mark in bay view adds the exact spot to what the walk found there, instead of a second item for it.
 * The new mark keeps its own date but takes over how long it has been open, and the walk's note when it has none of its own.
 */
export async function absorbWalkItems(supabase: SupabaseClient, flag: string, spot: string, place: string, issues: string[]) {
  const { data } = await supabase.from("flags").select("id, place, issues, note, created_at, open_since")
    .eq("spot_id", spot).like("place", "walk:%").is("fixed_at", null);
  const taken = ((data ?? []) as Found[]).map((f) => ({ f, left: leftOver(f, place, issues) })).filter(({ f, left }) => left.length < f.issues.length);
  if (!taken.length) return;
  const { data: mine } = await supabase.from("flags").select("note, created_at, open_since").eq("id", flag).maybeSingle();
  if (!mine) return;
  const since = (f: { created_at: string; open_since: string | null }) => f.open_since ?? f.created_at;
  const oldest = [since(mine as Found), ...taken.map(({ f }) => since(f))].sort()[0];
  const { error } = await supabase.from("flags")
    .update({ open_since: oldest, note: mine.note || taken.find(({ f }) => f.note)?.f.note || "" }).eq("id", flag);
  if (error) return;
  await Promise.all(taken.map(({ f, left }) => (left.length
    ? supabase.from("flags").update({ issues: left }).eq("id", f.id)
    : supabase.from("flags").delete().eq("id", f.id))));
}
