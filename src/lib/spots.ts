export type SpotKind = "bay" | "end_cap" | "side_cap";

export type Spot = {
  id: string;
  kind: SpotKind;
  num: number;
  overhead_shelves: number;
  selling_shelves: number;
  /** Set when another department owns this spot: it shows on the maps but is not ours to walk or audit. */
  other_department?: string;
  /** An end cap's number on the quarter's map. */
  cap_number?: number | null;
};

export const isOurs = (s: { other_department?: string }) => !s.other_department;

/** 13-004 is aisle 13 bay 4, 12-EC3 an end cap, 10-SC3 a side cap. */
export function spotCode(aisle: string, kind: SpotKind, num: number): string {
  if (kind === "bay") return `${aisle}-${String(num).padStart(3, "0")}`;
  return `${aisle}-${kind === "end_cap" ? "EC" : "SC"}${num}`;
}

const KIND_ORDER: Record<SpotKind, number> = { bay: 0, end_cap: 1, side_cap: 2 };

/** Bays lowest first, then end caps, then side caps. */
export const compareSpots = (a: { kind: SpotKind; num: number }, b: { kind: SpotKind; num: number }) =>
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.num - b.num;

export function sortSpots<T extends { kind: SpotKind; num: number }>(spots: T[]): T[] {
  return [...spots].sort(compareSpots);
}

const order = (a: { label: string }) => parseInt(a.label, 10) || 100;
/** Aisle 9 before 10 before 28/27, and the paint desk after them. */
export function sortAisles<T extends { label: string }>(aisles: T[]): T[] {
  return [...aisles].sort((a, b) => order(a) - order(b));
}
