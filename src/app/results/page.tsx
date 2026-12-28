import { AssistCard } from "@/components/AssistCard";
import { Tabs } from "@/components/Tabs";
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
        <div>
          <h1>Department results</h1>
          <p className="muted">{range.label}, {shortDate(range.from)} to {shortDate(range.to)}: {walks} aisle {walks === 1 ? "walk" : "walks"}</p>
        </div>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/results" />}
      </header>
      <Tabs label="Period" tabs={PERIODS.map((p) => ({ href: `/results?period=${p.key}`, label: p.label, on: p.key === range.key }))} />
      <AssistCard range={range} depts={deptWeeks} rows={assocWeeks} names={names} />
      <section className="card">
        <h2>Repeat issues</h2>
        {issues.length === 0 && <p className="muted">Nothing marked as needing work in this period.</p>}
        {issues.map((i) => (
          <div key={i.label}>
            <div className="flex justify-between gap-2">
              <span>{i.label}</span>
              <strong className="whitespace-nowrap">
                {i.needs} of {i.walks} {i.walks === 1 ? "walk" : "walks"}{i.change ? `, ${i.change > 0 ? "up" : "down"}` : ""}
              </strong>
            </div>
            {/* One block a walk while they fit, then a plain bar. */}
            <div aria-hidden className="mt-1.5 flex h-3 gap-[3px]">
              {i.walks <= 24
                ? Array.from({ length: i.walks }, (_, n) => <span key={n} className={`flex-1 ${n < i.needs ? "bg-amber" : "bg-shade"}`} />)
                : <span className="flex-1 bg-shade"><span className="block h-3 bg-amber" style={{ width: `${i.rate}%` }} /></span>}
            </div>
          </div>
        ))}
        {issues.length > 0 && <p className="muted">Walks that marked Needs work. A blank answer counts as no problem; N/A walks are left out.</p>}
      </section>
      <section className="card">
        <h2>Most repeated bays</h2>
        {spots.length === 0 && <p className="muted">No bay was marked on two or more walks in this period.</p>}
        <div className="grid grid-cols-3 gap-2">
          {spots.map((s) => (
            <div key={s.code} className="rounded-lg bg-ground p-2.5"><strong className="block font-display text-[23px] leading-tight">{s.code}</strong><span className="muted">{s.walks} walks</span></div>
          ))}
        </div>
      </section>
    </main>
  );
}
