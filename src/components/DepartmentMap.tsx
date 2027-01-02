import { Link } from "@/components/Link";
import { Fragment } from "react";
import { CUT_FEET, FEET, rackCaps, rackFeet, sectionFeet, type Block, type MapAisle, type Row } from "@/lib/dept-map";
import { fixtureConflicts, stripSkus, stripType, textOn, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { byPost } from "@/lib/posts";
import { spotCode, type Spot } from "@/lib/spots";
import { spotTone, type MapFlag } from "@/lib/spot-tone";
import { EDIT_HREFS, type MapHrefs } from "./AisleMap";
import { CapTag } from "./CapTag";
import { PaintDesk } from "./PaintDesk";

type Props = {
  blocks: Block[];
  /** The paint desk, if the department has one. It stands in front of the racks that start back. */
  desk?: { id: string; spots: Spot[] };
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: MapFlag[];
  /** "Walked, 3 open" for each aisle. */
  status: Record<string, string>;
  /** For an associate: taps only look, their main aisle is filled in and the ones they support are outlined. The supervisor's map has none. */
  view?: { hrefs: MapHrefs; aisle: (id: string) => string; mine: string[]; support: string[] };
};

/** Feet in front of the desk for what stands there, and behind it for the way through to the racks. */
const DESK_FEET = { stacks: 2.8, walkway: 5.5 };

/** The least a foot of store is drawn at. A wider screen stretches the whole map to fill it. */
const PX = 7.9;

/** The whole department at once. It fills the screen, and scrolls sideways where the screen is narrower than the store at PX a foot. */
export function DepartmentMap({ blocks, desk, strips, stacks, types, flags, status, view }: Props) {
  const hrefs = view?.hrefs ?? EDIT_HREFS;
  const aisleHref = view?.aisle ?? ((id: string) => `/aisles/${id}`);
  const theirs = (aisle?: string) => !!aisle && !!view?.mine.includes(aisle);
  /** How a bay with nothing open shows that it is theirs, or one they support. */
  const yours = (aisle: string) => (theirs(aisle) ? "border-brand bg-brand text-white" : view?.support.includes(aisle) ? "!border-2 border-brand bg-white text-brand" : "");
  const ring = (place: string) => (flags.some((f) => f.place === place) ? "0 0 0 2px #c0271f" : undefined);
  const stripDot = (s: Strip) => {
    const bg = stripType(s, types)?.color ?? "#ffffff";
    return (
      <Link key={s.id} href={hrefs.strip(s.id, s.spot_id)} scroll={false} aria-label="Clip strip" className="flex size-[18px] flex-none items-center justify-center rounded-full border-2 text-[8px] font-bold leading-none"
        style={{ background: bg, color: textOn(bg), borderColor: bg === "#ffffff" ? "#48607a" : bg, boxShadow: ring(`strip:${s.id}`) }}>CS</Link>
    );
  };
  const stackSquare = (s: Stack) => {
    const bg = types.find((t) => t.id === s.type_id)?.color ?? "#ffffff";
    return (
      <Link key={s.id} href={hrefs.stack(s.id, s.spot_id)} scroll={false} aria-label="Wing stack" className="flex size-[18px] flex-none items-center justify-center rounded-sm border-2 text-[8px] font-bold leading-none"
        style={{ background: bg, color: textOn(bg), borderColor: bg === "#ffffff" ? "#48607a" : bg, boxShadow: ring(`stack:${s.id}`) }}>WS</Link>
    );
  };
  const hung = (spot?: Spot) => !!spot && (strips.some((s) => s.spot_id === spot.id) || stacks.some((s) => s.spot_id === spot.id));

  /** The box itself. Clip strips and wing stacks are drawn over it by bayRun and capTile. */
  const tile = (spot: Spot, aisle: MapAisle, className: string, text: string, size = "min-h-14 flex-none") => {
    // Another department's bay: kept for orientation, not ours to open.
    if (spot.other_department) {
      const width = className.match(/\bw-(\d+|full)\b/)?.[0] ?? "";
      return (
        <div key={spot.id} role="img" aria-label={`${spotCode(aisle.label, spot.kind, spot.num)}, belongs to ${spot.other_department}`}
          className={`flex ${size} ${width} flex-col items-center justify-center overflow-hidden border border-dashed border-edge bg-shade font-display text-[15px] font-bold leading-none text-muted`}>
          <span>{text}</span>
          <span className="max-w-full break-words px-0.5 text-center text-[8px] font-semibold leading-[10px]">{spot.other_department}</span>
        </div>
      );
    }
    const { open, tile: tone, count } = spotTone(flags, spot);
    const mine = strips.filter((s) => s.spot_id === spot.id);
    const standing = stacks.filter((s) => s.spot_id === spot.id);
    // Items from another department carry its number.
    const warn = fixtureConflicts(mine, standing);
    const others = [...new Set([...mine.flatMap(stripSkus), ...standing.flatMap((s) => s.wing_stack_skus)].map((k) => k.other_department).filter(Boolean))];
    return (
      <Link key={spot.id} href={hrefs.bay(spot.id)}
        aria-label={`${spotCode(aisle.label, spot.kind, spot.num)}${spot.cap_number ? `, EC number ${spot.cap_number}` : ""}${open ? `, ${open} open` : ""}${mine.length ? `, ${mine.length} clip strips` : ""}${standing.length ? ", wing stack" : ""}`}
        className={`relative flex ${size} flex-col items-center justify-center gap-0.5 border font-display text-[16px] font-semibold leading-none ${(!open && spot.kind === "bay" && yours(aisle.id)) || tone} ${className}`}>
        <span className={`flex items-center gap-1 ${spot.kind === "end_cap" ? "flex-col" : ""}`}>
          {text}
          <CapTag number={spot.cap_number} />
          {open > 0 && <span className={`rounded-sm px-1 font-sans text-[11px] font-bold leading-4 ${count} ${spot.kind === "side_cap" ? "absolute -right-1.5 -top-1.5" : ""}`}>{open}</span>}
        </span>
        {others.length > 0 && <span className="rounded px-0.5 text-[10px] font-bold leading-3" style={{ background: "#12283d", color: textOn("#12283d") }} aria-hidden>{others.join(" ")}</span>}
        {warn.length > 0 && <span role="img" aria-label={warn.join(". ")} className="absolute -left-1 -top-1 rounded bg-danger px-1 text-[10px] leading-3 text-white">!</span>}
      </Link>
    );
  };

  // A run of bays with their clip strips and wing stacks on the posts. The walkway is above
  // an odd side and below an even one, and the left post is to the screen right or left to match.
  const bayRun = (nums: number[], r: Row, n: number) => {
    const up = r.side !== "even";
    const onRight = (post: Strip["post"]) => up === (post === "left");
    const spots = nums.flatMap((num) => r.aisle.spots.find((s) => s.kind === "bay" && s.num === num) ?? []);
    const ours = spots.map((s) => s.num);
    const id = (num: number) => spots.find((s) => s.num === num)!.id;
    const stripPosts = byPost(ours, (n) => strips.filter((s) => s.spot_id === id(n)), (_, s) => onRight(s.post));
    const stackPosts = byPost(ours, (n) => stacks.filter((s) => s.spot_id === id(n)), (_, s) => onRight(s.side));
    // Everything on one post sits side by side, centred on it.
    // Beside a side cap a wing stack stands just inside the last bay, so it does not cover the cap's number.
    const atFront = !!r.front && n === 0 && !r.gap;
    const atBack = !!r.back && n === r.sections.length - 1;
    const onPost = (n: number, edge: string, stackEdge = edge) => (
      <>
        {stripPosts[n].length > 0 && (
          <div className={`absolute z-10 flex gap-px ${edge} ${up ? "top-0.5" : "bottom-0.5"}`}>{stripPosts[n].map((x) => stripDot(x.item))}</div>
        )}
        {stackPosts[n].length > 0 && (
          <div className={`absolute z-20 flex gap-px ${stackEdge} ${up ? "-top-5" : "-bottom-5"}`}>{stackPosts[n].map((x) => stackSquare(x.item))}</div>
        )}
      </>
    );
    return spots.map((spot, i) => (
      <div key={spot.id} className="relative flex min-w-0 flex-1 basis-0">
        {tile(spot, r.aisle, "w-full", String(spot.num), "min-h-11")}
        {onPost(i, "-left-0.5 -translate-x-1/2", i === 0 && atFront ? "left-0.5" : undefined)}
        {i === spots.length - 1 && onPost(i + 1, "-right-0.5 translate-x-1/2", atBack ? "right-0.5" : undefined)}
      </div>
    ));
  };

  // A cap's markers sit on the face you stand at: the left of a front cap, the right of a
  // back one. Looking at that face, its left post is up or down the screen to match.
  const capTile = (spot: Spot, aisle: MapAisle, face: "left" | "right", wrap: string, className: string, text: string, size: string) => {
    const group = (post: Strip["post"]) => (
      <span className="flex flex-col gap-px">
        {strips.filter((s) => s.spot_id === spot.id && s.post === post).map(stripDot)}
        {stacks.filter((s) => s.spot_id === spot.id && s.side === post).map(stackSquare)}
      </span>
    );
    return (
      <div key={spot.id} className={`relative flex flex-col ${wrap}`}>
        {tile(spot, aisle, className, text, size)}
        {hung(spot) && (
          <div className={`absolute inset-y-0 z-10 flex flex-col justify-between ${face === "left" ? "-left-2.5" : "-right-2.5"}`}>
            {group(face === "left" ? "left" : "right")}
            {group(face === "left" ? "right" : "left")}
          </div>
        )}
      </div>
    );
  };

  // An end of a rack: the end cap across both rows, and a slim side cap round each corner, out in its walkway.
  const length = rackFeet(blocks);
  const wide = (feet: number, of = length) => ({ width: `${(feet / of) * 100}%` });
  /** Inside a rack that starts back, a width is a share of what is left of the length. */
  const own = (b: Extract<Block, { type: "rack" }>) => length - b.indent * FEET.bay;
  const end = (cap: Spot | undefined, b: Extract<Block, { type: "rack" }>, at: "front" | "back") => {
    const face = at === "front" ? "left" : "right";
    return (
      <div className="relative flex flex-none" style={wide(FEET.cap, own(b))}>
        {cap ? capTile(cap, b.caps!, face, "w-full", "w-full", `EC${cap.num}`, "flex-1")
          : <span className="w-full border border-dashed border-edge bg-shade" />}
        {b.rows.map((r) => {
          const side = r[at];
          return side && (
            <div key={side.id} className={`absolute inset-x-0 z-10 flex h-6 ${r.side === "even" ? "top-full mt-0.5" : "bottom-full mb-0.5"}`}>
              {capTile(side, r.aisle, face, "w-full", "w-full", `SC${side.num}`, "h-6 flex-none")}
            </div>
          );
        })}
      </div>
    );
  };

  // The rows are drawn section by section, so a walk-through cuts the whole rack once.
  const rack = (b: Extract<Block, { type: "rack" }>, i: number) => {
    const ends = rackCaps(b.caps);
    const sections = Math.max(...b.rows.map((r) => r.sections.length));
    const cutCap = (cap: Spot | undefined, face: "left" | "right") => (
      <div className="flex flex-none" style={{ width: `${(FEET.cap / CUT_FEET) * 100}%` }}>
        {cap && capTile(cap, b.caps!, face, "w-full", "w-full", `EC${cap.num}`, "flex-1")}
      </div>
    );
    return (
      <div key={i} className="flex items-stretch" style={b.indent ? { marginLeft: wide(b.indent * FEET.bay).width } : undefined} aria-label={`Rack ${b.label}`} role="group">
        {end(ends.front, b, "front")}
        {Array.from({ length: sections }, (_, n) => (
          <Fragment key={n}>
            {n > 0 && (
              <div className="flex flex-none items-stretch" style={wide(CUT_FEET, own(b))}>
                {cutCap(ends.beforeCut, "right")}
                <div className="flex-1 border-x-2 border-dashed border-[#9db4c9]"><span className="sr-only">Walk-through</span></div>
                {cutCap(ends.afterCut, "left")}
              </div>
            )}
            <div className={`flex min-w-0 flex-col gap-0.5 px-0.5 ${n === sections - 1 ? "flex-1" : "flex-none"}`}
              style={n === sections - 1 ? undefined : wide(sectionFeet(b, n), own(b))}>
              {b.rows.map((r) => (
                <div key={`${r.aisle.id}:${r.side}`} className="flex flex-1 items-stretch gap-0.5">
                  {n === 0 && r.gap > 0 && (
                    <span style={{ flexGrow: r.gap }} className={`flex min-h-11 basis-0 items-center justify-center font-display text-[16px] font-semibold leading-none text-ink ${r.space ? "border border-edge bg-shade" : ""}`}>{r.space}</span>
                  )}
                  {bayRun(r.sections[n] ?? [], r, n)}
                </div>
              ))}
            </div>
          </Fragment>
        ))}
        {end(ends.back, b, "back")}
      </div>
    );
  };

  // The racks that start back leave the floor in front of them for the desk.
  const set = blocks.map((b) => b.type === "rack" && b.indent > 0);
  const first = Math.max(0, set.indexOf(true));
  const [before, around, after] = [blocks.slice(0, first), blocks.slice(first, set.lastIndexOf(true) + 1), blocks.slice(set.includes(true) ? set.lastIndexOf(true) + 1 : 0)];
  const back = Math.min(...around.flatMap((b) => (b.type === "rack" ? [b.indent] : [])));
  // It needs two racks behind it and three clear bays in front of all of them; until then it is drawn below the aisles.
  const fits = back >= 3 && around.filter((b) => b.type === "rack").length > 1;
  const block = (b: Block, i: number) => {
    if (b.type === "rack") return rack(b, i);
    // The aisle's name goes past whatever stands in front of the racks either side.
    const beside = Math.max(0, ...[blocks[i - 1], blocks[i + 1]].map((n) => (n?.type === "rack" ? n.indent : 0)));
    return (
      <div key={i} className="flex h-[54px] items-center gap-3 text-[15px]" style={{ paddingRight: `calc(${wide(FEET.cap).width} + 12px)`, paddingLeft: `calc(${wide(FEET.cap + beside * FEET.bay).width} + 12px)` }}>
        {/* An associate reads the line under the name, where it shows without scrolling on a phone. */}
        <Link href={aisleHref(b.aisle.id)} className="press flex min-h-11 flex-col justify-center font-display text-[22px] font-bold leading-6">
          Aisle {b.aisle.label}
          {view && <span className="font-sans text-[13px] font-semibold leading-4">{status[b.aisle.id]}</span>}
        </Link>
        <span className="flex-1 border-t-2 border-dashed border-[#9db4c9]" />
        {!view && <span className="font-semibold">{status[b.aisle.id]}</span>}
      </div>
    );
  };

  const key = [...(view ? [["bg-brand", "Your aisle"], ["border-2 border-brand", "You support"]] : []), ["bg-amber", "Open item"], ["bg-danger", "Safety"], ["rounded-full border-2 border-muted", "Clip strip"], ["border-2 border-muted", "Wing stack"], ["bg-ink", "End cap"], ["border-[1.5px] border-ink bg-white", "Side cap"],
    ...(desk ? [["!h-[18px] border-2 border-muted", "Stack-out"]] : [])];
  return (
    <>
      <p className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-[15px]">
        {desk && <Link href={aisleHref(desk.id)} className="font-semibold text-brand">Paint desk: {status[desk.id]}</Link>}
        {key.map(([look, name]) => <span key={name} className="flex items-center gap-1.5"><span className={`size-3 ${look}`} />{name}</span>)}
      </p>
      <div className="relative -mx-3 overflow-x-auto px-3 pb-3 pt-1">
        <div className="flex flex-col gap-1" style={{ minWidth: length * PX }}>
          {before.map(block)}
          {around.length > 0 && (
            <div className="relative flex flex-col gap-1">
              {around.map((b, i) => block(b, i + first))}
              {desk && fits && (
                <div role="group" aria-label="Paint desk" className="absolute inset-y-0" style={{ left: wide(DESK_FEET.stacks).width, ...wide(back * FEET.bay - DESK_FEET.stacks - DESK_FEET.walkway) }}>
                  <PaintDesk spots={desk.spots} stacks={stacks} types={types} flags={flags} hrefs={hrefs} mine={theirs(desk.id)} />
                </div>
              )}
            </div>
          )}
          {after.map((b, i) => block(b, i + first + around.length))}
          {desk && !fits && (
            <div className="relative ml-7 mb-6 mt-4 h-[242px] w-[130px]"><PaintDesk spots={desk.spots} stacks={stacks} types={types} flags={flags} hrefs={hrefs} mine={theirs(desk.id)} /></div>
          )}
        </div>
      </div>
    </>
  );
}
