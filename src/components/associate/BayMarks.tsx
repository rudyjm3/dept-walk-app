import { Fragment } from "react";
import { Link } from "@/components/Link";
import { levelName, levels, WHOLE, ZONES } from "@/lib/issues";

type Props = {
  overhead: number;
  selling: number;
  strips: { id: string; post: "left" | "right" }[];
  stacks: { id: string; side: "left" | "right" }[];
  /** The number to show at each flagged place, and whether it is a safety issue. */
  marks: Map<string, { n: number; safety: boolean }>;
  /** The page for a clip strip or wing stack, by place. */
  open?: (place: string) => string;
};

/** A bay drawn with a number on each spot that has something to fix. */
export function BayMarks({ overhead, selling, strips, stacks, marks, open }: Props) {
  const rows = levels(overhead, selling);
  const stripRow = rows.find((l) => l.startsWith("s")) ?? rows[rows.length - 1];
  const stackRow = rows[rows.length - 1];
  const look = (m?: { safety: boolean }) => (!m ? "border-line bg-ground" : m.safety ? "border-[3px] border-danger bg-danger-soft" : "border-[3px] border-amber bg-amber-soft");

  const fixture = (place: string, label: string) => {
    const m = marks.get(place);
    const className = `flex min-h-11 w-full flex-col items-center justify-center rounded-md border text-[11px] font-semibold ${look(m)}`;
    const inside = <>{label}{m && <strong className="text-base">{m.n}</strong>}</>;
    return open
      ? <Link key={place} href={open(place)} className={`press underline ${className}`}>{inside}</Link>
      : <span key={place} className={className}>{inside}</span>;
  };
  const post = (side: "left" | "right", level: string) => (
    <div className="flex flex-col justify-end gap-1 pb-1">
      {level === stripRow && strips.filter((s) => s.post === side).map((s) => fixture(`strip:${s.id}`, "Strip"))}
      {level === stackRow && stacks.filter((s) => s.side === side).map((s) => fixture(`stack:${s.id}`, "Stack"))}
    </div>
  );

  return (
    <div className="card !grid !grid-cols-[2.75rem_1fr_2.75rem] !gap-1.5 !px-1.5">
      <span className="text-center text-xs text-muted">Left</span><span /><span className="text-center text-xs text-muted">Right</span>
      {rows.map((level) => {
        const whole = marks.get(`shelf:${level}:${WHOLE}`);
        return (
          <Fragment key={level}>
            {post("left", level)}
            <div className="min-w-0 border-b-[5px] border-edge pb-1">
              <p className="pb-1 text-xs text-muted">{levelName(level)}{whole && <strong className="text-ink"> · whole shelf {whole.n}</strong>}</p>
              <div className="grid grid-cols-4 gap-1">
                {ZONES.map((zone, i) => {
                  const m = marks.get(`shelf:${level}:${i}`) ?? whole;
                  return (
                    <span key={zone} aria-label={`${levelName(level)}, ${zone}${m ? `, flag ${m.n}` : ""}`} role="img"
                      className={`flex min-h-12 items-center justify-center rounded-md border text-xl font-bold ${look(m)}`}>{m?.n}</span>
                  );
                })}
              </div>
            </div>
            {post("right", level)}
          </Fragment>
        );
      })}
    </div>
  );
}
