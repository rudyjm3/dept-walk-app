import { shortDate } from "@/lib/dates";

const MINE = "#ea580c";
const STORE = "#2563eb";

/** Completed assists by week: your associates against the rest of the store. */
export function AssistChart({ weeks }: { weeks: { week: string; mine: number; store: number }[] }) {
  const top = Math.max(5, ...weeks.flatMap((w) => [w.mine, w.store]));
  const x = (i: number) => (weeks.length === 1 ? 180 : 30 + (i * 300) / (weeks.length - 1));
  const y = (v: number) => 100 - (v / top) * 85;
  const line = (key: "mine" | "store", color: string, dash?: string) => (
    <g>
      <polyline fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={dash} points={weeks.map((w, i) => `${x(i)},${y(w[key])}`).join(" ")} />
      {weeks.map((w, i) => <circle key={w.week} cx={x(i)} cy={y(w[key])} r="3.5" fill={color} />)}
    </g>
  );
  return (
    <>
      <div className="flex flex-wrap gap-3 text-xs">
        <span className="flex items-center gap-1"><span className="h-[3px] w-4" style={{ background: MINE }} />Your associates</span>
        <span className="flex items-center gap-1"><span className="h-[3px] w-4" style={{ background: STORE }} />Rest of store</span>
      </div>
      <svg viewBox="0 0 342 118" className="h-auto w-full" role="img"
        aria-label={weeks.map((w) => `Week of ${shortDate(w.week)}: yours ${w.mine}, rest of store ${w.store}`).join(". ")}>
        {[0, top].map((v) => (
          <g key={v}>
            <line x1="18" x2="342" y1={y(v)} y2={y(v)} stroke="#d9ddd6" />
            <text x="0" y={y(v) + 4} fontSize="10" fill="#4f5b66">{v}</text>
          </g>
        ))}
        {line("store", STORE, "5 3")}
        {line("mine", MINE)}
        {weeks.map((w, i) => (
          <text key={w.week} x={x(i)} y="115" fontSize="10" textAnchor="middle" fill="#4f5b66">
            {Number(w.week.slice(5, 7))}/{Number(w.week.slice(8))}
          </text>
        ))}
      </svg>
    </>
  );
}
