import { Back } from "@/components/Back";
import { ClearSalesDraft } from "@/components/ClearSalesDraft";
import { Link } from "@/components/Link";
import { loadMine } from "@/lib/associate/data";
import { loadMyPast } from "@/lib/associate/past";
import { today } from "@/lib/dates";
import { aisleName } from "@/lib/desk";
import { monthDates, monthTitle } from "@/lib/sales";

/** Months older than last month that were never finished. No due date. */
export default async function PastMonths({ searchParams }: PageProps<"/my/past">) {
  const { saved } = await searchParams;
  const { aisles } = await loadMine();
  const past = await loadMyPast(aisles.filter((a) => a.role === "main" && a.salesOn), today());
  return (
    <main className="page">
      <header className="band">
        <Back href="/my" label="Home" />
        <h1>Past months</h1>
      </header>
      {typeof saved === "string" && <ClearSalesDraft saved={saved} />}
      <p className="muted">{past.length ? "Catch up when you can. These no longer show as overdue." : "Nothing to catch up on."}</p>
      {past.map(({ aisle, month, parts }) => {
        const started = parts.some((p) => p.count);
        return (
          <section key={`${aisle.id}:${month}`} className="card">
            <h2>{monthTitle(month)}</h2>
            <p className="muted">{aisleName(aisle.label)} · {monthDates(month)}</p>
            <ul>
              {parts.map((p) => (
                <li key={p.name} className="flex justify-between gap-2 border-t border-line py-2">
                  <span className="font-semibold">{p.name}</span>
                  <span className={p.count ? "" : "text-muted"}>{p.count ? `✓ Done (${p.count} of 3)` : "Not entered"}</span>
                </li>
              ))}
            </ul>
            <Link href={`/my/sales?aisle=${aisle.id}&kind=monthly&start=${month}`} className="btn-light">
              {started ? "Finish" : "Enter"} {monthTitle(month)}
            </Link>
          </section>
        );
      })}
    </main>
  );
}
