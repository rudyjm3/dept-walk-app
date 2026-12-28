import { Link } from "@/components/Link";
import { Fragment } from "react";
import { CUT_FEET, FEET, rackCaps, rackFeet, sectionFeet, type Block, type MapAisle, type Row } from "@/lib/dept-map";
import { fixtureConflicts, textOn, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { byPost } from "@/lib/posts";
import { spotCode, type Spot } from "@/lib/spots";
import { spotTone, type MapFlag } from "@/lib/spot-tone";

type Props = {
  blocks: Block[];
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: MapFlag[];
  /** "Walked, 3 open" for each aisle. */
  status: Record<string, string>;
  mappedColor: string;
};

/** The least a foot of store is drawn at. A wider screen stretches the whole map to fill it. */
const PX = 7.9;

/** The whole department at once. It fits a tablet held upright, and scrolls sideways on a phone. */
export function DepartmentMap({ blocks, strips, stacks, types, flags, status, mappedColor }: Props) {
  const ring = (place: string) => (flags.some((f) => f.place === place) ? "0 0 0 2px #c0271f" : undefined);
  const stripDot = (s: Strip) => {
    const bg = s.mapped ? mappedColor : "#ffffff";
    return (
      <Link key={s.id} href={`/fixtures/strip/${s.id}`} aria-label="Clip strip" className="flex size-[18px] flex-none items-center justify-center rounded-full border-2 text-[8px] font-bold leading-none"
        style={{ background: bg, color: textOn(bg), borderColor: s.mapped ? mappedColor : "#48607a", boxShadow: ring(`strip:${s.id}`) }}>CS</Link>
    );
  };
  const stackSquare = (s: Stack) => {
    const bg = types.find((t) => t.id === s.type_id)?.color ?? "#ffffff";
    return (
      <Link key={s.id} href={`/fixtures/stack/${s.id}`} aria-label="Wing stack" className="flex size-[18px] flex-none items-center justify-center rounded-sm border-2 text-[8px] font-bold leading-none"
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
    const stack = stacks.find((s) => s.spot_id === spot.id);
    // Items from another department carry its number.
    const warn = fixtureConflicts(mine, stacks.filter((s) => s.spot_id === spot.id));
    const others = [...new Set([...mine.map((s) => s.other_department), ...(stack?.wing_stack_skus.map((k) => k.other_department) ?? [])].filter(Boolean))];
    return (
      <Link key={spot.id} href={`/bays/${spot.id}`}
        aria-label={`${spotCode(aisle.label, spot.kind, spot.num)}${open ? `, ${open} open` : ""}${mine.length ? `, ${mine.length} clip strips` : ""}${stack ? ", wing stack" : ""}`}
        className={`relative flex ${size} flex-col items-center justify-center gap-0.5 border font-display text-[16px] font-semibold leading-none ${tone} ${className}`}>
        <span className={`flex items-center gap-1 ${spot.kind === "end_cap" ? "flex-col" : ""}`}>
          {text}
          {open > 0 && <span className={`rounded-sm px-1 font-sans text-[11px] font-bold leading-4 ${count} ${spot.kind === "side_cap" ? "absolute -right-1.5 -top-1.5" : ""}`}>{open}</span>}
        </span>
        {others.length > 0 && <span className="rounded px-0.5 text-[10px] font-bold leading-3" style={{ background: "#12283d", color: textOn("#12283d") }} aria-hidden>{others.join(" ")}</span>}
        {warn.length > 0 && <span role="img" aria-label={warn.join(". ")} className="absolute -left-1 -top-1 rounded bg-danger px-1 text-[10px] leading-3 text-white">!</span>}
      </Link>
    );
  };

  // A run of bays with their clip strips and wing stacks on the posts. The walkway is above
  // an odd side and below an even one, and the left post is to the screen right or left to match.
  const bayRun = (nums: number[], r: Row) => {
    const up = r.side !== "even";
    const onRight = (post: Strip["post"]) => up === (post === "left");
    const spots = nums.flatMap((num) => r.aisle.spots.find((s) => s.kind === "bay" && s.num === num) ?? []);
    const ours = spots.map((s) => s.num);
    const id = (num: number) => spots.find((s) => s.num === num)!.id;
    const stripPosts = byPost(ours, (n) => strips.filter((s) => s.spot_id === id(n)), (_, s) => onRight(s.post));
    const stackPosts = byPost(ours, (n) => stacks.filter((s) => s.spot_id === id(n)), (_, s) => onRight(s.side));
    // Everything on one post sits side by side, centred on it.
    const onPost = (n: number, edge: string) => (
      <>
        {stripPosts[n].length > 0 && (
          <div className={`absolute z-10 flex gap-px ${edge} ${up ? "top-0.5" : "bottom-0.5"}`}>{stripPosts[n].map((x) => stripDot(x.item))}</div>
        )}
        {stackPosts[n].length > 0 && (
          <div className={`absolute z-20 flex gap-px ${edge} ${up ? "-top-5" : "-bottom-5"}`}>{stackPosts[n].map((x) => stackSquare(x.item))}</div>
        )}
      </>
    );
    return spots.map((spot, i) => (
      <div key={spot.id} className="relative flex min-w-0 flex-1 basis-0">
        {tile(spot, r.aisle, "w-full", String(spot.num), "min-h-11")}
        {onPost(i, "-left-0.5 -translate-x-1/2")}
        {i === spots.length - 1 && onPost(i + 1, "-right-0.5 translate-x-1/2")}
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
  const wide = (feet: number) => ({ width: `${(feet / length) * 100}%` });
  const end = (cap: Spot | undefined, b: Extract<Block, { type: "rack" }>, at: "front" | "back") => {
    const face = at === "front" ? "left" : "right";
    return (
      <div className="relative flex flex-none" style={wide(FEET.cap)}>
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
      <div key={i} className="flex items-stretch" aria-label={`Rack ${b.label}`} role="group">
        {end(ends.front, b, "front")}
        {Array.from({ length: sections }, (_, n) => (
          <Fragment key={n}>
            {n > 0 && (
              <div className="flex flex-none items-stretch" style={wide(CUT_FEET)}>
                {cutCap(ends.beforeCut, "right")}
                <div className="flex-1 border-x-2 border-dashed border-[#9db4c9]"><span className="sr-only">Walk-through</span></div>
                {cutCap(ends.afterCut, "left")}
              </div>
            )}
            <div className={`flex min-w-0 flex-col gap-0.5 px-0.5 ${n === sections - 1 ? "flex-1" : "flex-none"}`}
              style={n === sections - 1 ? undefined : wide(sectionFeet(b, n))}>
              {b.rows.map((r) => (
                <div key={`${r.aisle.id}:${r.side}`} className="flex flex-1 items-stretch gap-0.5">
                  {bayRun(r.sections[n] ?? [], r)}
                </div>
              ))}
            </div>
          </Fragment>
        ))}
        {end(ends.back, b, "back")}
      </div>
    );
  };

  const key = [["bg-amber", "Open item"], ["bg-danger", "Safety"], ["rounded-full border-2 border-muted", "Clip strip"], ["border-2 border-muted", "Wing stack"], ["bg-ink", "End cap"], ["border-[1.5px] border-ink bg-white", "Side cap"]];
  return (
    <>
      <p className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-[15px]">
        {key.map(([look, name]) => <span key={name} className="flex items-center gap-1.5"><span className={`size-3 ${look}`} />{name}</span>)}
      </p>
      <div className="relative -mx-3 overflow-x-auto px-3 pb-3 pt-1">
        <div className="flex flex-col gap-1" style={{ minWidth: length * PX }}>
          {blocks.map((b, i) => b.type === "walkway" ? (
            <div key={i} className="flex h-[54px] items-center gap-3 text-[15px]" style={{ paddingInline: `calc(${(FEET.cap / length) * 100}% + 12px)` }}>
              <Link href={`/aisles/${b.aisle.id}`} className="press flex min-h-11 items-center font-display text-[22px] font-bold">Aisle {b.aisle.label}</Link>
              <span className="flex-1 border-t-2 border-dashed border-[#9db4c9]" />
              <span className="font-semibold">{status[b.aisle.id]}</span>
            </div>
          ) : rack(b, i))}
        </div>
      </div>
    </>
  );
}
