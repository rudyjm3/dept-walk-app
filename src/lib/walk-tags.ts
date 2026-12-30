import type { Spot } from "./spots";

export type WalkTag = {
  key: string; label: string; group: "Overhead" | "Shelves" | "Posts, floor and safety";
  /** What can be wrong with a clip strip or wing stack. */
  issues?: string[];
};

const tag = (group: WalkTag["group"], key: string, label: string, issues?: string[]): WalkTag => ({ group, key, label, ...(issues && { issues }) });

/** What can be wrong with a clip strip, wing stack or stack-out. */
export const POST_ISSUES = [
  "Needs pack down", "Out of stock", "Shelf maintenance", "Wrong item", "Sign or price label issue",
  "Home location needed", "Secondary location needed", "Wrong location", "Not located", "Remove", "Safety issue",
];

/**
 * The issue tags of a walk, in the same order in every group: stock, condition, product, signs, location,
 * safety. A key keeps its history when its label changes.
 */
export const WALK_TAGS: WalkTag[] = [
  tag("Overhead", "pull_forward", "Pull overstock forward"),
  tag("Overhead", "overhead_condition", "Overhead maintenance"),
  tag("Overhead", "overhead_mismatch", "Different product behind"),
  tag("Overhead", "inventory_tag", "Missing inventory tag"),
  tag("Shelves", "needs_filling", "Needs pack down"),
  tag("Shelves", "out_of_stock", "Out of stock"),
  tag("Shelves", "shelf_maintenance", "Shelf maintenance"),
  tag("Shelves", "signage", "Sign or price label issue"),
  tag("Shelves", "home_location", "Home location needed"),
  tag("Shelves", "secondary_location", "Secondary location needed"),
  tag("Shelves", "locations", "Wrong location"),
  tag("Shelves", "not_located", "Not located"),
  tag("Posts, floor and safety", "clip_strips", "Clip strip", POST_ISSUES),
  tag("Posts, floor and safety", "wing_stacks", "Wing stack", POST_ISSUES),
  tag("Posts, floor and safety", "clean", "Clean-up needed"),
  tag("Posts, floor and safety", "safety", "Safety issue"),
];

export const walkTag = (key: string) => WALK_TAGS.find((t) => t.key === key);

/** Side caps are peg hooks or shallow shelves: nothing overhead, no clip strips and no wing stacks. */
export function tagsFor(spot: Pick<Spot, "kind" | "overhead_shelves">, hasClipStrips: boolean, wingStacks = true): { name: string; tags: WalkTag[] }[] {
  const side = spot.kind === "side_cap";
  const fits = (t: WalkTag) =>
    t.group === "Overhead" ? !side && spot.overhead_shelves > 0
    : t.key === "clip_strips" ? !side && hasClipStrips
    : t.key === "wing_stacks" ? !side && wingStacks : true;
  return [...new Set(WALK_TAGS.map((t) => t.group))]
    .map((group) => ({ name: side && group.startsWith("Posts") ? "Floor and safety" : group, tags: WALK_TAGS.filter((t) => t.group === group && fits(t)) }))
    .filter((g) => g.tags.length);
}
