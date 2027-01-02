import { aisleName } from "@/lib/desk";
import { Link } from "@/components/Link";
import { Back } from "@/components/Back";
import { SalesOff } from "@/components/SalesOff";
import { Icon } from "@/components/Icon";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { monthName, shortDate, today } from "@/lib/dates";
import { previousFiscalMonth, salesDue } from "@/lib/fiscal";
import { sectionsDone } from "@/lib/sales";
import { loadPastReviews } from "@/lib/past-reviews";
import { getDepartments } from "@/lib/department";
import { sortAisles } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";

type Row = { id: string; label: string; sales_reviews: { sales_bays: { rank: string }[]; sales_skus: { rank: string }[] }[] };

export default async function Sales() {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const now = today();
  const month = previousFiscalMonth(now).key;
  let aisles: Row[] = [];
  if (current?.sales_on) {
    const { data, error } = await supabase.from("aisles").select("id, label, sales_reviews(sales_bays(rank), sales_skus(rank))")
      .eq("department_id", current.id).eq("active", true)
      .eq("sales_reviews.kind", "monthly").eq("sales_reviews.period_start", month);
    if (error) throw new Error(error.message);
    aisles = sortAisles((data ?? []) as unknown as Row[]);
  }
  const past = current?.sales_on ? await loadPastReviews(supabase, current.id, now) : [];
  const pastCount = past.reduce((n, a) => n + a.months.length, 0);
  const due = salesDue(now);
  const late = now > due;

  return (
    <main className="page page-wide">
      <header className="band">
        <Back />
        <div>
          <h1>Sales review</h1>
          {current?.sales_on !== false && <p className="muted">{monthName(month)} is due by {shortDate(due)}. Weekly reviews are optional.</p>}
        </div>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/sales" />}
      </header>
      {current && !current.sales_on ? <SalesOff /> : aisles.length === 0 && <p className="card muted">Add aisles first.</p>}
      <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
        {[...aisles].reverse().map((a) => {
          const review = a.sales_reviews[0];
          const parts = sectionsDone(review?.sales_bays, review?.sales_skus);
          const done = parts === 4;
          return (
            <Link key={a.id} href={`/sales/${a.id}`} className={`press flex min-h-16 items-center gap-3 rounded-xl px-3.5 ${done ? "bg-ink text-white" : "bg-white"}`}>
              <span className="min-w-9 font-display text-[34px] font-bold leading-none"><span className="sr-only">{aisleName(a.label)}</span><span aria-hidden>{a.label}</span></span>
              <span className={`flex-1 font-semibold ${done ? "" : late ? "text-danger" : "text-warn"}`}>{done ? "Done" : `${late ? "Overdue" : "Due"}${parts ? ` · ${parts} of 4 done` : ""}`}</span>
              <Icon name={done ? "check" : "right"} size={done ? 26 : 20} width={done ? 3 : 2} />
            </Link>
          );
        })}
      </div>
      {pastCount > 0 && (
        <Link href="/sales/past" className="card press !flex-row items-center justify-between">
          <span className="flex min-w-0 flex-col">
            <span className="text-[17px] font-bold">Past months to finish: {pastCount}</span>
            <span className="muted">{past.length} {past.length === 1 ? "aisle" : "aisles"}</span>
          </span>
          <Icon name="right" size={20} />
        </Link>
      )}
    </main>
  );
}
