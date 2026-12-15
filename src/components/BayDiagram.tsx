import Link from "next/link";
import { Fragment } from "react";
import type { Flag, Stack, Strip, WingType } from "@/lib/fixtures";
import { levelName, levels, ZONES } from "@/lib/issues";
import type { Spot } from "@/lib/spots";
import { StackBox, StripMark } from "./Marks";

type Props = {
  spot: Spot;
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: Pick<Flag, "place" | "issues">[];
  mappedColor: string;
  selected: string;
  /** Which side the front of the aisle is on as you face this bay. */
  front: "left" | "right";
};

export function BayDiagram({ spot, strips, stacks, types, flags, mappedColor, selected, front }: Props) {
  const href = (place: string) => `/bays/${spot.id}?place=${encodeURIComponent(place)}`;
  const open = (place: string) => flags.find((f) => f.place === place);
  const ring = (place: string) => (selected === place ? "outline outline-[3px] outline-offset-2 outline-[#17212b]" : "");

  const rows = levels(spot.overhead_shelves, spot.selling_shelves);
  // Clip strips hang by the top selling shelf, below the overheads; wing stacks sit at the floor.
  const stripRow = rows.find((l) => l.startsWith("s")) ?? rows[rows.length - 1];
  const stackRow = rows[rows.length - 1];

  const post = (which: "left" | "right", level: string) => {
    const onPost = level === stripRow ? strips.filter((s) => s.post === which) : [];
    const standing = level === stackRow ? stacks.filter((s) => s.side === which) : [];
    return (
      <div className="flex flex-col items-center justify-end gap-1 pb-1">
        {onPost.map((strip) => (
          <Link key={strip.id} scroll={false} href={href(`strip:${strip.id}`)} aria-label={`Clip strip on the ${which} post`} className={`rounded-full ${ring(`strip:${strip.id}`)}`}>
            <StripMark strip={strip} color={mappedColor} flagged={!!open(`strip:${strip.id}`)} size={40} />
          </Link>
        ))}
        {standing.map((stack) => (
          <Link key={stack.id} scroll={false} href={href(`stack:${stack.id}`)} aria-label="Wing stack" className={`rounded ${ring(`stack:${stack.id}`)}`}>
            <StackBox front={front} type={types.find((t) => t.id === stack.type_id)} code={stack.map_code}
              department={stack.wing_stack_skus.find((k) => k.other_department)?.other_department ?? ""}
              flagged={!!open(`stack:${stack.id}`)} />
          </Link>
        ))}
      </div>
    );
  };

  return (
    <div className="card !grid !grid-cols-[2.75rem_1fr_2.75rem] !gap-x-1.5 !gap-y-1.5 !px-1.5">
      <span className="text-center text-xs text-[#4f5b66]">Left</span>
      <span />
      <span className="text-center text-xs text-[#4f5b66]">Right</span>
      {rows.map((level) => (
        <Fragment key={level}>
          {post("left", level)}
          <div className="min-w-0 border-b-[5px] border-[#7c8591] pb-1">
            <span className="text-xs text-[#4f5b66]">{levelName(level)}</span>
            <div className="grid grid-cols-4 gap-1">
              {ZONES.map((zone, i) => {
                const place = `shelf:${level}:${i}`;
                const flag = open(place);
                const safety = flag?.issues.includes("Safety issue");
                return (
                  <Link key={zone} scroll={false} href={href(place)}
                    aria-label={`${levelName(level)}, ${zone}${flag ? `, ${flag.issues.join(", ")}` : ""}`}
                    className={`flex min-h-11 items-center justify-center rounded-md border border-[#d9ddd6] text-xs font-bold text-white ${level.startsWith("oh") ? "min-h-14" : ""} ${ring(place)}`}
                    style={{ background: flag ? (safety ? "#b91c1c" : "#9a3412") : level.startsWith("oh") ? "#efe6d6" : "#f3f4f1" }}>
                    {flag ? (safety ? "Safety" : "Flag") + (flag.issues.length > 1 ? ` ${flag.issues.length}` : "") : ""}
                  </Link>
                );
              })}
            </div>
          </div>
          {post("right", level)}
        </Fragment>
      ))}
    </div>
  );
}
