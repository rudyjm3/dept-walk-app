import { AssistCard } from "@/components/AssistCard";
import { Link } from "@/components/Link";
import { Tabs } from "@/components/Tabs";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { addDays, shortDate, today, workWeek } from "@/lib/dates";
import { allRows } from "@/lib/all-rows";
import { getDepartments } from "@/lib/department";
import { inPeriod, period, PERIODS } from "@/lib/periods";
import { pageUser } from "@/lib/supabase/server";
import { AUDIT_PLACE, loadProducts, type FlagRow } from "@/lib/open-items";
import { issueName } from "@/lib/tags";
import { formatSku } from "@/lib/sku";
import { onHands, repeatSpots, safetyBays, topProblems, type TrendFlag, type TrendWalk } from "@/lib/trends";
import type { AssocWeek, DeptWeek } from "@/lib/week-stats";

export default async function Results({ searchParams }: PageProps<"/results">) {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const now = today();
  const range = period((await searchParams).period, now);

  let history: TrendWalk[] = [];
  let flags: TrendFlag[] = [];
  let deptWeeks: DeptWeek[] = [];
  let assocWeeks: AssocWeek[] = [];
  const names = new Map<string, string>();
  if (current) {
    const department = current.id;
    // Far enough back for the chart as well as the period.
    const eightWeeks = addDays(workWeek(now).start, -56);
    const since = range.from < eightWeeks ? range.from : eightWeeks;
    const [flagRows, walkRows, totals, rows, people] = await Promise.all([
      // Everything open now, and anything completed since the period before began.
      allRows((from, to) => supabase.from("flags")
        .select("spot_id, place, issues, sku, skus, created_at, open_since, fixed_at, spots!inner(kind, num, active, aisles!inner(label, department_id))")
        .eq("spots.aisles.department_id", department).eq("spots.active", true).neq("place", AUDIT_PLACE)
        .or(`fixed_at.is.null,fixed_at.gte.${range.previous.from}`).order("id").range(from, to)),
      allRows((from, to) => supabase.from("walks")
        .select("walked_on, aisles!inner(label, department_id), walk_checks(check_key, walk_check_spots(carried, spots(kind, num)))")
        .eq("aisles.department_id", department).gte("walked_on", since < range.previous.from ? since : range.previous.from)
        .order("id").range(from, to)),
      allRows((from, to) => supabase.from("dept_assist_weeks").select("week_start, scanned, claimed, completed, expired")
        .eq("department_id", department).gte("week_start", since).order("week_start").range(from, to)),
      allRows((from, to) => supabase.from("associate_weeks").select("week_start, associate_id, assists, packdowns")
        .eq("department_id", department).gte("week_start", since).order("week_start").order("associate_id").range(from, to)),
      supabase.from("associates").select("id, name"),
    ]);
    if (people.error) throw new Error(people.error.message);
    flags = flagRows as unknown as TrendFlag[];
    history = walkRows as unknown as TrendWalk[];
    deptWeeks = totals as DeptWeek[];
    assocWeeks = rows as AssocWeek[];
    for (const p of people.data ?? []) names.set(p.id, p.name);
  }

  const problems = topProblems(flags, range, range.previous);
  const unsafe = safetyBays(flags);
  const out = flags.filter((f) => !f.fixed_at && f.issues.map(issueName).includes("Out of stock"));
  const products = await loadProducts(supabase, out as unknown as FlagRow[]);
  const stock = onHands(out.map((f) => ({ ...f, holds: products.get(f.place ?? "")?.own })));
  const spots = repeatSpots(history, range.to);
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
      {unsafe.length > 0 && (
        <section className="rounded-xl border-[1.5px] border-danger bg-danger-soft p-3.5">
          <h2 className="!text-xl text-danger">Safety: {unsafe.length} {unsafe.length === 1 ? "bay" : "bays"} open</h2>
          <p>{unsafe.join(", ")}</p>
        </section>
      )}
      <section className="card">
        <h2>On-hands to correct</h2>
        {stock.skus.length === 0 && stock.unnamed.length === 0 ? <p className="muted">Nothing is marked out of stock.</p> : (
          <>
            <p className="text-lg font-bold"><span className="text-4xl">{stock.skus.length}</span> out of stock {stock.skus.length === 1 ? "SKU" : "SKUs"}</p>
            {stock.unnamed.length > 0 && <p className="muted">No SKU saved: {stock.unnamed.join(", ")}</p>}
            {stock.skus.length > 0 && (
              <details>
                <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Show SKUs</summary>
                {stock.skus.map((k) => (
                  <div key={k.sku} className="border-t border-line py-2">
                    <p className="font-bold">{k.places.join(", ")}</p>
                    <p>SKU {formatSku(k.sku)} {k.description}</p>
                  </div>
                ))}
              </details>
            )}
            <Link href="/open" className="btn text-center">Go to open items</Link>
          </>
        )}
      </section>
      <section className="card">
        <h2>Top problems</h2>
        {problems.length === 0 && <p className="muted">Nothing was open in this period.</p>}
        {problems.map((p) => (
          <div key={p.label} className="border-t border-line pt-2.5">
            <div className="flex justify-between gap-2 text-lg font-bold"><span>{p.label}</span><span className="whitespace-nowrap">{p.bays} {p.bays === 1 ? "bay" : "bays"}</span></div>
            <p className="muted">{p.bays === p.before ? "Same as before" : `${p.bays < p.before ? "Down" : "Up"} from ${p.before}`} · {p.fresh} new, {p.earlier} from before</p>
          </div>
        ))}
      </section>
      <section className="card">
        <h2>Bays that keep coming back</h2>
        {spots.length === 0 && <p className="muted">No bay was tagged in two or more of the last 8 weeks.</p>}
        {spots.map((s) => (
          <div key={s.code} className="border-t border-line pt-2.5">
            <div className="flex justify-between gap-2 text-lg font-bold"><span>{s.code}</span><span>{s.weeks} weeks</span></div>
            <p className="muted">{s.tag}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
