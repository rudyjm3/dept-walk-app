import Link from "next/link";
import { Fragment } from "react";
import { fixtureConflicts, stripLabel, type Flag, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { columns, type AisleShape } from "@/lib/layout";
import { CUT_FEET, FEET } from "@/lib/dept-map";
import { byPost } from "@/lib/posts";
import { spotCode, type Spot } from "@/lib/spots";
import { StackMark, StripMark } from "./Marks";

type Props = {
  aisle: AisleShape & { label: string };
  spots: Spot[];
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: Pick<Flag, "spot_id" | "place">[];
  mappedColor: string;
  nextRack: { label: string; caps: Spot[] } | null;
  /** How long every aisle of the department is, in feet, so each one's map is the same length. */
  feet: number;
  /** The aisles backing onto each side. */
  behind: Partial<Record<"odd" | "even", string>>;
};

/** Screen pixels to a foot of store. */
const PX = 14;
const px = (feet: number) => feet * PX;

/**
 * Drawn to scale, as you walk it: bay 1 is at the bottom, odd bays on the right. A bay is 8 ft
 * along the aisle and 4 ft deep; an end cap is 4 ft deep and spans its whole 8 ft rack.
 */
export function AisleMap({ aisle, spots, strips, stacks, types, flags, mappedColor, nextRack, feet, behind }: Props) {
  const find = (kind: Spot["kind"], num: number) => spots.find((s) => s.kind === kind && s.num === num);
  const flagged = (place: string) => flags.some((f) => f.place === place);
  const count = (id: string) => flags.filter((f) => f.spot_id === id).length;

  const tile = (spot: Spot, className: string, label = aisle.label, text?: string) => {
    // Another department's bay: kept for orientation, not ours to open.
    if (spot.other_department) {
      return (
        <div key={spot.id} role="img" aria-label={`${spotCode(label, spot.kind, spot.num)}, belongs to ${spot.other_department}`}
          className="flex h-full min-w-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed border-[#9aa3ab] bg-[#e6e8e3] text-center text-[13px] font-bold leading-tight text-[#4f5b66]">
          {text ?? spotCode(label, spot.kind, spot.num)}
          <span className="text-[10px] font-semibold">{spot.other_department}</span>
        </div>
      );
    }
    const n = count(spot.id);
    const warn = fixtureConflicts(strips.filter((s) => s.spot_id === spot.id), stacks.filter((s) => s.spot_id === spot.id));
    return (
      <Link key={spot.id} href={`/bays/${spot.id}`} aria-label={spotCode(label, spot.kind, spot.num)}
        className={`flex h-full min-w-0 items-center justify-center gap-1 rounded-lg border text-[13px] font-bold ${n ? "!border-2 !border-[#9a3412]" : "border-[#d9ddd6]"} ${className}`}>
        {text ?? spotCode(label, spot.kind, spot.num)}
        {n > 0 && <span className="rounded bg-[#9a3412] px-1 text-[10px] text-white">{n}</span>}
        {warn.length > 0 && <span role="img" aria-label={warn.join(". ")} className="rounded bg-[#b91c1c] px-1 text-[10px] text-white">!</span>}
      </Link>
    );
  };

  const stripLink = (s: Strip, className = "", size = 28) => (
    <Link key={s.id} href={`/fixtures/strip/${s.id}`} aria-label={`Clip strip ${stripLabel(s)}`} className={className}>
      <StripMark strip={s} color={mappedColor} flagged={flagged(`strip:${s.id}`)} size={size} />
    </Link>
  );
  const stackLink = (stack: Stack, size: number) => (
    <Link key={stack.id} href={`/fixtures/stack/${stack.id}`} aria-label="Wing stack" className="flex">
      <StackMark size={size} type={types.find((t) => t.id === stack.type_id)} code={stack.map_code}
        department={stack.wing_stack_skus.find((k) => k.other_department)?.other_department ?? ""}
        flagged={flagged(`stack:${stack.id}`)} />
    </Link>
  );
  const stacksOn = (spot?: Spot) => stacks.filter((s) => s.spot_id === spot?.id);

  // Facing a bay, its left post is toward higher numbers on the odd side and lower on the even side.
  const up = (num: number, post: Strip["post"]) => (num % 2 === 1 || aisle.layout === "one_run") === (post === "left");

  // One unbroken run of bays, first bay at the bottom.
  const run = (section: number[]) => {
    const nums = section.filter((n) => find("bay", n));
    const posts = byPost(nums, (n) => stacksOn(find("bay", n)), (n, s) => up(n, s.side));
    return nums.map((num, i) => {
      const spot = find("bay", num)!;
      const mine = strips.filter((s) => s.spot_id === spot.id);
      const side = num % 2 === 0 && aisle.layout === "odd_even" ? "right-1" : "left-1";
      // A wing stack stands on the sales floor, out from the bay on the walkway side.
      const floor = side === "right-1" ? "left-full ml-1" : "right-full mr-1";
      // Stacks on the same post stand side by side, out into the walkway.
      const row = (items: (typeof posts)[number], top: boolean) => {
        if (!items.length) return null;
        // Stacks from both bays on a post sit in the gap between them.
        const between = items.some((x) => x.bay !== items[0].bay);
        const at = between ? (top ? "-top-0.5 -translate-y-1/2" : "-bottom-0.5 translate-y-1/2") : (top ? "-top-4" : "-bottom-4");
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
          {tile(spot, "flex-col bg-white")}
          {mine.map((s) => stripLink(s, `absolute z-10 ${side} ${up(num, s.post) ? "-top-1.5" : "-bottom-1.5"}`))}
          {row(below, false)}
          {row(above, true)}
        </div>
      );
    });
  };

  // Caps carry their markers along the face you stand at. Front caps (and the one past a
  // walk-through) are faced from below, so their left post is on the screen left; others mirror.
  const hung = (spot: Spot) => strips.some((s) => s.spot_id === spot.id) || stacks.some((s) => s.spot_id === spot.id);
  const capTile = (spot: Spot, fromBelow: boolean, width: string, className: string, label?: string, text?: string) => {
    const group = (post: Strip["post"]) => (
      <span className="flex gap-0.5">
        {strips.filter((s) => s.spot_id === spot.id && s.post === post).map((s) => stripLink(s, "flex items-center", 24))}
        {stacksOn(spot).filter((s) => s.side === post).map((s) => stackLink(s, 26))}
      </span>
    );
    return (
      <div key={spot.id} className={`relative min-w-0 ${width}`}>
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
    const cap = found ? capTile(found.cap, fromBelow, "flex-1", "bg-[#17212b] text-white !border-[#17212b]", found.label) : <span className="flex-1" />;
    const edge = sideCap ? capTile(sideCap, fromBelow, "w-9 flex-none", "bg-white !text-xs", aisle.label, `SC${sideCap.num}`) : null;
    return <div className="flex h-full gap-1">{isLeft(side) ? <>{cap}{edge}</> : <>{edge}{cap}</>}</div>;
  };

  // The bays of one side, with the back of the rack behind them, away from the walkway.
  const section = (side: string, bays: number[], last: boolean) => {
    const back = side === "run" ? undefined : behind[side as "odd" | "even"];
    return (
      <div className={`flex min-h-0 py-0.5 ${isLeft(side) ? "flex-row-reverse" : ""} ${last ? "flex-1" : "flex-none"}`}
        style={last ? undefined : { height: px(FEET.bay * bays.length) }}>
        <div className="flex flex-none flex-col-reverse gap-1" style={{ width: px(FEET.depth) }}>{run(bays)}</div>
        {back && (
          <div className="flex flex-1 items-center justify-center rounded-md bg-[#eceee9]">
            <span className="whitespace-nowrap text-[11px] font-semibold text-[#4f5b66] [writing-mode:vertical-rl]">Aisle {back} side</span>
          </div>
        )}
      </div>
    );
  };
  const walkThrough = <p className="flex flex-1 items-center justify-center border-y-2 border-dashed border-[#4f5b66] bg-[#e6e8e3] text-xs font-bold text-[#4f5b66]">Walk-through</p>;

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
            <div className="flex-none" style={{ height: px(FEET.cap) }}>{capRow(c.side, "front")}</div>
            {c.sections.map((bays, i) => (
              <Fragment key={i}>
                {i > 0 && (
                  <div className="flex flex-none flex-col-reverse" style={{ height: px(CUT_FEET) }}>
                    <div style={{ height: px(FEET.cap) }}>{capRow(c.side, "beforeCut")}</div>
                    {walkThrough}
                    <div style={{ height: px(FEET.cap) }}>{capRow(c.side, "afterCut")}</div>
                  </div>
                )}
                {section(c.side, bays, i === c.sections.length - 1)}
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
