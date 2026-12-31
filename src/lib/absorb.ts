import type { SupabaseClient } from "@supabase/supabase-js";
import { issueName } from "./tags";

type Found = { id: string; place: string; issues: string[]; note: string; created_at: string; open_since: string | null; onhands_changes?: { id: string }[] };

/** An item with an on-hands change on record stays as it is, or the record would go with it. */
const counted = (f: { onhands_changes?: { id: string }[] }) => !!f.onhands_changes?.length;

/** "Clip strip" on its own says no more than that something is wrong with it, which any exact problem covers. */
const isPlain = (issue: string) => ["Clip strip", "Wing stack"].includes(issueName(issue));

/** What is left of a walk's item once bay view has marked `issues` at the exact place. */
export function leftOver(item: Pick<Found, "place" | "issues">, place: string, issues: string[]): string[] {
  const kind = place.split(":")[0];
  const same = kind === "strip" ? "walk:clip_strips" : kind === "stack" ? "walk:wing_stacks" : null;
  if (same) {
    if (item.place !== same) return item.issues;
    return item.issues.filter((i) => !issues.includes(i) && !isPlain(i));
  }
  if (item.place === "walk:clip_strips" || item.place === "walk:wing_stacks") return item.issues;
  return item.issues.filter((i) => !issues.includes(issueName(i)));
}

export type Absorbed = { place: string; issues: string[]; note: string; created_at: string };

/** Splits what a mark took over into what it still covers with `issues`, and what goes back to the walk's own item. */
export function splitAbsorbed(absorbed: Absorbed[], issues: string[]) {
  const part = (keep: boolean) => absorbed.map((a) => ({ ...a, issues: a.issues.filter((i) => (isPlain(i) || issues.includes(issueName(i))) === keep) })).filter((a) => a.issues.length);
  return { kept: part(true), given: part(false) };
}

/**
 * A mark in bay view adds the exact spot to what the walk found there, instead of a second item for it.
 * The new mark keeps its own date but takes over how long it has been open, and the walk's note when it
 * has none of its own. Changed so it no longer covers something it took over, it gives that back.
 */
export async function absorbWalkItems(supabase: SupabaseClient, flag: string, spot: string, place: string, issues: string[]) {
  const [{ data }, { data: mine }] = await Promise.all([
    supabase.from("flags").select("id, place, issues, note, created_at, open_since, onhands_changes(id)").eq("spot_id", spot).like("place", "walk:%").is("fixed_at", null),
    supabase.from("flags").select("note, created_at, absorbed").eq("id", flag).maybeSingle(),
  ]);
  if (!mine) return;
  const items = ((data ?? []) as Found[]).filter((f) => !counted(f));
  const { kept, given } = splitAbsorbed((mine.absorbed ?? []) as Absorbed[], issues);
  const taken = items.map((f) => ({ f, left: leftOver(f, place, issues) })).filter(({ f, left }) => left.length < f.issues.length);
  if (!taken.length && !given.length) return;

  const took = taken.map(({ f, left }) => ({ place: f.place, issues: f.issues.filter((i) => !left.includes(i)), note: f.note, created_at: f.open_since ?? f.created_at }));
  // Remembered with the mark, so deleting its day gives them back to the walk too.
  const absorbed = [...kept, ...took];
  const { error } = await supabase.from("flags").update({
    absorbed, open_since: absorbed.length ? [mine.created_at as string, ...absorbed.map((a) => a.created_at)].sort()[0] : null,
    note: mine.note || taken.find(({ f }) => f.note)?.f.note || "",
  }).eq("id", flag);
  if (error) return;
  await Promise.all(taken.map(({ f, left }) => (left.length
    ? supabase.from("flags").update({ issues: left }).eq("id", f.id)
    : supabase.from("flags").delete().eq("id", f.id))));
  if (given.length) await giveBack(supabase, spot, given);
}

/** Takes back off the walk's items what a mark already has on record, when a deleted mark is restored. */
export async function coverWalkItems(supabase: SupabaseClient, spot: string, place: string, issues: string[]) {
  const { data } = await supabase.from("flags").select("id, place, issues, onhands_changes(id)").eq("spot_id", spot).like("place", "walk:%").is("fixed_at", null);
  await Promise.all(((data ?? []) as Pick<Found, "id" | "place" | "issues" | "onhands_changes">[]).filter((f) => !counted(f)).map((f) => {
    const left = leftOver(f, place, issues);
    if (left.length === f.issues.length) return null;
    return left.length ? supabase.from("flags").update({ issues: left }).eq("id", f.id) : supabase.from("flags").delete().eq("id", f.id);
  }));
}

/** Returns what a mark had taken over to the walk it came from, or to another exact mark that has the same problem. */
export async function giveBack(supabase: SupabaseClient, spot: string, absorbed: Absorbed[]) {
  await supabase.rpc("give_back", { p_spot: spot, p_absorbed: absorbed });
}
