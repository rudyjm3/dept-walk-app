/** The paint desk is kept as an aisle labelled PD whose three "bays" are its locations. */
export const DESK_LABEL = "PD";
export const isDesk = (aisle: { layout: string }) => aisle.layout === "desk";

/** "Aisle 13", or the paint desk, which is not an aisle. */
export const aisleName = (label: string) => (label === DESK_LABEL ? "Paint desk" : `Aisle ${label}`);
/** The same in the middle of a sentence. */
export const inAisle = (label: string) => (label === DESK_LABEL ? "the paint desk" : `aisle ${label}`);

export const DESK_SPOTS: Record<number, { name: string; where: string; shelves?: string }> = {
  1: { name: "Front and right side", where: "Along the front of the desk, then down its right side." },
  2: { name: "Spin-around", where: "Near the back left corner, by the opening.", shelves: "Shelf 1 is the peg hooks. The shelves above it are the ones on top." },
  3: { name: "Behind the desk", where: "Along the back left, then partway up the left side. Paint samples for sale." },
};

/** Only the outside of the desk has room for wing stacks and stack-outs. */
export const DESK_STACKS = 1;
/** Where one stands along PD-001. Kept as the side of a wing stack: left is the front, right the right side. */
export const DESK_SIDES = { left: "Front", right: "Right side" } as const;

/** In line order, front first; those with no place yet go last. */
export function inLine<T extends { side: "left" | "right"; line_no: number | null }>(stacks: T[]): T[] {
  return [...stacks].sort((a, b) => a.side.localeCompare(b.side) || (a.line_no ?? 100) - (b.line_no ?? 100));
}
