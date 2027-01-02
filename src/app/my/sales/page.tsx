import { Back } from "@/components/Back";
import { Link } from "@/components/Link";
import { SalesForm } from "@/components/SalesForm";
import { Tabs } from "@/components/Tabs";
import { loadMine } from "@/lib/associate/data";
import { mine } from "@/lib/associate/session";
import { today } from "@/lib/dates";
import { aisleName } from "@/lib/desk";
import { draftFrom, pastMonths, periodLabel, periodTitle, reviewPeriod, type SavedReview } from "@/lib/sales";
import { sortSpots, spotCode, type Spot } from "@/lib/spots";
import { saveMyReview } from "../actions";

type Review = { spots: Spot[]; review: SavedReview | null; known: Record<string, string> };

export default async function MySales({ searchParams }: PageProps<"/my/sales">) {
  const query = await searchParams;
  const { aisles } = await loadMine();
  const mains = aisles.filter((a) => a.role === "main");
  const main = mains.filter((a) => a.salesOn);
  const aisle = main.find((a) => a.id === query.aisle) ?? main[0];
  const now = today();
  const { kind, start, choices } = reviewPeriod(query, now);
  // Only the month and week that are due can be filled in here.
  // Apart from those, a past month that was never finished can be.
  const past = kind === "monthly" && pastMonths(now).includes(start);
  const due = past ? start : choices.find((c) => c.kind === kind)!.start;
  const data = aisle ? await mine<Review | null>("associate_review", { p_aisle: aisle.id, p_kind: kind, p_start: due }) : null;
  const link = (a: string, k: string) => `/my/sales?aisle=${a}&kind=${k}`;

  return (
    <main className="page">
      <header className="band">
        {past && <Back href="/my/past" label="Past months" />}
        <div>
          <h1>Top and bottom</h1>
          {aisle && <p className="text-[#c6d5e4]">{aisleName(aisle.label)}</p>}
        </div>
      </header>
      {!aisle || !data ? <p className="card">{mains.length ? "Sales numbers are turned off for your department." : "No aisle is assigned to you as main."}</p> : (
        <>
          {!past && main.length > 1 && (
            <div className="flex gap-2">
              {main.map((a) => <Link key={a.id} href={link(a.id, kind)} aria-current={a.id === aisle.id} className={`chip flex-1 ${a.id === aisle.id ? "!border-ink !bg-ink !text-white" : ""}`}>{aisleName(a.label)}</Link>)}
            </div>
          )}
          {!past && <Tabs label="Which review" tabs={choices.map((c) => ({
            href: link(aisle.id, c.kind), label: `${c.kind === "monthly" ? "Monthly" : "Weekly"}, ${c.note}`, sub: periodLabel(c.kind, c.start), on: c.kind === kind,
          }))} />}
          <p className="muted">{data.review ? "Saved for " : "New for "}{periodTitle(kind, due)}.</p>
          <SalesForm key={`${aisle.id}:${kind}:${due}`} aisle={{ id: aisle.id, label: aisle.label }} kind={kind} start={due}
            bays={sortSpots(data.spots).filter((s) => s.kind === "bay").map((s) => ({ id: s.id, code: spotCode(aisle.label, s.kind, s.num) }))}
            known={data.known} initial={draftFrom(data.review, data.known, now)} saved={!!query.saved && start === due} save={saveMyReview} />
        </>
      )}
    </main>
  );
}
