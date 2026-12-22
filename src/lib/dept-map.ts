import { columns, shareWalkthroughs, type AisleShape } from "./layout";
import type { Spot } from "./spots";

export type MapAisle = AisleShape & { id: string; label: string; spots: Spot[] };
export type Side = "odd" | "even" | "run";
export type Row = { aisle: MapAisle; side: Side; sections: number[][]; front?: Spot; back?: Spot };
export type Block =
  | { type: "walkway"; aisle: MapAisle }
  | { type: "rack"; label: string; rows: Row[]; caps: MapAisle | null };

const number = (a: MapAisle) => (/^\d+$/.test(a.label) ? Number(a.label) : null);

/** Side caps by position: 1 front right, 2 front left, 3 back right, 4 back left. */
function row(aisle: MapAisle, side: Side): Row {
  const found = columns(aisle).find((c) => c.side === side);
  const cap = (num: number) => aisle.spots.find((s) => s.kind === "side_cap" && s.num === num);
  const [front, back] = side === "even" ? [2, 4] : [1, 3];
  return { aisle, side, sections: found?.sections ?? [], front: cap(front), back: cap(back) };
}

/** A rack's end caps: front, back, and the two beside a walk-through when there are four. */
export function rackCaps(aisle: MapAisle | null) {
  const caps = aisle?.spots.filter((s) => s.kind === "end_cap") ?? [];
  const at = (num: number) => caps.find((s) => s.num === num);
  const broken = caps.length > 2;
  return { front: at(1), back: at(broken ? 4 : 2), beforeCut: broken ? at(2) : undefined, afterCut: broken ? at(3) : undefined };
}

/** Store measurements in feet. Bays are 8 along the aisle and 4 deep; caps are 4 deep; a walk-through is a 4 ft walkway with a cap each side. */
export const FEET = { bay: 8, depth: 4, cap: 4, walkway: 4 };
export const CUT_FEET = FEET.walkway + 2 * FEET.cap;

type Rack = Extract<Block, { type: "rack" }>;
const sectionCount = (b: Rack) => Math.max(...b.rows.map((r) => r.sections.length));

/** Feet of one section before a walk-through, at true size. The last section fills what is left. */
export const sectionFeet = (b: Rack, n: number) => FEET.bay * Math.min(...b.rows.map((r) => r.sections[n]?.length ?? 0).filter(Boolean));

/**
 * Every rack is drawn this long, as the aisles are in the store. It is what the longest rack
 * needs going by its side with fewer bays; a side with more draws them a little narrower.
 */
export function rackFeet(blocks: Block[]): number {
  return Math.max(0, ...blocks.flatMap((b) => {
    if (b.type !== "rack") return [];
    const sections = sectionCount(b);
    const bays = Math.min(...b.rows.map((r) => r.sections.flat().length));
    return [2 * FEET.cap + (sections - 1) * CUT_FEET + bays * FEET.bay];
  }));
}

/** How long every aisle of a department is drawn, from its bay counts and walk-throughs alone. */
export const aisleFeet = (aisles: (AisleShape & { label: string })[]) =>
  rackFeet(departmentMap(aisles.map((a) => ({ ...shareWalkthroughs(a, aisles), id: a.label, spots: [] }))));

/**
 * Top to bottom with the highest aisle first and the front of the aisles on the left.
 * Rack N holds the right (odd) side of aisle N and the left (even) side of aisle N-1,
 * so the two are drawn back to back.
 */
export function departmentMap(aisles: MapAisle[]): Block[] {
  const sorted = [...aisles].sort((a, b) => parseInt(b.label, 10) - parseInt(a.label, 10));
  const paired = (a?: MapAisle) => !!a && a.layout === "odd_even" && number(a) !== null;
  const blocks: Block[] = [];
  sorted.forEach((aisle, i) => {
    if (aisle.layout === "one_run") {
      blocks.push({ type: "walkway", aisle }, { type: "rack", label: aisle.label, rows: [row(aisle, "run")], caps: aisle });
      return;
    }
    // A label like 28/27 has no neighbouring rack number, so both its sides stand alone.
    if (!paired(aisle)) {
      blocks.push({ type: "rack", label: aisle.label, rows: [row(aisle, "even")], caps: null }, { type: "walkway", aisle },
        { type: "rack", label: aisle.label, rows: [row(aisle, "odd")], caps: aisle });
      return;
    }
    const n = number(aisle)!;
    const above = sorted[i - 1];
    // The rack above was already drawn if the aisle above is the next number.
    if (!(paired(above) && number(above!) === n + 1))
      blocks.push({ type: "rack", label: String(n + 1), rows: [row(aisle, "even")], caps: null });
    const below = sorted[i + 1];
    const next = paired(below) && number(below!) === n - 1 ? below! : null;
    blocks.push({ type: "walkway", aisle });
    blocks.push({ type: "rack", label: aisle.label, rows: next ? [row(aisle, "odd"), row(next, "even")] : [row(aisle, "odd")], caps: aisle });
  });
  return blocks;
}
