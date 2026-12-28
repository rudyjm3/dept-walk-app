export type AisleShape = {
  bay_count: number;
  layout: "odd_even" | "one_run" | "desk";
  walkthrough_side: "odd" | "even" | "both" | null;
  walkthrough_after: number | null;
  /** The last bay of a side that ends before `bay_count` says it does. */
  last_odd?: number | null;
  last_even?: number | null;
  /** How many bays back from the front each side starts, and the landmark that fills the space, if one does. */
  odd_start?: number;
  even_start?: number;
  odd_space?: string;
  even_space?: string;
  /** Bays back that the front end cap of each side's rack stands, going by both aisles on that rack. */
  indent?: Record<"odd" | "even", number>;
  /** Cuts that come through from the aisle backing onto a side: bays before each one. */
  shared?: Partial<Record<"odd" | "even", number[]>>;
};

/** Everything `AisleShape` reads from the aisles table. */
export const SHAPE_COLUMNS = "bay_count, layout, walkthrough_side, walkthrough_after, last_odd, last_even, odd_start, even_start, odd_space, even_space" as const;

export type Column = { title: string; side: "even" | "odd" | "run"; sections: number[][] };

/** Bays back from the front that a side starts. */
export const startOf = (a: AisleShape, side: Column["side"]) =>
  (a.layout === "odd_even" ? (side === "odd" ? a.odd_start : side === "even" ? a.even_start : 0) : 0) ?? 0;
/** What stands in front of a side that starts back: a landmark's name, or nothing where the floor is open. */
export const spaceOf = (a: AisleShape, side: Column["side"]) =>
  (startOf(a, side) ? (side === "odd" ? a.odd_space : a.even_space) : "") ?? "";
/** A landmark is part of the rack, so its end cap stays at the front. Open floor pushes the end cap back. */
const ownIndent = (a: AisleShape, side: "odd" | "even") => (spaceOf(a, side) ? 0 : startOf(a, side));
export const indentOf = (a: AisleShape, side: Column["side"]) =>
  a.layout !== "odd_even" || side === "run" ? 0 : a.indent?.[side] ?? ownIndent(a, side);

/** How many bays of a side come before this aisle's own walk-through, or 0 for none. */
function ownCut(a: AisleShape, side: Column["side"]): number {
  const cuts = a.walkthrough_after && (a.walkthrough_side === "both" || a.walkthrough_side === side ||
    (side === "run" && a.walkthrough_side));
  if (!cuts) return 0;
  const after = a.walkthrough_after!;
  return side === "even" ? Math.floor(after / 2) : side === "odd" ? Math.ceil(after / 2) : after;
}

/**
 * Racks are back to back: aisle N's even side backs onto aisle N+1's odd side, with
 * 10-002 behind 11-001. A walk-through on either of those runs through both.
 */
export function shareWalkthroughs<T extends AisleShape & { label: string }>(
  aisle: T, others: (AisleShape & { label: string })[],
): T {
  if (aisle.layout !== "odd_even" || !/^\d+$/.test(aisle.label)) return aisle;
  const neighbour = (step: number) =>
    others.find((o) => o.layout === "odd_even" && o.label === String(Number(aisle.label) + step));
  const from = (other: AisleShape | undefined, side: "odd" | "even") => {
    const cut = other ? ownCut(other, side) : 0;
    // Counted from where this side starts, which may not be where the other does.
    const here = cut && cut + startOf(other!, side) - startOf(aisle, side === "odd" ? "even" : "odd");
    return here > 0 ? [here] : [];
  };
  const [below, above] = [neighbour(-1), neighbour(1)];
  return {
    ...aisle, shared: { odd: from(below, "even"), even: from(above, "odd") },
    indent: {
      odd: Math.min(ownIndent(aisle, "odd"), below ? ownIndent(below, "even") : Infinity),
      even: Math.min(ownIndent(aisle, "even"), above ? ownIndent(above, "odd") : Infinity),
    },
  };
}

/** Bay numbers per side of the aisle, split where a walk-through cuts that side. */
export function columns(a: AisleShape): Column[] {
  const all = Array.from({ length: a.bay_count }, (_, i) => i + 1);
  const split = (nums: number[], side: Column["side"]) => {
    const cuts = [...new Set([ownCut(a, side), ...(side === "run" ? [] : a.shared?.[side] ?? [])])]
      .filter((c) => c > 0 && c < nums.length).sort((x, y) => x - y);
    return [0, ...cuts].map((start, i) => nums.slice(start, cuts[i] ?? nums.length));
  };
  if (a.layout !== "odd_even") return [{ title: "Bays", side: "run", sections: split(all, "run") }];
  return [
    { title: "Left (even)", side: "even", sections: split(all.filter((n) => n % 2 === 0 && n <= (a.last_even ?? 20)), "even") },
    { title: "Right (odd)", side: "odd", sections: split(all.filter((n) => n % 2 === 1 && n <= (a.last_odd ?? 20)), "odd") },
  ];
}

/**
 * Clip strips and wing stacks sit on the post to the left of their bay as you face it.
 * The right post is only free where no other bay uses it as its left post: the first
 * odd bay of a section, or the last even bay of a section.
 */
export function rightPostFree(a: AisleShape, bay: number): boolean {
  return columns(a).some((c) => c.sections.some((s) =>
    bay === (c.side === "even" ? s[s.length - 1] : s[0])));
}
