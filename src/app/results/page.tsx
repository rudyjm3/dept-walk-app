import { Link } from "@/components/Link";
import { AssistCard } from "@/components/AssistCard";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { allRows } from "@/lib/all-rows";
import { getDepartments } from "@/lib/department";
import { inPeriod, period, PERIODS } from "@/lib/periods";
import { pageUser } from "@/lib/supabase/server";
import { repeatIssues, repeatSpots, type TrendWalk } from "@/lib/trends";
import type { AssocWeek, DeptWeek } from "@/lib/week-stats";

export default async function Results({ searchParams }: PageProps<"/results">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const now = today();
  const range = period((await searchParams).period, now);

  let history: TrendWalk[] = [];
  let deptWeeks: DeptWeek[] = [];
  let assocWeeks: AssocWeek[] = [];
  const names = new Map<string, string>();
  if (current) {
    const department = current.id;
    // Far enough back for the chart as well as the period.
    const eightWeeks = addDays(workWeek(now).start, -56);
    const since = range.from < eightWeeks ? range.from : eightWeeks;
    const [walkRows, totals, rows, people] = await Promise.all([
      allRows((from, to) => supabase.from("walks")
        .select("walked_on, aisles!inner(label, department_id), walk_checks(check_key, status, walk_check_spots(spots(kind, num)))")
        .eq("aisles.department_id", department).gte("walked_on", range.previous.from)
        .order("id").range(from, to)),
      allRows((from, to) => supabase.from("dept_assist_weeks").select("week_start, scanned, claimed, completed, expired")
        .eq("department_id", department).gte("week_start", since).order("week_start").range(from, to)),
      allRows((from, to) => supabase.from("associate_weeks").select("week_start, associate_id, assists, packdowns")
        .eq("department_id", department).gte("week_start", since).order("week_start").order("associate_id").range(from, to)),
      supabase.from("associates").select("id, name"),
    ]);
    if (people.error) throw new Error(people.error.message);
    history = walkRows as unknown as TrendWalk[];
    deptWeeks = totals as DeptWeek[];
    assocWeeks = rows as AssocWeek[];
    for (const p of people.data ?? []) names.set(p.id, p.name);
  }

  const issues = repeatIssues(history, range, range.previous);
  const spots = repeatSpots(history, range);
  const walks = history.filter((w) => inPeriod(w.walked_on, range)).length;

  return (
    <main className="page">
      <header className="band">
        <h1>Department results</h1>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/results" />}
      </header>
      <section className="card">
        <h2>Results: {range.label.toLowerCase()}</h2>
        <p className="muted">{shortDate(range.from)} to {shortDate(range.to)}</p>
        <div className="grid grid-cols-2 gap-1">
          {PERIODS.map((p) => (
            <Link key={p.key} href={`/results?period=${p.key}`} scroll={false} aria-current={p.key === range.key ? "true" : undefined}
              className={`chip ${p.key === range.key ? "!border-brand !bg-brand text-white" : ""}`}>
              {p.label}
            </Link>
          ))}
        </div>
        <p>{walks} aisle {walks === 1 ? "walk" : "walks"}</p>
      </section>
      <AssistCard range={range} depts={deptWeeks} rows={assocWeeks} names={names} />
      <section className="card">
        <h2>Repeat issues</h2>
        {issues.length === 0 && <p className="muted">Nothing marked as needing work in this period.</p>}
        {issues.map((i) => (
          <div key={i.label}>
            <div className="flex justify-between gap-2 text-sm">
              <span>{i.label}</span>
              <strong className="whitespace-nowrap">
                {i.needs} of {i.walks} {i.walks === 1 ? "walk" : "walks"}{i.change ? ` · ${i.change > 0 ? "up" : "down"}` : ""}
              </strong>
            </div>
            <div className="h-2 rounded bg-line">
              <div className="h-2 rounded" style={{ width: `${i.rate}%`, background: i.change !== null && i.change < 0 ? "#12283d" : "#a34708" }} />
            </div>
          </div>
        ))}
        {issues.length > 0 && <p className="muted">Walks that marked Needs work. A blank answer counts as no problem; N/A walks are left out.</p>}
      </section>
      <section className="card">
        <h2>Most repeated bays</h2>
        {spots.length === 0 && <p className="muted">No bay was marked on two or more walks in this period.</p>}
        {spots.map((s) => <div key={s.code} className="flex justify-between"><span>{s.code}</span><strong>{s.walks} walks</strong></div>)}
      </section>
    </main>
  );
}
