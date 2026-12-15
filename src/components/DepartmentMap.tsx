import Link from "next/link";
import { Fragment } from "react";
import { rackCaps, type Block, type MapAisle, type Row } from "@/lib/dept-map";
import { fixtureConflicts, textOn, type Stack, type Strip, type WingType } from "@/lib/fixtures";
import { spotCode, type Spot } from "@/lib/spots";

type Props = {
  blocks: Block[];
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: { spot_id: string; place: string }[];
  mappedColor: string;
};

/** The whole department at once, laid out for a tablet. */
export function DepartmentMap({ blocks, strips, stacks, types, flags, mappedColor }: Props) {
  /** Bays draw their clip strips and wing stack outside the box; caps show dots inside. */
  const tile = (spot: Spot, aisle: MapAisle, className: string, text: string, size = "min-h-14 flex-none") => {
    // Another department's bay: kept for orientation, not ours to open.
    if (spot.other_department) {
      const width = className.match(/\bw-\d+\b/)?.[0] ?? "";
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
    const color = types.find((t) => t.id === stack?.type_id)?.color ?? "#ffffff";
    // Items from another department carry its number.
    const warn = fixtureConflicts(mine, stacks.filter((s) => s.spot_id === spot.id));
    const others = [...new Set([...mine.map((s) => s.other_department), ...(stack?.wing_stack_skus.map((k) => k.other_department) ?? [])].filter(Boolean))];
    return (
      <Link key={spot.id} href={`/bays/${spot.id}`}
        aria-label={`${spotCode(aisle.label, spot.kind, spot.num)}${open ? `, ${open} open` : ""}${mine.length ? `, ${mine.length} clip strips` : ""}${stack ? ", wing stack" : ""}`}
        className={`relative flex ${size} flex-col items-center justify-center gap-0.5 rounded-md border text-xs font-bold ${open ? "!border-2 !border-[#9a3412]" : "border-[#d9ddd6]"} ${className}`}>
        <span>{text}</span>
        {spot.kind !== "bay" && (mine.length > 0 || stack) && (
          <span className="flex gap-0.5" aria-hidden>
            {mine.map((s) => <span key={s.id} className="size-2.5 rounded-full border" style={{ background: s.mapped ? mappedColor : "#ffffff", borderColor: s.mapped ? mappedColor : "#4f5b66" }} />)}
            {stack && <span className="size-2.5 border" style={{ background: color, borderColor: color === "#ffffff" ? "#4f5b66" : color }} />}
          </span>
        )}
        {others.length > 0 && <span className="rounded px-0.5 text-[9px] leading-3" style={{ background: "#17212b", color: textOn("#17212b") }} aria-hidden>{others.join(" ")}</span>}
        {warn.length > 0 && <span role="img" aria-label={warn.join(". ")} className="absolute -left-1 -top-1 rounded bg-[#b91c1c] px-1 text-[10px] leading-3 text-white">!</span>}
        {open > 0 && <span className={`rounded bg-[#9a3412] px-1 text-[10px] leading-3 text-white ${spot.kind === "bay" ? "" : "absolute -right-1 -top-1"}`}>{open}</span>}
      </Link>
    );
  };

  // A bay with its clip strips and wing stack. The walkway is above an odd side and
  // below an even one, and the left post is to the screen right or left to match.
  const bay = (spot: Spot, r: Row) => {
    const up = r.side !== "even";
    const onRight = (post: Strip["post"]) => up === (post === "left");
    const post = (left: Strip["post"]) => (onRight(left) ? "right-0 translate-x-[65%]" : "left-0 -translate-x-[65%]");
    const stack = stacks.find((s) => s.spot_id === spot.id);
    const color = types.find((t) => t.id === stack?.type_id)?.color ?? "#ffffff";
    const ring = (place: string) => (flags.some((f) => f.place === place) ? "0 0 0 2px #b91c1c" : undefined);
    return (
      <div key={spot.id} className="relative flex w-12 flex-none">
        {tile(spot, r.aisle, "w-12 bg-white", String(spot.num), "min-h-14")}
        {strips.filter((s) => s.spot_id === spot.id).map((s) => (
          <Link key={s.id} href={`/fixtures/strip/${s.id}`} aria-label="Clip strip" className={`absolute z-10 size-3 rounded-full border-2 before:absolute before:-inset-2 before:content-[''] ${post(s.post)} ${up ? "top-1" : "bottom-1"}`}
            style={{ background: s.mapped ? mappedColor : "#ffffff", borderColor: s.mapped ? mappedColor : "#4f5b66", boxShadow: ring(`strip:${s.id}`) }}></Link>
        ))}
        {stack && (
          <Link href={`/fixtures/stack/${stack.id}`} aria-label="Wing stack" className={`absolute z-20 size-4 rounded-sm border-2 before:absolute before:-inset-2 before:content-[''] ${post(stack.side)} ${up ? "-top-[18px]" : "-bottom-[18px]"}`}
            style={{ background: color, borderColor: color === "#ffffff" ? "#4f5b66" : color, boxShadow: ring(`stack:${stack.id}`) }}></Link>
        )}
      </div>
    );
  };

  // An end of a rack: the end cap, with each side's side cap on the edge facing its walkway.
  const end = (cap: Spot | undefined, b: Extract<Block, { type: "rack" }>, at: "front" | "back") => (
    <div className="flex w-14 flex-none flex-col gap-1">
      {(["up", "cap", "down"] as const).map((part) => {
        if (part === "cap")
          return cap ? tile(cap, b.caps!, "w-14 bg-[#17212b] text-white !border-[#17212b]", `EC${cap.num}`, "min-h-14 flex-1") : <span key={part} className="flex-1" />;
        const r = b.rows.find((x) => (x.side === "even") === (part === "down"));
        const side = r?.[at];
        return r && side ? tile(side, r.aisle, "w-14 bg-white", `SC${side.num}`, "min-h-7 flex-none") : null;
      })}
    </div>
  );

  // The rows are drawn section by section, so a walk-through cuts the whole rack once.
  const rack = (b: Extract<Block, { type: "rack" }>, i: number) => {
    const ends = rackCaps(b.caps);
    const sections = Math.max(...b.rows.map((r) => r.sections.length));
    return (
      <div key={i} className="flex items-stretch gap-1 rounded-lg border border-[#d9ddd6] bg-white p-1" aria-label={`Rack ${b.label}`} role="group">
        {end(ends.front, b, "front")}
        {Array.from({ length: sections }, (_, n) => (
          <Fragment key={n}>
            {n > 0 && (
              <div className="flex items-stretch gap-1 border-x-2 border-dashed border-[#4f5b66] px-2">
                {[ends.beforeCut, ends.afterCut].map((cap) =>
                  cap && tile(cap, b.caps!, "w-11 bg-[#17212b] text-white", `EC${cap.num}`))}
                <span className="sr-only">Walk-through</span>
              </div>
            )}
            <div className="flex flex-col gap-1">
              {b.rows.map((r) => (
                <div key={`${r.aisle.id}:${r.side}`} className="flex flex-1 items-stretch gap-1">
                  {(r.sections[n] ?? []).map((num) => {
                    const spot = r.aisle.spots.find((s) => s.kind === "bay" && s.num === num);
                    return spot ? bay(spot, r) : null;
                  })}
                </div>
              ))}
            </div>
          </Fragment>
        ))}
        <span className="flex-1" />
        {end(ends.back, b, "back")}
      </div>
    );
  };

  return (
    <div className="overflow-x-auto pb-2">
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
