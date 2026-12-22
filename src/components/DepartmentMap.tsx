import Link from "next/link";
import { Fragment } from "react";
import { CUT_FEET, FEET, rackCaps, rackFeet, sectionFeet, type Block, type MapAisle, type Row } from "@/lib/dept-map";
import { fixtureConflicts, textOn, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { byPost } from "@/lib/posts";
import { spotCode, type Spot } from "@/lib/spots";

type Props = {
  blocks: Block[];
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: { spot_id: string; place: string }[];
  mappedColor: string;
};

/** Screen pixels to a foot of store. */
const PX = 12;

/** The whole department at once, laid out for a tablet. */
export function DepartmentMap({ blocks, strips, stacks, types, flags, mappedColor }: Props) {
  const ring = (place: string) => (flags.some((f) => f.place === place) ? "0 0 0 2px #b91c1c" : undefined);
  const stripDot = (s: Strip) => {
    const bg = s.mapped ? mappedColor : "#ffffff";
    return (
      <Link key={s.id} href={`/fixtures/strip/${s.id}`} aria-label="Clip strip" className="flex size-[18px] flex-none items-center justify-center rounded-full border-2 text-[8px] font-bold leading-none"
        style={{ background: bg, color: textOn(bg), borderColor: s.mapped ? mappedColor : "#4f5b66", boxShadow: ring(`strip:${s.id}`) }}>CS</Link>
    );
  };
  const stackSquare = (s: Stack) => {
    const bg = types.find((t) => t.id === s.type_id)?.color ?? "#ffffff";
    return (
      <Link key={s.id} href={`/fixtures/stack/${s.id}`} aria-label="Wing stack" className="flex size-[18px] flex-none items-center justify-center rounded-sm border-2 text-[8px] font-bold leading-none"
        style={{ background: bg, color: textOn(bg), borderColor: bg === "#ffffff" ? "#4f5b66" : bg, boxShadow: ring(`stack:${s.id}`) }}>WS</Link>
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
          className={`flex ${size} ${width} flex-col items-center justify-center overflow-hidden rounded-md border border-dashed border-[#9aa3ab] bg-[#e6e8e3] text-xs font-bold text-[#4f5b66]`}>
          <span>{text}</span>
          <span className="max-w-full break-words px-0.5 text-center text-[8px] font-semibold leading-[10px]">{spot.other_department}</span>
        </div>
      );
    }
    const open = flags.filter((f) => f.spot_id === spot.id).length;
    const mine = strips.filter((s) => s.spot_id === spot.id);
    const stack = stacks.find((s) => s.spot_id === spot.id);
    // Items from another department carry its number.
    const warn = fixtureConflicts(mine, stacks.filter((s) => s.spot_id === spot.id));
    const others = [...new Set([...mine.map((s) => s.other_department), ...(stack?.wing_stack_skus.map((k) => k.other_department) ?? [])].filter(Boolean))];
    return (
      <Link key={spot.id} href={`/bays/${spot.id}`}
        aria-label={`${spotCode(aisle.label, spot.kind, spot.num)}${open ? `, ${open} open` : ""}${mine.length ? `, ${mine.length} clip strips` : ""}${stack ? ", wing stack" : ""}`}
        className={`relative flex ${size} flex-col items-center justify-center gap-0.5 rounded-md border text-xs font-bold ${open ? "!border-2 !border-[#9a3412]" : "border-[#d9ddd6]"} ${className}`}>
        <span>{text}</span>
        {others.length > 0 && <span className="rounded px-0.5 text-[10px] font-bold leading-3" style={{ background: "#17212b", color: textOn("#17212b") }} aria-hidden>{others.join(" ")}</span>}
        {warn.length > 0 && <span role="img" aria-label={warn.join(". ")} className="absolute -left-1 -top-1 rounded bg-[#b91c1c] px-1 text-[10px] leading-3 text-white">!</span>}
        {open > 0 && <span className={`rounded bg-[#9a3412] px-1 text-[10px] leading-3 text-white ${spot.kind === "bay" ? "" : "absolute -right-1 -top-1"}`}>{open}</span>}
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
        {tile(spot, r.aisle, "w-full bg-white", String(spot.num), "min-h-14")}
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

  // An end of a rack: the end cap, with each side's side cap on the edge facing its walkway.
  const end = (cap: Spot | undefined, b: Extract<Block, { type: "rack" }>, at: "front" | "back") => {
    const face = at === "front" ? "left" : "right";
    return (
      <div className="flex flex-none flex-col gap-1" style={{ width: FEET.cap * PX }}>
        {(["up", "cap", "down"] as const).map((part) => {
          if (part === "cap")
            return cap ? capTile(cap, b.caps!, face, "w-full flex-1", "w-full bg-[#17212b] text-white !border-[#17212b]", `EC${cap.num}`, "min-h-14 flex-1") : <span key={part} className="flex-1" />;
          const r = b.rows.find((x) => (x.side === "even") === (part === "down"));
          const side = r?.[at];
          return r && side ? capTile(side, r.aisle, face, "w-full flex-none", "w-full bg-white", `SC${side.num}`, "min-h-7 flex-none") : null;
        })}
      </div>
    );
  };

  // The rows are drawn section by section, so a walk-through cuts the whole rack once.
  const length = rackFeet(blocks) * PX;
  const rack = (b: Extract<Block, { type: "rack" }>, i: number) => {
    const ends = rackCaps(b.caps);
    const sections = Math.max(...b.rows.map((r) => r.sections.length));
    const cutCap = (cap: Spot | undefined, face: "left" | "right") => (
      <div className="flex flex-none flex-col" style={{ width: FEET.cap * PX }}>
        {cap && capTile(cap, b.caps!, face, "w-full flex-1", "w-full bg-[#17212b] text-white", `EC${cap.num}`, "min-h-14 flex-1")}
      </div>
    );
    return (
      <div key={i} className="box-content flex items-stretch rounded-lg border border-[#d9ddd6] bg-white p-1" style={{ width: length }} aria-label={`Rack ${b.label}`} role="group">
        {end(ends.front, b, "front")}
        {Array.from({ length: sections }, (_, n) => (
          <Fragment key={n}>
            {n > 0 && (
              <div className="flex flex-none items-stretch" style={{ width: CUT_FEET * PX }}>
                {cutCap(ends.beforeCut, "right")}
                <div className="flex-1 border-x-2 border-dashed border-[#4f5b66] bg-[#e6e8e3]"><span className="sr-only">Walk-through</span></div>
                {cutCap(ends.afterCut, "left")}
              </div>
            )}
            <div className={`flex min-w-0 flex-col gap-1 px-0.5 ${n === sections - 1 ? "flex-1" : "flex-none"}`}
              style={n === sections - 1 ? undefined : { width: sectionFeet(b, n) * PX }}>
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

  return (
    <div className="overflow-x-auto px-2.5 pb-2">
      <div className="flex min-w-max flex-col gap-1">
        {blocks.map((b, i) => b.type === "walkway" ? (
          <div key={i} className="flex items-center gap-3 rounded bg-[#e6e8e3] px-3 py-3">
            <Link href={`/aisles/${b.aisle.id}`} className="font-bold underline">Aisle {b.aisle.label}</Link>
            <span className="h-px flex-1 border-t-2 border-dashed border-[#c3c8bf]" />
          </div>
        ) : rack(b, i))}
      </div>
    </div>
  );
}
