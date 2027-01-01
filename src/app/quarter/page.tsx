import { Back } from "@/components/Back";
import { DepartmentSwitcher } from "@/components/DepartmentSwitcher";
import { Link } from "@/components/Link";
import { shortDate, today } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { aisleName } from "@/lib/desk";
import { reviewQuarter } from "@/lib/quarter";
import { loadQuarter, type Mark } from "@/lib/quarter-data";
import { formatSku } from "@/lib/sku";
import { pageUser } from "@/lib/supabase/server";

const NAMES: Record<Mark, string> = { EC: "End caps", WS: "Wing stacks", SO: "Stack-outs", CS: "Clip strips" };
const LOCATION = { home: "Home", secondary: "Secondary", none: "No location yet" };

export default async function Quarter() {
  const supabase = await pageUser();
  const { list, current } = await getDepartments(supabase);
  const quarter = reviewQuarter(today());
  const data = current ? await loadQuarter(supabase, current.id, quarter.start) : { items: [], unmarked: [] };
  const items = data?.items ?? [];
  const aisles = [...new Set(items.map((i) => i.aisleId))];

  return (
    <main className="page">
      <header className="band">
        <Back />
        <div>
          <h1>Quarterly review</h1>
          <p className="muted">Quarter starting {shortDate(quarter.start)}. {items.filter((i) => i.reviewed).length} of {items.length} reviewed.</p>
        </div>
        {current && <DepartmentSwitcher list={list} currentId={current.id} back="/quarter" />}
      </header>
      {!data && <p className="card">This needs a database update that has not been applied yet.</p>}
      {data && (
        <>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(NAMES) as Mark[]).map((mark) => (
              <span key={mark} className="rounded-lg bg-white px-3 py-2 text-[15px] font-semibold">{items.filter((i) => i.mark === mark).length} {NAMES[mark].toLowerCase()}</span>
            ))}
          </div>
          {items.length === 0 && <p className="card muted">Nothing is marked as quarterly mapped. Give a wing stack or clip strip a CMAP type, or mark an end cap below.</p>}
          {aisles.map((id) => (
            <section key={id} className="card !gap-0">
              <h2>{aisleName(items.find((i) => i.aisleId === id)!.aisle)}</h2>
              {items.filter((i) => i.aisleId === id).map((i) => (
                <Link key={`${i.kind}:${i.id}`} href={`/quarter/${i.kind}/${i.id}`} className="press flex min-h-16 items-center gap-3 border-t border-line py-2">
                  <span className="flex size-10 flex-none items-center justify-center rounded-md bg-ink font-display text-lg font-bold text-white">{i.mark}</span>
                  <span className="min-w-0 flex-1">
                    <strong>{i.code}{i.number ? ` · ${i.mark}-${i.number}` : ""}</strong>
                    <span className="muted block break-words text-[15px]">
                      {i.skus.length ? i.skus.map(formatSku).join(", ") : "No SKU yet"}{i.location ? ` · ${LOCATION[i.location]}` : ""}
                    </span>
                  </span>
                  <span className={i.reviewed ? "font-bold text-ink" : "font-bold text-brand"}>{i.reviewed ? "✓" : "Review"}</span>
                </Link>
              ))}
            </section>
          ))}
          {data.unmarked.length > 0 && (
            <details className="card">
              <summary className="min-h-11 cursor-pointer py-2 font-semibold">Mark an end cap as quarterly ({data.unmarked.length})</summary>
              <div className="grid grid-cols-3 gap-2">
                {data.unmarked.map((c) => <Link key={c.id} href={`/quarter/cap/${c.id}`} className="chip">{c.code}</Link>)}
              </div>
            </details>
          )}
        </>
      )}
    </main>
  );
}
