import { inAisle } from "@/lib/desk";
import { Link } from "@/components/Link";
import { notFound, redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { Tabs } from "@/components/Tabs";
import { SalesForm } from "@/components/SalesForm";
import { today } from "@/lib/dates";
import { draftFrom, pastMonths, periodLabel, periodTitle, reviewPeriod, type Kind, type SavedReview } from "@/lib/sales";
import { sortSpots, spotCode, type Spot } from "@/lib/spots";
import { pageUser } from "@/lib/supabase/server";

export default async function Review({ params, searchParams }: PageProps<"/sales/[aisleId]">) {
  const { aisleId } = await params;
  const supabase = await pageUser();
  const { data: aisle } = await supabase.from("aisles")
    .select("id, label, departments(*), assignments(role, end_date, associates(name))").eq("id", aisleId).eq("active", true).maybeSingle();
  if (!aisle) notFound();
  if ((aisle.departments as unknown as { sales_on?: boolean } | null)?.sales_on === false) redirect("/setup/sales");

  const query = await searchParams;
  const now = today();
  const { kind, start, choices } = reviewPeriod(query, now);

  const columns = "rank, position, spot_id, sales, comp, units, unit_comp";
  const [spotRows, review, history, skuRows] = await Promise.all([
    supabase.from("spots").select("id, kind, num, overhead_shelves, selling_shelves").eq("aisle_id", aisle.id).eq("active", true).eq("other_department", ""),
    supabase.from("sales_reviews").select(`data_as_of, sales_bays(${columns}), sales_skus(${columns}, sku)`)
      .eq("aisle_id", aisle.id).eq("kind", kind).eq("period_start", start).maybeSingle(),
    supabase.from("sales_reviews").select("kind, period_start").eq("aisle_id", aisle.id).order("period_start", { ascending: false }).limit(12),
    supabase.from("skus").select("sku, description").limit(1000),
  ]);
  const failed = spotRows.error ?? review.error ?? history.error ?? skuRows.error;
  if (failed) throw new Error(failed.message);

  const known = Object.fromEntries((skuRows.data ?? []).map((s) => [s.sku as string, s.description as string]));
  const found = review.data as unknown as SavedReview | null;
  const initial = draftFrom(found, known, now);

  const main = (aisle.assignments as unknown as { role: string; end_date: string | null; associates: { name: string } }[])
    .find((a) => a.role === "main" && !a.end_date);
  const link = (k: string, s: string) => `/sales/${aisle.id}?kind=${k}&start=${s}`;
  const older = (history.data ?? []).filter((r) => !choices.some((c) => c.kind === r.kind && c.start === r.period_start));

  return (
    <main className="page">
      <header className="band">
        {kind === "monthly" && pastMonths(now).includes(start)
          ? <Back href="/sales/past" label="Past months" />
          : <Back href="/sales" label="Sales review" />}
        <div>
          <h1>Sales review, {inAisle(aisle.label)}</h1>
          <p className="muted">Main: {main?.associates.name ?? "none"}</p>
        </div>
      </header>
      <Tabs label="Which review" tabs={choices.map((c) => ({
        href: link(c.kind, c.start), label: `${c.kind === "monthly" ? "Monthly" : "Weekly"}, ${c.note}`, sub: periodLabel(c.kind, c.start), on: c.kind === kind && c.start === start,
      }))} />
      <p className="muted">{found ? "Saved review for " : "New review for "}{periodTitle(kind, start)}.</p>
      <SalesForm key={`${kind}:${start}`} aisle={{ id: aisle.id, label: aisle.label }} kind={kind} start={start}
        bays={sortSpots((spotRows.data ?? []) as Spot[]).filter((s) => s.kind === "bay").map((s) => ({ id: s.id, code: spotCode(aisle.label, s.kind, s.num) }))}
        known={known} initial={initial} saved={!!query.saved} />
      {older.length > 0 && (
        <section className="card">
          <h2>Earlier reviews</h2>
          {older.map((r) => (
            <Link key={`${r.kind}:${r.period_start}`} href={link(r.kind, r.period_start)} className="underline">
              {periodLabel(r.kind as Kind, r.period_start)}
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
