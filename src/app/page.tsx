import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Icon } from "@/components/Icon";
import { Link } from "@/components/Link";
import { MiniAisle } from "@/components/MiniAisle";
import { OnHandsCard } from "@/components/OnHandsCard";
import { ProgressTile } from "@/components/ProgressTile";
import { shortDate, today, workWeek, monthName } from "@/lib/dates";
import { inAisle, isDesk } from "@/lib/desk";
import { previousFiscalMonth, salesDue } from "@/lib/fiscal";
import { sectionsDone } from "@/lib/sales";
import { reviewQuarter } from "@/lib/quarter";
import { loadQuarter } from "@/lib/quarter-data";
import { getDepartments } from "@/lib/department";
import { loadAudit } from "@/lib/audit-data";
import { loadAuditItems, loadOnHands, loadOpenItems, mapFlags, type OpenItem } from "@/lib/open-items";
import { sortAisles, sortSpots, type Spot } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";
import { walkDue, walkedThisWeek } from "@/lib/week-walks";

type Row = { id: string; label: string; layout: string; odd_start: number; even_start: number; spots: Spot[] };

export default async function Dashboard() {
  const supabase = await pageUser();
  const [{ list, current }, { data: hasPin }] = await Promise.all([getDepartments(supabase), supabase.rpc("has_pin")]);
  const now = today();
  const month = previousFiscalMonth(now).key;

  let aisles: Row[] = [];
  let items: OpenItem[] = [];
  let audit: Awaited<ReturnType<typeof loadAudit>> = [];
  let tagProblems = 0;
  let stock: Awaited<ReturnType<typeof loadOnHands>> = { skus: [], unnamed: [] };
  let reviewed = new Set<string>();
  let walked = new Set<string>();
  if (current) {
    const [aisleRows, openItems, walks, marks, tags, reviews, outOfStock] = await Promise.all([
      supabase.from("aisles")
        .select("id, label, layout, odd_start, even_start, spots(id, kind, num, overhead_shelves, selling_shelves, other_department)")
        .eq("department_id", current.id).eq("active", true).eq("spots.active", true).eq("spots.kind", "bay"),
      loadOpenItems(supabase, { department: current.id }),
      walkedThisWeek(supabase, current.id),
      loadAudit(supabase, current.id, workWeek(now).start),
      loadAuditItems(supabase, current.id),
      supabase.from("sales_reviews").select("aisle_id, sales_bays(rank), sales_skus(rank)").eq("kind", "monthly").eq("period_start", month),
      loadOnHands(supabase, current.id),
    ]);
    const failed = aisleRows.error ?? reviews.error;
    if (failed) throw new Error(failed.message);
    aisles = sortAisles((aisleRows.data ?? []) as unknown as Row[]);
    items = openItems;
    stock = outOfStock;
    walked = walks;
    audit = marks;
    tagProblems = tags.length;
    reviewed = new Set((reviews.data ?? []).filter((r) => sectionsDone(r.sales_bays, r.sales_skus) === 4).map((r) => r.aisle_id as string));
  }

  const quarter = reviewQuarter(now);
  const mapped = quarter.remind
    ? (await Promise.all(list.map(async (d) => ({ d, data: await loadQuarter(supabase, d.id, quarter.start) }))))
      .flatMap(({ d, data }) => (data?.items.length ? [{ d, total: data.items.length, done: data.items.filter((i) => i.reviewed).length }] : []))
    : [];

  const toWalk = aisles.filter((a) => !walked.has(a.id));
  const safety = items.filter((i) => i.safety);
  const flags = mapFlags(items);
  const audited = audit.filter((a) => a.checked === a.total).length;
  const unreviewed = aisles.filter((a) => !reviewed.has(a.id));
  const reviewNote = !unreviewed.length ? `${monthName(month)}, all done`
    : `${monthName(month)}, ${now > salesDue(now) ? "overdue" : "due this week"}`;

  return (
    <main className="page page-wide">
      <header className="band !gap-4">
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/" />}
        <div>
          <h1 className="!text-[40px] !leading-none">{aisles.length ? `${aisles.length - toWalk.length} of ${aisles.length} ${aisles.some(isDesk) ? "stops" : "aisles"} walked` : "Department walk"}</h1>
          <p className="muted mt-1.5">{shortDate(now)}{aisles.length ? `. ${walkDue(!toWalk.length, now)}` : ""}</p>
        </div>
      </header>
      {!hasPin && (
        <Link href="/settings" className="card !flex-row items-center justify-between font-semibold">Set a 4-digit PIN for quicker sign-in<Icon name="right" size={18} /></Link>
      )}

      {aisles.length > 0 ? (
        <div className="cols">
          <section aria-label="Aisles" className="card !gap-1.5">
            {[...aisles].reverse().map((a) => (
              <MiniAisle key={a.id} aisle={a} bays={sortSpots(a.spots)} flags={flags} walked={walked.has(a.id)}
                open={items.filter((i) => i.aisleId === a.id).length} />
            ))}
            <p className="flex flex-wrap gap-x-4 pb-1.5 pt-1 text-sm text-muted">
              {([["bg-amber", "Open item"], ["bg-danger", "Safety"], ["bg-[#9db4c9]", "Walked, clear"]] as const).map(([color, name]) => (
                <span key={name} className="flex items-center gap-1.5"><span className={`size-3 ${color}`} />{name}</span>
              ))}
            </p>
            {toWalk.length
              ? <Link href={`/walk/${toWalk[0].id}`} className="btn">Walk {inAisle(toWalk[0].label)}</Link>
              : <Link href="/walk" className="btn-light">Walk an aisle again</Link>}
          </section>
          <div className="flex min-w-0 flex-col gap-3 empty:hidden">
          {safety.length > 0 && (
            <Link href="/open" className="press flex items-center gap-3 rounded-xl bg-danger px-3.5 py-3 leading-snug text-white">
              <Icon name="warn" size={28} />
              <span className="min-w-0 flex-1">
                <strong>{safety.length} safety {safety.length === 1 ? "issue" : "issues"} open</strong><br />
                {[...new Set(safety.map((i) => i.where))].slice(0, 3).join(", ")}
              </span>
              <Icon name="right" size={20} />
            </Link>
          )}
          {mapped.some((m) => m.done < m.total) && (
            <section className={`card border-t-[6px] ${now > quarter.due ? "border-danger" : "border-amber"}`}>
              <h2>{quarter.ahead ? `New quarter starts ${shortDate(quarter.start)}` : "Review quarterly mapped items"}</h2>
              <p className="muted">Check end caps, wing stacks, stack-outs and clip strips, then update the maps. {now > quarter.due ? "Overdue, was due" : "Finish by"} {shortDate(quarter.due)}.</p>
              {mapped.map(({ d, done, total }) => <p key={d.id} className="font-semibold">{d.number} {d.name}: {done} of {total} reviewed</p>)}
              <Link href="/quarter" className="btn">Open quarterly list</Link>
            </section>
          )}
          <OnHandsCard stock={stock} />
          <div className="flex gap-3 empty:hidden">
            {audit.length > 0 && (
              <ProgressTile href="/audit" title="Bear tag audit" done={audited} total={audit.length}
                note={tagProblems ? `${tagProblems} tag ${tagProblems === 1 ? "problem" : "problems"} to fix` : "Aisles done this week"} />
            )}
            {current?.sales_on && (
              <ProgressTile href="/sales" title="Sales review" done={aisles.length - unreviewed.length} total={aisles.length} note={reviewNote} />
            )}
          </div>
          </div>
        </div>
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
