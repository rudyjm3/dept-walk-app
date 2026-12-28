import Link from "next/link";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { shortDate, today, workWeek, lastMonth, monthName } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { loadAudit } from "@/lib/audit-data";
import { loadAuditItems, loadOpenItems, type OpenItem } from "@/lib/open-items";
import { sortAisles } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";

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
  let audit: Awaited<ReturnType<typeof loadAudit>> = [];
  let tagProblems = 0;
  let reviewed = new Set<string>();
  if (current) {
    const [aisleRows, openItems] = await Promise.all([
      supabase.from("aisles")
        .select("id, label, assignments(role, end_date, associates(name)), walks(id, walked_on)")
        .eq("department_id", current.id).eq("active", true)
        .order("walked_on", { referencedTable: "walks", ascending: false })
        .order("created_at", { referencedTable: "walks", ascending: false })
        .limit(1, { referencedTable: "walks" }),
      loadOpenItems(supabase, { department: current.id }),
    ]);
    if (aisleRows.error) throw new Error(aisleRows.error.message);
    aisles = sortAisles((aisleRows.data ?? []) as unknown as Row[]);
    items = openItems;

    const [marks, tags, reviews] = await Promise.all([
      loadAudit(supabase, current.id, workWeek(now).start),
      loadAuditItems(supabase, current.id),
      supabase.from("sales_reviews").select("aisle_id").eq("kind", "monthly").eq("period_start", lastMonth(now)),
    ]);
    if (reviews.error) throw new Error(reviews.error.message);
    audit = marks;
    tagProblems = tags.length;
    reviewed = new Set((reviews.data ?? []).map((r) => r.aisle_id as string));
  }

  const week = workWeek(now);
  const walked = aisles.filter((a) => a.walks[0] && a.walks[0].walked_on >= week.start).length;
  const safety = items.filter((i) => i.safety);
  const audited = audit.filter((a) => a.checked === a.total).length;
  const unreviewed = aisles.filter((a) => !reviewed.has(a.id));

  return (
    <main className="page">
      <header className="band">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">{shortDate(now)}</p>
        </div>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/" />}
      </header>
      {!hasPin && <Link href="/settings" className="card muted">Set a 4-digit PIN for quicker sign-in →</Link>}

      {aisles.length > 0 ? (
        <>
          {safety.length > 0 && (
            <Link href="/open" className="card !border-2 !border-danger">
              <strong className="text-danger">{safety.length} safety {safety.length === 1 ? "issue" : "issues"} open</strong>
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
            <section className={`card ${audited < audit.length ? "!border-2 !border-warn" : ""}`}>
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
          <section className={`card ${unreviewed.length ? "!border-2 !border-warn" : ""}`}>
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
                <div key={a.id} className="flex items-center justify-between gap-2 border-t border-line pt-2">
                  <Link href={`/walk/${a.id}`}>
                    <strong>Aisle {a.label}</strong> · {main?.associates.name ?? "No main"}
                    <br /><span className={open ? "text-sm font-semibold text-warn" : "muted"}>{open} open</span>
                  </Link>
                  <span className="flex items-center gap-3">
                    {last ? <Link href={`/walks/${last.id}`} className="muted underline">{shortDate(last.walked_on)}</Link> : <span className="muted">Not walked</span>}
                    <Link href={`/aisles/${a.id}`} className="btn-light !min-h-9 text-sm">Map</Link>
                  </span>
                </div>
              );
            })}
          </section>
        </>
      ) : (
        <section className="card">
          <h2>Start with setup</h2>
          <p className="muted">{current ? "Add this department's aisles, then your associates." : "Add your departments first."}</p>
          <Link href={current ? "/setup/aisles" : "/setup"} className="btn">{current ? "Add aisles" : "Add a department"}</Link>
        </section>
      )}

    </main>
  );
}
