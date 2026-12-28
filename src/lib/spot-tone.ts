import type { SpotKind } from "./spots";

/** What the maps need to know about something open: where it is, and whether it is a safety issue. */
export type MapFlag = { spot_id: string; place: string; issues?: string[]; safety?: boolean };

export const isSafety = (f: { place: string; issues?: string[]; safety?: boolean }) =>
  !!f.safety || f.place === "walk:safety" || !!f.issues?.includes("Safety issue");

/** How a bay or cap is drawn on every map: red for safety, amber for anything else open, plain when clear. */
export function spotTone(flags: MapFlag[], spot: { id: string; kind: SpotKind }) {
  const mine = flags.filter((f) => f.spot_id === spot.id);
  if (mine.some(isSafety)) return { open: mine.length, tile: "bg-danger text-white border-danger", count: "bg-white text-danger" };
  if (mine.length) return { open: mine.length, tile: "bg-amber text-ink border-amber", count: "bg-ink text-white" };
  return {
    open: 0, count: "",
    tile: spot.kind === "end_cap" ? "bg-ink text-white border-ink" : spot.kind === "side_cap" ? "bg-white text-ink border-ink" : "bg-white text-ink border-[#9db4c9]",
  };
}
