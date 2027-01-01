import type { CSSProperties, ReactNode } from "react";
import { Link } from "@/components/Link";
import { DESK_STACKS, inLine } from "@/lib/desk";
import type { Stack, WingType } from "@/lib/fixtures";
import { spotCode, type Spot } from "@/lib/spots";
import { spotTone, type MapFlag } from "@/lib/spot-tone";
import { EDIT_HREFS, type MapHrefs } from "./AisleMap";
import { StackMark } from "./Marks";

const box = (left: number, top: number, width: number, height: number): CSSProperties =>
  ({ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` });

/**
 * The desk from above, front on the left and its right side along the bottom, open at the back. `tile`
 * draws a location. PD-001 and PD-003 turn a corner, so each also has an arm, drawn without a label.
 */
export function DeskShape({ tile }: { tile: (num: number, arm: boolean, className: string, style: CSSProperties) => ReactNode }) {
  const plain = "absolute border border-brand bg-[#f7fafc]";
  return (
    <>
      <span aria-hidden className={plain} style={box(33, 0, 67, 17)} />
      <span aria-hidden className={`${plain} border-t-0`} style={box(72, 16.6, 28, 24)} />
      <span aria-hidden className={`${plain} border-b-0`} style={box(72, 66, 28, 18)} />
      {tile(1, false, "absolute [writing-mode:vertical-rl]", box(0, 0, 34, 100))}
      {tile(1, true, "absolute border-l-0", box(33, 83.5, 67, 16.5))}
      {tile(3, false, "absolute [writing-mode:vertical-rl]", box(53, 17, 20, 24))}
      {tile(3, true, "absolute border-r-0", box(40, 17, 14, 9))}
      {tile(2, false, "absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full", { left: "86%", top: "37%", width: "32%" })}
    </>
  );
}

/** The desk on a map, with its wing stacks and stack-outs standing along the front and right side. */
export function PaintDesk({ spots, stacks, types, flags, large = false, hrefs = EDIT_HREFS, mine = false }: {
  spots: Spot[]; stacks: Stack[]; types: WingType[]; flags: MapFlag[];
  /** On its own page rather than on the department map. */
  large?: boolean;
  hrefs?: MapHrefs;
  /** The desk is the main aisle of the associate looking. */
  mine?: boolean;
}) {
  const outside = spots.find((s) => s.num === DESK_STACKS);
  const line = inLine(stacks.filter((s) => s.spot_id === outside?.id));
  const mark = (s: Stack) => (
    <Link key={s.id} href={hrefs.stack(s.id, s.spot_id)} scroll={false} aria-label={`${s.stand === "stack_out" ? "Stack-out" : "Wing stack"}${s.wing_stack_skus[0]?.description ? `, ${s.wing_stack_skus[0].description}` : ""}`} className="flex flex-none">
      <StackMark type={types.find((t) => t.id === s.type_id)} code={large ? s.map_code : null} out={s.stand === "stack_out"}
        department={large ? s.wing_stack_skus.find((k) => k.other_department)?.other_department ?? "" : ""}
        flagged={flags.some((f) => f.place === `stack:${s.id}`)} size={large ? 34 : 18} />
    </Link>
  );
  const run = (side: Stack["side"]) => line.filter((s) => s.side === side).map(mark);
  return (
    <>
      {/* Two deep where the line is longer than the desk. */}
      <div className={`absolute inset-y-0 right-full flex flex-col flex-wrap content-end ${large ? "mr-1.5 gap-1.5" : "mr-0.5 gap-0.5"}`}>{run("left")}</div>
      <DeskShape tile={(num, arm, className, style) => {
        const spot = spots.find((s) => s.num === num);
        if (!spot) return null;
        const { open, tile, count } = spotTone(flags, spot);
        const code = spotCode("PD", "bay", num);
        return (
          <Link key={`${num}${arm}`} href={hrefs.bay(spot.id)} aria-hidden={arm || undefined} tabIndex={arm ? -1 : undefined}
            aria-label={arm ? undefined : `${code}${open ? `, ${open} open` : ""}`} style={style}
            className={`flex items-center justify-center gap-0.5 border font-display font-bold leading-none ${open ? tile : mine ? "border-brand bg-brand text-white" : "border-brand bg-[#cfe0f7] text-ink"} ${large ? "text-[20px]" : num === 1 ? "text-[16px]" : "text-[13px]"} ${className}`}>
            {!arm && (large || num === 1 ? code : code.slice(3))}
            {!arm && open > 0 && <span className={`rounded-sm px-1 font-sans text-[11px] leading-4 [writing-mode:horizontal-tb] ${count} ${num === 2 ? "absolute -right-1 -top-1" : ""}`}>{open}</span>}
          </Link>
        );
      }} />
      <div className={`absolute left-[34%] right-0 top-full flex flex-wrap ${large ? "mt-1.5 gap-1.5" : "mt-0.5 gap-0.5"}`}>{run("right")}</div>
    </>
  );
}
