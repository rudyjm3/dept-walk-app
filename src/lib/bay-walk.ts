import { CHECKS } from "./checks";
import { parseSku } from "./sku";
import { inBayOrder, type OpenItem } from "./open-items";
import { issueName } from "./tags";
import { spotCode, type SpotKind } from "./spots";
import { WALK_TAGS, walkTag } from "./walk-tags";

/** A walk as it is filled in, kept on the device until it is saved. */
export type BayWalk = {
  /** Bays and caps looked at. */
  seen: string[];
  /** For each bay, its tags and, for a clip strip or wing stack, what is wrong with it. */
  tags: Record<string, Record<string, string[]>>;
  /** One note per bay. */
  notes: Record<string, string>;
  /** The SKU typed or scanned for a bay tagged out of stock. */
  skus?: Record<string, string>;
  /** Open items found fixed. */
  fixed: string[];
  /** A note for the whole aisle. */
  note: string;
};
export const EMPTY_WALK: BayWalk = { seen: [], tags: {}, notes: {}, fixed: [], note: "" };

/** Something already open at a bay when the walk starts, or in the whole aisle when `spot` is empty. */
export type WalkOpen = { id: string; spot: string; keys: string[]; subs: string[]; tags: string[]; detail: string; since: string };

export type WalkStop = { id: string; kind: SpotKind; num: number; overhead_shelves: number };

/** What the app sends to be saved. Bays not listed were not looked at. */
export type SentWalk = {
  bays: { spot: string; note: string; sku?: string; tags: { key: string; issues: string[]; open?: boolean }[] }[];
  fixed: string[];
  /** Aisle notes from earlier walks, by the check they were left on: now fixed, or still open. */
  fixedNotes: string[];
  openNotes: string[];
  note: string;
};

const NOTE = "note:";
export const isAisleNote = (o: WalkOpen) => o.id.startsWith(NOTE);

/** Which walk tags an open item stands for, so the same thing is not tagged a second time. */
function keysOf(i: OpenItem): string[] {
  const kind = i.flagPlace?.split(":")[0];
  if (kind === "strip" || i.flagPlace === "walk:clip_strips") return ["clip_strips"];
  if (kind === "stack" || i.flagPlace === "walk:wing_stacks") return ["wing_stacks"];
  const own = i.flagPlace?.startsWith("walk:") ? [i.flagPlace.slice(5)] : [];
  return [...new Set([...own, ...WALK_TAGS.filter((t) => !t.issues && i.tags.includes(t.label)).map((t) => t.key)])];
}

/** Open items as the walk shows them. Without `details`, for the copy kept on the tablet, typed notes are left out. */
export function walkOpen(items: OpenItem[], details = true): WalkOpen[] {
  return items.map((i) => ({
    id: i.flagId ?? `${NOTE}${i.key.split(":")[1]}`, spot: i.spotId ?? "", keys: i.flagId ? keysOf(i) : [], subs: i.tags, tags: i.tags,
    detail: [i.place, details ? i.note : ""].filter(Boolean).join(". "), since: i.carried ?? "",
  }));
}

/** The open item that already covers a tag at a bay, or for a clip strip or wing stack the exact problem with it. */
export const alreadyOpen = (open: WalkOpen[], walk: BayWalk, spot: string, key: string, issue?: string) =>
  open.find((o) => o.spot === spot && !walk.fixed.includes(o.id) && o.keys.includes(key) && (!walkTag(key)?.issues || (!!issue && o.subs.includes(issue))));

export const stillOpen = (open: WalkOpen[], walk: BayWalk, spot: string) => open.filter((o) => o.spot === spot && !walk.fixed.includes(o.id));
export const tagged = (walk: BayWalk, spot: string) => Object.keys(walk.tags[spot] ?? {});
/** Seen, or tagged or noted without moving on. */
export const looked = (walk: BayWalk, spot: string) => walk.seen.includes(spot) || tagged(walk, spot).length > 0 || !!walk.notes[spot]?.trim();

/** A bay's tags under today's keys and names, for a walk drafted or saved before they changed. */
export function currentTags(tags: Record<string, string[]>) {
  const out: Record<string, string[]> = {};
  for (const [key, issues] of Object.entries(tags)) {
    const now = key === "not_striped" ? "shelf_maintenance" : key;
    out[now] = [...new Set([...(out[now] ?? []), ...issues.map(issueName)])];
  }
  return out;
}

/**
 * Lines a kept draft up with what is there now: bays since removed drop out, and so does a tag that
 * has been marked in bay view meanwhile, since that item says more.
 */
export function tidy(walk: BayWalk, stops: WalkStop[], open: WalkOpen[]): BayWalk {
  const here = new Set(stops.map((s) => s.id));
  const fixed = walk.fixed.filter((id) => open.some((o) => o.id === id));
  const kept = { ...walk, fixed };
  const tags = Object.fromEntries(Object.entries(walk.tags).filter(([spot]) => here.has(spot)).flatMap(([spot, mine]) => {
    const left = Object.entries(currentTags(mine)).flatMap(([key, issues]): [string, string[]][] => {
      if (!walkTag(key)?.issues) return alreadyOpen(open, kept, spot, key) ? [] : [[key, issues]];
      const still = issues.filter((i) => !alreadyOpen(open, kept, spot, key, i));
      return issues.length && !still.length ? [] : [[key, still]];
    });
    return left.length ? [[spot, Object.fromEntries(left)]] : [];
  }));
  // A bay whose tags all went to bay view was still looked at.
  const seen = [...new Set([...walk.seen, ...Object.keys(walk.tags)])].filter((id) => here.has(id));
  return { ...kept, seen, tags };
}

export function counts(walk: BayWalk, stops: WalkStop[], open: WalkOpen[]) {
  const n = { good: 0, tagged: 0, open: 0, left: 0 };
  for (const s of stops) {
    if (tagged(walk, s.id).length) n.tagged++;
    else if (!looked(walk, s.id)) n.left++;
    else if (stillOpen(open, walk, s.id).length) n.open++;
    else n.good++;
  }
  return n;
}

/** "Needs filling, Clip strip (wrong item)" */
export function tagWords(tags: Record<string, string[]>) {
  return Object.entries(tags).map(([key, issues]) => {
    const label = CHECKS.find((c) => c.key === key)?.label ?? key;
    return issues.length ? `${label} (${issues.join(", ").toLowerCase()})` : label;
  }).join(", ");
}

/** The tagged bays, lowest first, then end caps, then side caps. */
export const taggedStops = <T extends WalkStop>(walk: BayWalk, stops: T[]): T[] => inBayOrder(stops.filter((s) => tagged(walk, s.id).length));

export const stopName = (s: { kind: SpotKind; num: number }) => spotCode("", s.kind, s.num).slice(1);

export function toSend(walk: BayWalk, stops: WalkStop[], open: WalkOpen[]): SentWalk {
  const notes = open.filter(isAisleNote);
  const key = (o: WalkOpen) => o.id.slice(NOTE.length);
  return {
    bays: stops.filter((s) => looked(walk, s.id) || open.some((o) => o.spot === s.id && walk.fixed.includes(o.id))).map((s) => {
      const mine = walk.tags[s.id] ?? {};
      const still = stillOpen(open, walk, s.id);
      const carried = new Set(still.flatMap((o) => o.keys).filter((k) => !(k in mine)));
      // What exactly is still wrong with a clip strip or wing stack.
      const problems = (k: string) => [...new Set(still.filter((o) => o.keys.includes(k)).flatMap((o) => o.subs))].filter((i) => walkTag(k)?.issues?.includes(i));
      return {
        spot: s.id, note: (walk.notes[s.id] ?? "").trim(),
        ...("out_of_stock" in mine && parseSku(walk.skus?.[s.id] ?? "") && { sku: parseSku(walk.skus![s.id])! }),
        tags: [...Object.entries(mine).map(([k, issues]) => ({ key: k, issues })), ...[...carried].map((k) => ({ key: k, issues: problems(k), open: true }))],
      };
    }),
    fixed: walk.fixed.filter((id) => !id.startsWith(NOTE)),
    fixedNotes: notes.filter((o) => walk.fixed.includes(o.id)).map(key),
    openNotes: notes.filter((o) => !walk.fixed.includes(o.id)).map(key),
    note: walk.note.trim(),
  };
}
