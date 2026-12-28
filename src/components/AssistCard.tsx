import { Link } from "@/components/Link";
import { weekEnds } from "@/lib/dates";
import { inPeriod } from "@/lib/periods";
import { byWeek, GOAL, rateOver, sum, totalsOver, type AssocWeek, type DeptWeek } from "@/lib/week-stats";
import { MINE, STORE } from "@/lib/assist-colors";
import { AssistChart } from "./AssistChart";

/** In-Aisle Assistance and packdowns for the period picked on the results page. */
export function AssistCard({ range, depts, rows, names }: {
  range: { label: string; from: string; to: string }; depts: DeptWeek[]; rows: AssocWeek[]; names: Map<string, string>;
}) {
  const weeks = depts.filter((d) => inPeriod(d.week_start, range));
  const mineRows = rows.filter((r) => inPeriod(r.week_start, range));
  const totals = weeks.length ? totalsOver(weeks) : null;
  const mine = totalsByAssociate(mineRows)
    .sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0) || (names.get(a.associate_id) ?? "").localeCompare(names.get(b.associate_id) ?? ""));
  const trend = byWeek(depts, rows);
  const split = trend.filter((t) => inPeriod(t.week, range));
  // One week has nothing to compare with, so short periods also show the weeks leading up to them.
  const charted = split.length > 1 ? split : trend.filter((t) => t.week <= range.to).slice(-8);
  // The days the totals cover: every week in the period that has something entered.
  const covered = [...new Set([...weeks, ...mineRows].map((r) => r.week_start))].sort();
  const rate = (label: string, key: "claimed" | "completed") => {
    const part = totals?.[key] ?? null;
    const p = rateOver(weeks, key);
    return (
      <div className="flex justify-between gap-2">
        <span>{label} (goal {GOAL}%)</span>
        <strong className={p !== null && p >= GOAL ? "text-ink" : "text-warn"}>{part ?? "–"}{p !== null && `, ${p}%`}</strong>
      </div>
    );
  };
  const line = (label: string, value: string | number, color?: string) => (
    <div className="flex justify-between gap-2">
      <span className="flex items-center gap-2">{color && <span aria-hidden className="size-3 flex-none" style={{ background: color }} />}{label}</span><strong>{value}</strong>
    </div>
  );

  return (
    <section className="card">
      <div>
        <h2>In-Aisle Assistance</h2>
        <p className="muted">
          {range.label}{covered.length > 0 && `: ${weekEnds(covered[0], covered[covered.length - 1]).join(" – ")}`}
        </p>
      </div>
      {!totals && !mine.length && <p className="muted">Nothing entered for this period yet.</p>}
      {totals && (
        <>
          {line("QR scans", totals.scanned ?? "–")}
          {rate("Claimed", "claimed")}
          {rate("Completed", "completed")}
          {line("Expired", totals.expired ?? "–")}
        </>
      )}
      {split.length > 0 && (
        <div className="border-t border-line pt-2">
          {line("Completed by your associates", split.reduce((n, w) => n + w.mine, 0), MINE)}
          {line("Completed by the rest of the store", split.reduce((n, w) => n + w.store, 0), STORE)}
        </div>
      )}
      {mine.length > 0 && (
        <table className="w-full border-t border-line text-sm">
          <thead><tr className="text-muted"><th className="py-1 text-left font-normal">Associate</th><th className="text-right font-normal">Assists</th><th className="text-right font-normal">Packdowns</th></tr></thead>
          <tbody>
            {mine.map((r) => (
              <tr key={r.associate_id}><td>{names.get(r.associate_id)}</td><td className="text-right">{r.assists ?? "–"}</td><td className="text-right">{r.packdowns ?? "–"}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {charted.length > 0 && <AssistChart weeks={charted} period={split} />}
      <Link href="/stats" className="btn-light">Enter stats</Link>
    </section>
  );
}

/** Adds up each associate's weeks. A number never entered stays blank. */
function totalsByAssociate(rows: AssocWeek[]) {
  const ids = [...new Set(rows.map((r) => r.associate_id))];
  return ids.map((associate_id) => {
    const theirs = rows.filter((r) => r.associate_id === associate_id);
    return { associate_id, assists: sum(theirs.map((r) => r.assists)), packdowns: sum(theirs.map((r) => r.packdowns)) };
  });
}
