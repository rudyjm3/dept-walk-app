import { counts, skuChange, withWaiting, type OnHandsChange } from "./onhands";
import { hasOwnStock, ownStock, stockWords } from "./stock-info";
import { CHECKS } from "./checks";
import { addDays, today, workWeek } from "./dates";
import { inPeriod } from "./periods";
import { flagSkus, skuForms, type FlagSku } from "./sku";
import { spotCode, type SpotKind } from "./spots";
import { issueName } from "./tags";

export type TrendWalk = {
  walked_on: string;
  aisles: { label: string };
  walk_checks: { check_key: string; walk_check_spots: { carried: boolean; spots: { kind: SpotKind; num: number } }[] }[];
};
export type TrendFlag = {
  spot_id: string; issues: string[]; created_at: string; open_since: string | null; fixed_at: string | null;
  sku?: string; skus?: FlagSku[];
  place?: string;
  onhands_changes?: OnHandsChange[];
  /** What the clip strip or wing stack it is on holds. */
  holds?: FlagSku[];
  /** When more is due and any comment, for something out of stock. */
  stock?: string;
  spots: { kind: SpotKind; num: number; aisles: { label: string } };
};

type Range = { from: string; to: string };

const day = (at: string) => today(new Date(at));

/** For each problem, the bays that had it open at any time in a period, and which of those first got it then. */
function baysByTag(flags: TrendFlag[], range: Range) {
  const tags = new Map<string, { all: Set<string>; fresh: Set<string> }>();
  for (const f of flags) {
    const opened = day(f.open_since ?? f.created_at);
    if (opened > range.to || (f.fixed_at && day(f.fixed_at) < range.from)) continue;
    for (const name of new Set(f.issues.map(issueName))) {
      // Safety has its own card, and these two say only that something is wrong with the thing.
      if (["Safety issue", "Clip strip", "Wing stack"].includes(name)) continue;
      const t = tags.get(name) ?? { all: new Set<string>(), fresh: new Set<string>() };
      t.all.add(f.spot_id);
      if (inPeriod(opened, range)) t.fresh.add(f.spot_id);
      tags.set(name, t);
    }
  }
  return tags;
}

/** The problems on the most bays in a period, against the same length of time before. */
export function topProblems(flags: TrendFlag[], range: Range, previous: Range, most = 3) {
  const before = baysByTag(flags, previous);
  return [...baysByTag(flags, range)]
    .map(([label, t]) => ({ label, bays: t.all.size, fresh: t.fresh.size, earlier: t.all.size - t.fresh.size, before: before.get(label)?.all.size ?? 0 }))
    .sort((a, b) => b.bays - a.bays || a.label.localeCompare(b.label)).slice(0, most);
}

/** Bays with something open now that is a safety issue. */
export const safetyBays = (flags: TrendFlag[]) =>
  [...new Set(flags.filter((f) => !f.fixed_at && f.issues.includes("Safety issue")).map((f) => spotCode(f.spots.aisles.label, f.spots.kind, f.spots.num)))]
    .sort((a, b) => a.localeCompare(b, "en-US", { numeric: true }));

/**
 * What is open as out of stock, so its on-hands still need correcting. A SKU counts once however many places
 * have it. Places are in aisle then bay order, and SKUs in the order of their first place.
 */
export function onHands(flags: TrendFlag[]) {
  const skus = new Map<string, { sku: string; description: string; places: Set<string>; notes: Set<string>; checks: { id: string; place: string; said: string }[] }>();
  const unnamed = new Set<string>();
  const out = flags.filter((f) => !f.fixed_at && f.issues.map(issueName).includes("Out of stock"))
    .map((f) => ({ f, code: spotCode(f.spots.aisles.label, f.spots.kind, f.spots.num) }))
    .sort((a, b) => a.code.localeCompare(b.code, "en-US", { numeric: true }));
  for (const { f, code } of out) {
    // With no SKU picked out on a clip strip or wing stack, everything it holds is out.
    const own = flagSkus(f).filter((k) => k.sku);
    const named = withWaiting(own.length ? own : f.holds ?? [], f.onhands_changes);
    if (!named.length) unnamed.add(code);
    for (const k of named) {
      // Already corrected, while the item waits on another.
      const change = skuChange(f.onhands_changes, k.sku);
      if (change?.status === "ok") continue;
      // 000-123 and the 0000-000-123 of its shelf label are one item.
      const key = k.sku.length === 10 && k.sku.startsWith("0000") ? k.sku.slice(4) : k.sku;
      const it = skus.get(key) ?? { sku: key, description: "", places: new Set<string>(), notes: new Set<string>(), checks: [] };
      // An associate's change waiting to be checked, as the open items list words it.
      if (change?.status === "pending") it.checks.push({ id: change.id, place: code, said: `${change.associates?.name ?? "An associate"} changed on-hands ${counts(change)}. Check it.` });
      // A SKU with its own date and comment says those, not what goes for the whole item.
      const said = "comment" in k && hasOwnStock(k as FlagSku) ? stockWords(ownStock(k as FlagSku)) : f.stock;
      if (said) it.notes.add(`${code}: ${said}`);
      it.description ||= k.description || f.holds?.find((h) => skuForms(h.sku).includes(key))?.description || "";
      it.places.add(code);
      skus.set(key, it);
    }
  }
  return { skus: [...skus.values()].map(({ notes, places, checks, ...k }) => ({ ...k, places: [...places], ...(notes.size && { notes: [...notes] }), ...(checks.length && { checks }) })), unnamed: [...unnamed] };
}

/** Bays tagged afresh in more than one of the eight weeks up to a day. What is only still open does not count. */
export function repeatSpots(walks: TrendWalk[], to: string) {
  const from = addDays(workWeek(to).start, -49);
  const seen = new Map<string, { weeks: Set<string>; tags: Map<string, number> }>();
  for (const w of walks.filter((x) => inPeriod(x.walked_on, { from, to }))) {
    for (const c of w.walk_checks) {
      const name = CHECKS.find((x) => x.key === c.check_key)?.label ?? c.check_key;
      for (const s of c.walk_check_spots) {
        if (s.carried) continue;
        const code = spotCode(w.aisles.label, s.spots.kind, s.spots.num);
        const it = seen.get(code) ?? { weeks: new Set<string>(), tags: new Map<string, number>() };
        it.weeks.add(workWeek(w.walked_on).start);
        it.tags.set(name, (it.tags.get(name) ?? 0) + 1);
        seen.set(code, it);
      }
    }
  }
  return [...seen].filter(([, v]) => v.weeks.size > 1)
    .sort((a, b) => b[1].weeks.size - a[1].weeks.size || a[0].localeCompare(b[0]))
    .slice(0, 5).map(([code, v]) => ({ code, weeks: v.weeks.size, tag: [...v.tags].sort((a, b) => b[1] - a[1])[0][0] }));
}
