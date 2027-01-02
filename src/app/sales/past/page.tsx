import { Back } from "@/components/Back";
import { ClearSalesDraft } from "@/components/ClearSalesDraft";
import { SalesOff } from "@/components/SalesOff";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Link } from "@/components/Link";
import { today } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { aisleName } from "@/lib/desk";
import { loadPastReviews } from "@/lib/past-reviews";
import { monthTitle } from "@/lib/sales";
import { pageUser } from "@/lib/supabase/server";

export default async function PastSales({ searchParams }: PageProps<"/sales/past">) {
  const { saved } = await searchParams;
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const aisles = current?.sales_on ? await loadPastReviews(supabase, current.id, today()) : [];
  return (
    <main className="page">
      <header className="band">
        <Back href="/sales" label="Sales review" />
        <h1>Past months</h1>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/sales/past" />}
      </header>
      {typeof saved === "string" && <ClearSalesDraft saved={saved} />}
      {current && !current.sales_on ? <SalesOff /> : <p className="muted">{aisles.length ? "Older than last month and not finished. No due date." : "Nothing to catch up on."}</p>}
      {aisles.map((a) => (
        <section key={a.id} className="card !gap-0">
          <h2>{aisleName(a.label)}</h2>
          {a.months.map(({ month, done }) => (
            <Link key={month} href={`/sales/${a.id}?kind=monthly&start=${month}`} className="press flex min-h-14 items-center justify-between gap-2 border-t border-line py-2">
              <span className="flex flex-col">
                <strong>{monthTitle(month)}</strong>
                <span className="muted">{done ? `${done} of 4 done` : "Not entered"}</span>
              </span>
              <span className="font-bold text-brand">Enter</span>
            </Link>
          ))}
        </section>
      ))}
    </main>
  );
}
