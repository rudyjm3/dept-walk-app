import { Link } from "@/components/Link";
import { Fragment, type ReactNode } from "react";
import { fixtureConflicts, stripLabel, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { columns, indentOf, spaceOf, startOf, type AisleShape } from "@/lib/layout";
import { CUT_FEET, FEET } from "@/lib/dept-map";
import { byPost } from "@/lib/posts";
import { spotCode, type Spot } from "@/lib/spots";
import { spotTone, type MapFlag } from "@/lib/spot-tone";
import { CapTag } from "./CapTag";
import { StackMark, StripMark } from "./Marks";

export type MapHrefs = {
  bay: (spot: string) => string;
  strip: (id: string, spot: string) => string;
  stack: (id: string, spot: string) => string;
};

/** The supervisor's: a bay opens, and a marker is edited over the map. */
export const EDIT_HREFS: MapHrefs = { bay: (spot) => `/bays/${spot}`, strip: (id) => `?edit=strip:${id}`, stack: (id) => `?edit=stack:${id}` };

type Props = {
  aisle: AisleShape & { label: string };
  spots: Spot[];
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: MapFlag[];
  nextRack: { label: string; caps: Spot[] } | null;
  /** How long every aisle of the department is, in feet, so each one's map is the same length. */
  feet: number;
  /** What stands on the open floor in front of a side that starts back, such as the paint desk. */
  floor?: string;
  /** The aisles backing onto each side. */
  behind: Partial<Record<"odd" | "even", string>>;
  /** Where a tap goes, for someone who only looks. */
  hrefs?: MapHrefs;
};

/** Screen pixels to a foot of store. */
const PX = 14;
const px = (feet: number) => feet * PX;

/**
 * Drawn to scale, as you walk it: bay 1 is at the bottom, odd bays on the right. A bay is 8 ft
 * along the aisle and 4 ft deep; an end cap is 4 ft deep and spans its whole 8 ft rack.
 */
export function AisleMap({ aisle, spots, strips, stacks, types, flags, nextRack, feet, behind, floor = "", hrefs = EDIT_HREFS }: Props) {
  const find = (kind: Spot["kind"], num: number) => spots.find((s) => s.kind === kind && s.num === num);
  const flagged = (place: string) => flags.some((f) => f.place === place);

  const tile = (spot: Spot, className: string, label = aisle.label, text?: ReactNode) => {
    // Another department's bay: kept for orientation, not ours to open.
    if (spot.other_department) {
      return (
        <div key={spot.id} role="img" aria-label={`${spotCode(label, spot.kind, spot.num)}, belongs to ${spot.other_department}`}
          className="flex h-full min-w-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed border-edge bg-shade text-center font-display text-[17px] font-bold leading-tight text-muted">
          {text ?? spotCode(label, spot.kind, spot.num)}
          <span className="text-[10px] font-semibold">{spot.other_department}</span>
        </div>
      );
    }
    const { open: n, tile: tone, count } = spotTone(flags, spot);
    const warn = fixtureConflicts(strips.filter((s) => s.spot_id === spot.id), stacks.filter((s) => s.spot_id === spot.id));
    return (
      <Link key={spot.id} href={hrefs.bay(spot.id)} aria-label={`${spotCode(label, spot.kind, spot.num)}${spot.cap_number ? `, EC number ${spot.cap_number}` : ""}${n ? `, ${n} open` : ""}`}
        className={`relative flex h-full min-w-0 items-center justify-center gap-1 rounded-lg border font-display text-[18px] font-bold leading-none ${tone} ${className}`}>
        {text ?? spotCode(label, spot.kind, spot.num)}
        <CapTag number={spot.cap_number} />
        {n > 0 && <span className={`rounded-sm px-1 font-sans text-[11px] leading-4 ${count} ${spot.kind === "side_cap" ? "absolute -right-1 -top-2" : ""}`}>{n}</span>}
        {warn.length > 0 && <span role="img" aria-label={warn.join(". ")} className="rounded bg-danger px-1 text-[10px] text-white">!</span>}
      </Link>
    );
  };

  const stripLink = (s: Strip, className = "", size = 28) => (
    <Link key={s.id} href={hrefs.strip(s.id, s.spot_id)} scroll={false} aria-label={`Clip strip ${stripLabel(s)}`} className={className}>
      <StripMark strip={s} types={types} flagged={flagged(`strip:${s.id}`)} size={size} />
    </Link>
  );
  const stackLink = (stack: Stack, size: number) => (
    <Link key={stack.id} href={hrefs.stack(stack.id, stack.spot_id)} scroll={false} aria-label="Wing stack" className="flex">
      <StackMark size={size} type={types.find((t) => t.id === stack.type_id)} code={stack.map_code}
        department={stack.wing_stack_skus.find((k) => k.other_department)?.other_department ?? ""}
        flagged={flagged(`stack:${stack.id}`)} />
    </Link>
  );
  const stacksOn = (spot?: Spot) => stacks.filter((s) => s.spot_id === spot?.id);

  // Facing a bay, its left post is toward higher numbers on the odd side and lower on the even side.
  const up = (num: number, post: Strip["post"]) => (num % 2 === 1 || aisle.layout === "one_run") === (post === "left");

  // One unbroken run of bays, first bay at the bottom. `beside` says which of its ends has a side cap.
  const run = (section: number[], beside: { front: boolean; back: boolean }) => {
    const nums = section.filter((n) => find("bay", n));
    const posts = byPost(nums, (n) => stacksOn(find("bay", n)), (n, s) => up(n, s.side));
    return nums.map((num, i) => {
      const spot = find("bay", num)!;
      const mine = strips.filter((s) => s.spot_id === spot.id);
      const side = num % 2 === 0 && aisle.layout === "odd_even" ? "right-1" : "left-1";
      // A wing stack stands on the sales floor, out from the bay on the walkway side.
      const floor = side === "right-1" ? "left-full ml-1" : "right-full mr-1";
      // Stacks on the same post stand side by side, out into the walkway.
      const row = (items: (typeof posts)[number], top: boolean, clear = false) => {
        if (!items.length) return null;
        // Stacks from both bays on a post sit in the gap between them. Beside a side cap they keep clear of its number.
        const between = items.some((x) => x.bay !== items[0].bay);
        const at = between ? (top ? "-top-0.5 -translate-y-1/2" : "-bottom-0.5 translate-y-1/2") : clear ? (top ? "top-0.5" : "bottom-0.5") : (top ? "-top-4" : "-bottom-4");
        return (
          <div className={`absolute z-10 flex gap-0.5 ${floor} ${at}`}>
            {items.map((x) => stackLink(x.item, items.length > 1 ? 28 : 34))}
          </div>
        );
      };
      // A post used from both sides of a gap is drawn once, by the bay above it.
      const shared = (n: number) => new Set(posts[n].map((x) => x.bay)).size > 1;
      const below = posts[i].some((x) => x.bay === num) || shared(i) ? posts[i] : [];
      const above = i === nums.length - 1 || (!shared(i + 1) && posts[i + 1].some((x) => x.bay === num)) ? posts[i + 1] : [];
      return (
        <div key={num} className="relative min-h-0 flex-1 basis-0">
          {tile(spot, "flex-col")}
          {[true, false].map((top) => (
            <div key={String(top)} className={`absolute z-10 flex gap-px ${side} ${top ? "-top-1.5" : "-bottom-1.5"}`}>
              {mine.filter((s) => up(num, s.post) === top).map((s) => stripLink(s))}
            </div>
          ))}
          {row(below, false, i === 0 && beside.front)}
          {row(above, true, i === nums.length - 1 && beside.back)}
        </div>
      );
    });
  };

  // Caps carry their markers along the face you stand at. Front caps (and the one past a
  // walk-through) are faced from below, so their left post is on the screen left; others mirror.
  const hung = (spot: Spot) => strips.some((s) => s.spot_id === spot.id) || stacks.some((s) => s.spot_id === spot.id);
  const capTile = (spot: Spot, fromBelow: boolean, width: string, className: string, label?: string, text?: ReactNode) => {
    const group = (post: Strip["post"]) => (
      <span className="flex gap-0.5">
        {strips.filter((s) => s.spot_id === spot.id && s.post === post).map((s) => stripLink(s, "flex items-center", 24))}
        {stacksOn(spot).filter((s) => s.side === post).map((s) => stackLink(s, 26))}
      </span>
    );
    return (
      <div key={spot.id} className={`min-w-0 ${width}`}>
        {tile(spot, className, label, text)}
        {hung(spot) && (
          <div className={`absolute inset-x-0 z-10 flex items-center justify-between ${fromBelow ? "-bottom-5" : "-top-5"}`}>
            {group(fromBelow ? "left" : "right")}
            {group(fromBelow ? "right" : "left")}
          </div>
        )}
      </div>
    );
  };

  // Each side of the aisle is its own rack: end caps sit at the ends of that side, with
  // this aisle's side cap on the edge that faces you. Right is this aisle's rack.
  const cols = columns(aisle);
  const isLeft = (side: string) => side === "even";
  /** Bays of space between the front end cap and the first bay. */
  const gap = (side: (typeof cols)[number]["side"]) => startOf(aisle, side) - indentOf(aisle, side);
  const rackCap = (side: string, position: "front" | "back" | "beforeCut" | "afterCut") => {
    const label = isLeft(side) ? nextRack?.label : aisle.label;
    const caps = (isLeft(side) ? nextRack?.caps ?? [] : spots.filter((s) => s.kind === "end_cap"));
    // A rack with only two end caps has none at a walk-through: EC2 is its back cap.
    const broken = caps.length > 2;
    const num = { front: 1, back: broken ? 4 : 2, beforeCut: broken ? 2 : 0, afterCut: broken ? 3 : 0 }[position];
    const cap = caps.find((s) => s.num === num);
    return cap && label ? { cap, label } : null;
  };
  const capRow = (side: string, position: "front" | "back" | "beforeCut" | "afterCut") => {
    const found = rackCap(side, position);
    const sideNum = position === "front" ? (isLeft(side) ? 2 : 1) : position === "back" ? (isLeft(side) ? 4 : 3) : null;
    const sideCap = sideNum ? find("side_cap", sideNum) : undefined;
    if (!found && !sideCap) return null;
    const fromBelow = position === "front" || position === "afterCut";
    const cap = found ? capTile(found.cap, fromBelow, "relative w-full", "", found.label)
      : <span className="w-full rounded-lg border border-dashed border-edge bg-shade" />;
    // The side cap is slim and stands round the corner, on the walkway side.
    const edge = sideCap && capTile(sideCap, fromBelow, `absolute inset-y-0 w-[30px] ${isLeft(side) ? "left-full ml-1" : "right-full mr-1"}`,
      "flex-col !gap-0 !text-[16px]", aisle.label, <><span>SC</span><span>{sideCap.num}</span></>);
    return <div className="relative flex h-full">{cap}{edge}</div>;
  };

  // The bays of one side, with the back of the rack behind them, away from the walkway.
  const section = (side: (typeof cols)[number]["side"], bays: number[], first: boolean, last: boolean) => {
    const back = side === "run" ? undefined : behind[side as "odd" | "even"];
    return (
      <div className={`flex min-h-0 py-0.5 ${isLeft(side) ? "flex-row-reverse" : ""} ${last ? "flex-1" : "flex-none"}`}
        style={last ? undefined : { height: px(FEET.bay * bays.length) }}>
        <div className="flex flex-none flex-col-reverse gap-1" style={{ width: px(FEET.depth) }}>{run(bays, { front: first && gap(side) <= 0 && !!find("side_cap", isLeft(side) ? 2 : 1), back: last && !!find("side_cap", isLeft(side) ? 4 : 3) })}</div>
        {back && (
          <div className="flex flex-1 items-center justify-center rounded-md bg-shade">
            <span className="whitespace-nowrap text-[11px] font-semibold text-muted [writing-mode:vertical-rl]">Aisle {back} side</span>
          </div>
        )}
      </div>
    );
  };
  const walkThrough = <p className="flex flex-1 items-center justify-center border-y-2 border-dashed border-muted bg-shade text-xs font-bold text-muted">Walk-through</p>;

  return (
    <div className="card !gap-3">
      {/* Narrow racks at the edges leave the walkway wide. */}
      <div className={`flex text-sm font-bold ${cols.length === 2 ? "justify-between" : "justify-center"}`}>
        {cols.map((c) => <span key={c.title} className="w-28 text-center">{c.title}</span>)}
      </div>
      <div className={`grid py-4 ${cols.length === 2 ? "grid-cols-[7rem_7rem] justify-between" : "grid-cols-[7rem] justify-center"}`}
        style={{ height: `calc(${px(feet)}px + 2rem)` }}>
        {cols.map((c) => (
          <div key={c.side} className="flex min-h-0 flex-col-reverse">
            {indentOf(aisle, c.side) > 0 && (
              <div className="flex flex-none items-center justify-center pt-1 text-sm font-semibold text-muted" style={{ height: px(FEET.bay * indentOf(aisle, c.side)) }}>{floor}</div>
            )}
            <div className="flex-none" style={{ height: px(FEET.cap) }}>{capRow(c.side, "front")}</div>
            {gap(c.side) > 0 && (
              <div className={`flex-none py-0.5 ${isLeft(c.side) ? "self-end" : ""}`} style={{ height: px(FEET.bay * gap(c.side)), width: px(FEET.depth) }}>
                {spaceOf(aisle, c.side) && <span className="flex size-full items-center justify-center rounded-lg border border-edge bg-shade font-display text-[18px] font-bold [writing-mode:vertical-rl]">{spaceOf(aisle, c.side)}</span>}
              </div>
            )}
            {c.sections.map((bays, i) => (
              <Fragment key={i}>
                {i > 0 && (
                  <div className="flex flex-none flex-col-reverse" style={{ height: px(CUT_FEET) }}>
                    <div style={{ height: px(FEET.cap) }}>{capRow(c.side, "beforeCut")}</div>
                    {walkThrough}
                    <div style={{ height: px(FEET.cap) }}>{capRow(c.side, "afterCut")}</div>
                  </div>
                )}
                {section(c.side, bays, i === 0, i === c.sections.length - 1)}
              </Fragment>
            ))}
            <div className="flex-none" style={{ height: px(FEET.cap) }}>{capRow(c.side, "back")}</div>
          </div>
        ))}
      </div>
      <p className="text-center text-sm font-bold">▲ Front of aisle</p>
    </div>
  );
}
