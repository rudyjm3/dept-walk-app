import { Link } from "@/components/Link";
import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { lastMonth, monthName, today } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { sortAisles } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";

type Row = { id: string; label: string; sales_reviews: { id: string }[] };

export default async function Sales() {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const now = today();
  const month = lastMonth(now);
  let aisles: Row[] = [];
  if (current) {
    const { data, error } = await supabase.from("aisles").select("id, label, sales_reviews(id)")
      .eq("department_id", current.id).eq("active", true)
      .eq("sales_reviews.kind", "monthly").eq("sales_reviews.period_start", month);
    if (error) throw new Error(error.message);
    aisles = sortAisles((data ?? []) as unknown as Row[]);
  }
  const late = Number(now.slice(8)) > 7;

  return (
    <main className="page">
      <header className="band">
        <Back />
        <div>
          <h1>Sales review</h1>
          <p className="muted">{monthName(month)} is due in the first week of {monthName(now)}. Weekly reviews are optional.</p>
        </div>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/sales" />}
      </header>
      <section className="card">
        {aisles.length === 0 && <p className="muted">Add aisles first.</p>}
        {aisles.map((a) => {
          const done = a.sales_reviews.length > 0;
          return (
            <Link key={a.id} href={`/sales/${a.id}`} className="flex min-h-11 items-center justify-between gap-2 border-t border-line pt-2">
              <strong>Aisle {a.label}</strong>
              <span className={done ? "text-ink" : late ? "font-semibold text-danger" : "text-warn"}>
                {done ? "Done" : late ? "Overdue" : "Due"}
              </span>
            </Link>
          );
        })}
      </section>
    </main>
  );
}
