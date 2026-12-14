import Link from "next/link";
import { lockNow } from "@/app/actions";
import { AssistCard } from "@/components/AssistCard";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { shortDate, today, workWeek, addDays, lastMonth, monthName } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { allRows } from "@/lib/all-rows";
import { loadAudit } from "@/lib/audit-data";
import { loadAuditItems, loadOpenItems, type OpenItem } from "@/lib/open-items";
import { sortAisles } from "@/lib/spots";
import { inPeriod, period, PERIODS } from "@/lib/periods";
import { requireUser } from "@/lib/supabase/server";
import { repeatIssues, repeatSpots, type TrendWalk } from "@/lib/trends";
import type { AssocWeek, DeptWeek } from "@/lib/week-stats";

type Row = {
  id: string;
  label: string;
  assignments: { role: string; end_date: string | null; associates: { name: string } }[];
  walks: { id: string; walked_on: string }[];
};

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  const { data: hasPin } = await supabase.rpc("has_pin");
  const now = today();
  const range = period((await searchParams).period, now);

  let aisles: Row[] = [];
  let items: OpenItem[] = [];
  let history: TrendWalk[] = [];
  let audit: Awaited<ReturnType<typeof loadAudit>> = [];
  let deptWeeks: DeptWeek[] = [];
  let assocWeeks: AssocWeek[] = [];
  const names = new Map<string, string>();
  let tagProblems = 0;
  let reviewed = new Set<string>();
  if (current) {
    const department = current.id;
    const [aisleRows, walkRows, openItems] = await Promise.all([
      supabase.from("aisles")
        .select("id, label, assignments(role, end_date, associates(name)), walks(id, walked_on)")
        .eq("department_id", current.id).eq("active", true)
        .order("walked_on", { referencedTable: "walks", ascending: false })
        .order("created_at", { referencedTable: "walks", ascending: false })
        .limit(1, { referencedTable: "walks" }),
      allRows((from, to) => supabase.from("walks")
        .select("walked_on, aisles!inner(label, department_id), walk_checks(check_key, status, walk_check_spots(spots(kind, num)))")
        .eq("aisles.department_id", department).gte("walked_on", range.previous.from)
        .order("id").range(from, to)),
      loadOpenItems(supabase, { department: current.id }),
    ]);
    if (aisleRows.error) throw new Error(aisleRows.error.message);
    aisles = sortAisles((aisleRows.data ?? []) as unknown as Row[]);
    history = walkRows as unknown as TrendWalk[];
    items = openItems;

    // Far enough back for the chart as well as the period.
    const eightWeeks = addDays(workWeek(now).start, -56);
    const since = range.from < eightWeeks ? range.from : eightWeeks;
    const [marks, tags, totals, rows, people, reviews] = await Promise.all([
      loadAudit(supabase, current.id, workWeek(now).start),
      loadAuditItems(supabase, current.id),
      allRows((from, to) => supabase.from("dept_assist_weeks").select("week_start, scanned, claimed, completed, expired")
        .eq("department_id", department).gte("week_start", since).order("week_start").range(from, to)),
      allRows((from, to) => supabase.from("associate_weeks").select("week_start, associate_id, assists, packdowns")
        .eq("department_id", department).gte("week_start", since).order("week_start").order("associate_id").range(from, to)),
      supabase.from("associates").select("id, name"),
      supabase.from("sales_reviews").select("aisle_id").eq("kind", "monthly").eq("period_start", lastMonth(now)),
    ]);
    const missing = people.error ?? reviews.error;
    if (missing) throw new Error(missing.message);
    audit = marks;
    tagProblems = tags.length;
    reviewed = new Set((reviews.data ?? []).map((r) => r.aisle_id as string));
    deptWeeks = totals as DeptWeek[];
    assocWeeks = rows as AssocWeek[];
    for (const p of people.data ?? []) names.set(p.id, p.name);
  }

  const week = workWeek(now);
  const walked = aisles.filter((a) => a.walks[0] && a.walks[0].walked_on >= week.start).length;
  const safety = items.filter((i) => i.safety);
  const issues = repeatIssues(history, range, range.previous);
  const spots = repeatSpots(history, range);
  const walks = history.filter((w) => inPeriod(w.walked_on, range)).length;
  const audited = audit.filter((a) => a.checked === a.total).length;
  const unreviewed = aisles.filter((a) => !reviewed.has(a.id));

  return (
    <main className="page">
      <div>
        <h1>Dashboard</h1>
        <p className="muted">{shortDate(now)}</p>
      </div>
      {current && <DepartmentSwitcher list={list} currentId={current.id} back="/" />}
      {!hasPin && <Link href="/settings" className="card muted">Set a 4-digit PIN for quicker sign-in →</Link>}

      {aisles.length > 0 ? (
        <>
          {safety.length > 0 && (
            <Link href="/open" className="card !border-2 !border-[#b91c1c]">
              <strong className="text-[#b91c1c]">{safety.length} safety {safety.length === 1 ? "issue" : "issues"} open</strong>
              <span>{safety.slice(0, 3).map((i) => i.where).join(", ")}</span>
            </Link>
          )}
          <section className="card">
            <h2>Department walk, week of {shortDate(week.start)}</h2>
            <p>{walked} of {aisles.length} aisles walked</p>
            <p className="muted">Due {shortDate(week.due)}</p>
            <Link href="/walk" className="btn">Start walk</Link>
          </section>
          <section className="card">
            <h2>Open items: {items.length}</h2>
            <Link href="/open" className="btn-light">Follow up</Link>
          </section>
          {audit.length > 0 && (
            <section className={`card ${audited < audit.length ? "!border-2 !border-[#9a3412]" : ""}`}>
              <h2>Bear tag audit{audited < audit.length ? " is due" : " is done"}</h2>
              <p>{audited} of {audit.length} aisles done this week</p>
              {tagProblems > 0 && <p>{tagProblems} tag {tagProblems === 1 ? "problem" : "problems"} to fix</p>}
              {audit.some((a) => a.checked > 0 && a.checked < a.total) && (
                <p className="muted">Started: {audit.filter((a) => a.checked > 0 && a.checked < a.total).map((a) => `${a.label} (${a.checked} of ${a.total})`).join(", ")}</p>
              )}
              {audit.some((a) => a.checked === 0) && (
                <p className="muted">Not started: {audit.filter((a) => a.checked === 0).map((a) => a.label).join(", ")}</p>
              )}
              <Link href="/audit" className="btn-light">{audit.some((a) => a.checked > 0) ? "Continue audit" : "Start audit"}</Link>
            </section>
          )}
          <section className={`card ${unreviewed.length ? "!border-2 !border-[#9a3412]" : ""}`}>
            <h2>Sales review, {monthName(lastMonth(now))}</h2>
            <p>{aisles.length - unreviewed.length} of {aisles.length} aisles done</p>
            {unreviewed.length > 0 && (
              <p className="muted">{Number(now.slice(8)) > 7 ? "Overdue" : "Due this week"}: {unreviewed.map((a) => a.label).join(", ")}</p>
            )}
            <Link href="/sales" className="btn-light">Sales review</Link>
          </section>
          <section className="card">
            <h2>Aisles</h2>
            {aisles.map((a) => {
              const main = a.assignments.find((x) => x.role === "main" && !x.end_date);
              const last = a.walks[0];
              const open = items.filter((i) => i.aisleId === a.id).length;
              return (
                <div key={a.id} className="flex items-center justify-between gap-2 border-t border-[#d9ddd6] pt-2">
                  <Link href={`/walk/${a.id}`}>
                    <strong>Aisle {a.label}</strong> · {main?.associates.name ?? "No main"}
                    <br /><span className={open ? "text-sm font-semibold text-[#9a3412]" : "muted"}>{open} open</span>
                  </Link>
                  <span className="flex items-center gap-3">
                    {last ? <Link href={`/walks/${last.id}`} className="muted underline">{shortDate(last.walked_on)}</Link> : <span className="muted">Not walked</span>}
                    <Link href={`/aisles/${a.id}`} className="btn-light !min-h-9 text-sm">Map</Link>
                  </span>
                </div>
              );
            })}
          </section>
          <section id="results" className="card">
            <h2>Results: {range.label.toLowerCase()}</h2>
            <p className="muted">{shortDate(range.from)} to {shortDate(range.to)}</p>
            <div className="grid grid-cols-2 gap-1">
              {PERIODS.map((p) => (
                <Link key={p.key} href={`/?period=${p.key}`} scroll={false} aria-current={p.key === range.key ? "true" : undefined}
                  className={`chip ${p.key === range.key ? "!border-[#0f5f52] !bg-[#0f5f52] text-white" : ""}`}>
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
                    {i.rate}%{i.change ? ` · ${i.change > 0 ? "up" : "down"} ${Math.abs(i.change)}` : ""}
                  </strong>
                </div>
                <div className="h-2 rounded bg-[#d9ddd6]">
                  <div className="h-2 rounded" style={{ width: `${i.rate}%`, background: i.change !== null && i.change < 0 ? "#166534" : "#9a3412" }} />
                </div>
              </div>
            ))}
            {issues.length > 0 && <p className="muted">Share of walks where the check needed work.</p>}
          </section>
          <section className="card">
            <h2>Most repeated bays</h2>
            {spots.length === 0 && <p className="muted">No bay was marked on two or more walks in this period.</p>}
            {spots.map((s) => <div key={s.code} className="flex justify-between"><span>{s.code}</span><strong>{s.walks} walks</strong></div>)}
          </section>
        </>
      ) : (
        <section className="card">
          <h2>Start with setup</h2>
          <p className="muted">{current ? "Add this department's aisles, then your associates." : "Add your departments first."}</p>
          <Link href={current ? "/setup/aisles" : "/setup"} className="btn">{current ? "Add aisles" : "Add a department"}</Link>
        </section>
      )}

      <nav className="grid grid-cols-2 gap-2">
        <Link href="/audit" className="btn-light">Bear tag audit</Link>
        <Link href="/stats" className="btn-light">Associate stats</Link>
        <Link href="/report" className="btn-light">Associate report</Link>
        <Link href="/sales" className="btn-light">Sales review</Link>
        <Link href="/setup/associates" className="btn-light">Associates</Link>
        <Link href="/setup/aisles" className="btn-light">Aisles</Link>
        <Link href="/setup" className="btn-light">Departments</Link>
        <Link href="/setup/wing-types" className="btn-light">Wing stack types</Link>
        <Link href="/map" className="btn-light">Department map</Link>
        <Link href="/settings" className="btn-light">Sign-in and PIN</Link>
      </nav>
      {hasPin && <form action={lockNow}><button className="btn-light w-full">Lock</button></form>}
    </main>
  );
}
