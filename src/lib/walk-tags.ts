import type { Spot } from "./spots";

export type WalkTag = {
  key: string; label: string; group: "Overhead" | "Shelves" | "Posts, floor and safety";
  /** What can be wrong with a clip strip or wing stack. */
  issues?: string[];
};

const tag = (group: WalkTag["group"], key: string, label: string, issues?: string[]): WalkTag => ({ group, key, label, ...(issues && { issues }) });

/** The issue tags of a walk, top of the bay to the floor. Keys shared with the old twelve questions keep their history. */
export const WALK_TAGS: WalkTag[] = [
  tag("Overhead", "inventory_tag", "Missing inventory tag"),
  tag("Overhead", "pull_forward", "Pull forward to show SKU"),
  tag("Overhead", "overhead_mismatch", "Different product behind"),
  tag("Overhead", "overhead_condition", "Overhead condition"),
  tag("Shelves", "out_of_stock", "Out of stock"),
  tag("Shelves", "needs_filling", "Needs filling"),
  tag("Shelves", "not_striped", "Not striped"),
  tag("Shelves", "shelf_maintenance", "Shelf maintenance"),
  tag("Shelves", "signage", "Signage"),
  tag("Shelves", "locations", "Wrong or no location"),
  tag("Posts, floor and safety", "clip_strips", "Clip strip", ["Needs filling", "Needs fixing", "Not located", "Wrong item", "Price sign missing", "Needs to be removed"]),
  tag("Posts, floor and safety", "wing_stacks", "Wing stack", ["Needs filling", "No location", "Wrong location", "Sign missing", "Needs to be removed"]),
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
