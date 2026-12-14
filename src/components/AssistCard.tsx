import Link from "next/link";
import { addDays, shortDate } from "@/lib/dates";
import { byWeek, GOAL, pct, type AssocWeek, type DeptWeek } from "@/lib/week-stats";
import { AssistChart } from "./AssistChart";

/** Last week's In-Aisle Assistance and packdowns on the dashboard. */
export function AssistCard({ week, depts, rows, names }: {
  week: string; depts: DeptWeek[]; rows: AssocWeek[]; names: Map<string, string>;
}) {
  const totals = depts.find((d) => d.week_start === week);
  const mine = rows.filter((r) => r.week_start === week)
    .sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0) || (names.get(a.associate_id) ?? "").localeCompare(names.get(b.associate_id) ?? ""));
  const trend = byWeek(depts, rows);
  const rate = (label: string, part: number | null) => {
    const p = pct(part, totals?.scanned ?? null);
    return (
      <div className="flex justify-between gap-2">
        <span>{label} (goal {GOAL}%)</span>
        <strong className={p !== null && p >= GOAL ? "text-[#166534]" : "text-[#9a3412]"}>{part ?? "–"}{p !== null && ` · ${p}%`}</strong>
      </div>
    );
  };
  const line = (label: string, value: string | number, color?: string) => (
    <div className="flex justify-between gap-2"><span>{label}</span><strong style={{ color }}>{value}</strong></div>
  );

  return (
    <section className="card">
      <div>
        <h2>In-Aisle Assistance, last week</h2>
        <p className="muted">{shortDate(week)} to {shortDate(addDays(week, 6))}</p>
      </div>
      {!totals && !mine.length && <p className="muted">Nothing entered for last week yet.</p>}
      {totals && (
        <>
          {line("QR scans", totals.scanned ?? "–")}
          {rate("Claimed", totals.claimed)}
          {rate("Completed", totals.completed)}
          {line("Expired", totals.expired ?? "–")}
        </>
      )}
      {totals?.completed != null && (() => {
        const split = trend.find((t) => t.week === week)!;
        return (
          <div className="border-t border-[#d9ddd6] pt-2">
            {line("Completed by your associates", split.mine, "#ea580c")}
            {line("Completed by the rest of the store", split.store, "#2563eb")}
          </div>
        );
      })()}
      {mine.length > 0 && (
        <table className="w-full border-t border-[#d9ddd6] text-sm">
          <thead><tr className="text-[#4f5b66]"><th className="py-1 text-left font-normal">Associate</th><th className="text-right font-normal">Assists</th><th className="text-right font-normal">Packdowns</th></tr></thead>
          <tbody>
            {mine.map((r) => (
              <tr key={r.associate_id}><td>{names.get(r.associate_id)}</td><td className="text-right">{r.assists ?? "–"}</td><td className="text-right">{r.packdowns ?? "–"}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {trend.length > 0 && <><h2>By week</h2><AssistChart weeks={trend.slice(-8)} /></>}
      <Link href="/stats" className="btn-light">Enter stats</Link>
    </section>
  );
}
