import { Link } from "@/components/Link";
import { ClearSalesDraft } from "@/components/ClearSalesDraft";
import { SubmitButton } from "@/components/SubmitButton";
import { Tags } from "@/components/Tags";
import { TopBottomCard } from "@/components/TopBottomCard";
import { loadMine } from "@/lib/associate/data";
import { loadMyPast } from "@/lib/associate/past";
import type { MyAisle } from "@/lib/associate/view";
import { mine } from "@/lib/associate/session";
import { monthName, today } from "@/lib/dates";
import { aisleName } from "@/lib/desk";
import { previousFiscalMonth, salesDue } from "@/lib/fiscal";
import { sections, type SavedReview } from "@/lib/sales";
import { associateSignOut } from "./actions";

const HANDFUL = 3;

function AisleCard({ aisle: a }: { aisle: MyAisle }) {
  const help = a.role === "support";
  const open = a.items.filter((i) => !i.done);
  return (
    <section className="card">
      <p className="muted">{help ? `You support · Main: ${a.main ?? "nobody"}` : "Your aisle"}</p>
      <h2>{aisleName(a.label)}</h2>
      <p className="text-lg font-bold">{open.length} to fix{!help && a.items.length > 0 && <span className="muted font-normal"> · {a.done} of {a.items.length} done this week</span>}</p>
      {open.slice(0, HANDFUL).map((i) => (
        <div key={i.key} className="flex flex-col gap-1 border-t border-line pt-2">
          <p><strong>{i.where}</strong>{i.place && ` · ${i.place}`}</p>
          <div className="flex flex-wrap gap-1.5"><Tags tags={i.tags} /></div>
        </div>
      ))}
      <Link href={help ? "/my/list?help=1" : "/my/list"} className={help ? "btn-light" : "btn"}>
        {help ? `View full list (${open.length}) and help out` : `View full list (${open.length})`}
      </Link>
    </section>
  );
}

export default async function Home({ searchParams }: PageProps<"/my">) {
  const { saved } = await searchParams;
  const { me, aisles } = await loadMine();
  const main = aisles.filter((a) => a.role === "main");
  const now = today();
  const month = previousFiscalMonth(now).key;
  const due = salesDue(now);
  const selling = main.filter((a) => a.salesOn);
  const unfinished = (await Promise.all(selling.map(async (a) => {
    const data = await mine<{ review: SavedReview | null } | null>("associate_review", { p_aisle: a.id, p_kind: "monthly", p_start: month });
    const parts = sections(data?.review?.sales_bays, data?.review?.sales_skus);
    return data && parts.some((p) => !p.count) ? { aisle: a, parts } : null;
  }))).filter((x) => x !== null);
  const support = aisles.filter((a) => a.role === "support");
  const helpers = [...new Set(main.flatMap((a) => a.supports))];
  const department = aisles[0]?.department;
  const past = await loadMyPast(selling, now);
  const pastNames = [...new Set(past.map((p) => monthName(p.month)))];
  return (
    <main className="page page-wide">
      <header className="band">
        <div>
          <h1>Hi {me.name.split(" ")[0]}</h1>
          {department && <p className="text-[#c6d5e4]">{department.name} {department.number}</p>}
        </div>
      </header>
      {typeof saved === "string" && <ClearSalesDraft saved={saved} />}
      <div className="cols">
      {unfinished.map(({ aisle: a, parts }) => (
        <TopBottomCard key={a.id} month={month} due={due} late={now > due} parts={parts}
          aisle={aisleName(a.label)} href={`/my/sales?aisle=${a.id}&kind=monthly`} />
      ))}
      {past.length > 0 && (
        <Link href="/my/past" className="card press !flex-row items-center justify-between">
          <span className="flex min-w-0 flex-col">
            <span className="text-[17px] font-bold">{past.length} past {past.length === 1 ? "month" : "months"} to finish</span>
            <span className="muted">{pastNames.length > 3 ? `${pastNames.slice(0, 3).join(", ")} and more` : pastNames.join(", ")}</span>
          </span>
          <span aria-hidden className="text-2xl text-muted">›</span>
        </Link>
      )}
      {aisles.length === 0 && <p className="card">No aisle is assigned to you yet. Ask your supervisor.</p>}
      {main.map((a) => <AisleCard key={a.id} aisle={a} />)}
      {main.length > 0 && (
        <section className="card">
          <p className="muted">Your support</p>
          <h2>{helpers.join(", ") || "Nobody assigned"}</h2>
        </section>
      )}
      {support.map((a) => <AisleCard key={a.id} aisle={a} />)}
      </div>
      <Link href="/my/pin" className="btn-light">Change my PIN</Link>
      <form action={associateSignOut} className="grid">
        <SubmitButton busy="Signing out…" className="btn-light">Sign out</SubmitButton>
      </form>
    </main>
  );
}
