import Link from "next/link";
import { lockNow } from "@/app/actions";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { shortDate, today, workWeek, addDays } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { loadOpenItems, type OpenItem } from "@/lib/open-items";
import { sortAisles } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";
import { repeatIssues, repeatSpots, type TrendWalk } from "@/lib/trends";

type Row = {
  id: string;
  label: string;
  assignments: { role: string; end_date: string | null; associates: { name: string } }[];
  walks: { id: string; walked_on: string }[];
};

export default async function Dashboard() {
  const supabase = await requireUser();
  const { list, current } = await getDepartments(supabase);
  const { data: hasPin } = await supabase.rpc("has_pin");
  const now = today();

  let aisles: Row[] = [];
  let items: OpenItem[] = [];
  let history: TrendWalk[] = [];
  if (current) {
    const [aisleRows, walkRows, openItems] = await Promise.all([
      supabase.from("aisles")
        .select("id, label, assignments(role, end_date, associates(name)), walks(id, walked_on)")
        .eq("department_id", current.id).eq("active", true)
        .order("walked_on", { referencedTable: "walks", ascending: false })
        .order("created_at", { referencedTable: "walks", ascending: false })
        .limit(1, { referencedTable: "walks" }),
      supabase.from("walks")
        .select("walked_on, aisles!inner(label, department_id), walk_checks(check_key, status, walk_check_spots(spots(kind, num)))")
        .eq("aisles.department_id", current.id).gte("walked_on", addDays(now, -55)),
      loadOpenItems(supabase, { department: current.id }),
    ]);
    const failed = aisleRows.error ?? walkRows.error;
    if (failed) throw new Error(failed.message);
    aisles = sortAisles((aisleRows.data ?? []) as unknown as Row[]);
    history = (walkRows.data ?? []) as unknown as TrendWalk[];
    items = openItems;
  }

  const week = workWeek(now);
  const walked = aisles.filter((a) => a.walks[0] && a.walks[0].walked_on >= week.start).length;
  const safety = items.filter((i) => i.safety);
  const issues = repeatIssues(history, now);
  const spots = repeatSpots(history, now);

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
          <section className="card">
            <h2>Repeat issues, last 4 weeks</h2>
            {issues.length === 0 && <p className="muted">Shows up once walks mark something as needing work.</p>}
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
            {spots.length === 0 && <p className="muted">Bays marked on two or more walks show here.</p>}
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
        <Link href="/setup/associates" className="btn-light">Associates</Link>
        <Link href="/setup/aisles" className="btn-light">Aisles</Link>
        <Link href="/setup" className="btn-light">Departments</Link>
        <Link href="/setup/wing-types" className="btn-light">Wing stack types</Link>
        <Link href="/settings" className="btn-light">Sign-in and PIN</Link>
      </nav>
      {hasPin && <form action={lockNow}><button className="btn-light w-full">Lock</button></form>}
    </main>
  );
}
