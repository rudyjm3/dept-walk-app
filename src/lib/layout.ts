export type AisleShape = {
  bay_count: number;
  layout: "odd_even" | "one_run";
  walkthrough_side: "odd" | "even" | "both" | null;
  walkthrough_after: number | null;
  /** Cuts that come through from the aisle backing onto a side: bays before each one. */
  shared?: Partial<Record<"odd" | "even", number[]>>;
};

export type Column = { title: string; side: "even" | "odd" | "run"; sections: number[][] };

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
    return cut ? [cut] : [];
  };
  return { ...aisle, shared: { odd: from(neighbour(-1), "even"), even: from(neighbour(1), "odd") } };
}

/** Bay numbers per side of the aisle, split where a walk-through cuts that side. */
export function columns(a: AisleShape): Column[] {
  const all = Array.from({ length: a.bay_count }, (_, i) => i + 1);
  const split = (nums: number[], side: Column["side"]) => {
    const cuts = [...new Set([ownCut(a, side), ...(side === "run" ? [] : a.shared?.[side] ?? [])])]
      .filter((c) => c > 0 && c < nums.length).sort((x, y) => x - y);
    return [0, ...cuts].map((start, i) => nums.slice(start, cuts[i] ?? nums.length));
  };
  if (a.layout === "one_run") return [{ title: "Bays", side: "run", sections: split(all, "run") }];
  return [
    { title: "Left (even)", side: "even", sections: split(all.filter((n) => n % 2 === 0), "even") },
    { title: "Right (odd)", side: "odd", sections: split(all.filter((n) => n % 2 === 1), "odd") },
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
