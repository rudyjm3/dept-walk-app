export type AisleShape = {
  bay_count: number;
  layout: "odd_even" | "one_run";
  walkthrough_side: "odd" | "even" | "both" | null;
  walkthrough_after: number | null;
};

export type Column = { title: string; side: "even" | "odd" | "run"; sections: number[][] };

/** Bay numbers per side of the aisle, split where a walk-through cuts that side. */
export function columns(a: AisleShape): Column[] {
  const all = Array.from({ length: a.bay_count }, (_, i) => i + 1);
  const split = (nums: number[], side: Column["side"]) => {
    const cut = a.walkthrough_after && (a.walkthrough_side === "both" || a.walkthrough_side === side ||
      (side === "run" && a.walkthrough_side));
    if (!cut) return [nums];
    return [nums.filter((n) => n <= a.walkthrough_after!), nums.filter((n) => n > a.walkthrough_after!)]
      .filter((s) => s.length);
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
