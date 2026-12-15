import Link from "next/link";
import { notFound } from "next/navigation";
import { Back } from "@/components/Back";
import { SalesForm } from "@/components/SalesForm";
import { addDays, lastMonth, today, workWeek } from "@/lib/dates";
import { commas, EMPTY_BAY, EMPTY_SKU, NUMBERS, periodLabel, type Draft, type Kind, type Rank } from "@/lib/sales";
import { formatSku } from "@/lib/sku";
import { sortSpots, spotCode, type Spot } from "@/lib/spots";
import { requireUser } from "@/lib/supabase/server";

type Line = { rank: Rank; position: number; spot_id: string; sku?: string } & Record<(typeof NUMBERS)[number], number | null>;

export default async function Review({ params, searchParams }: PageProps<"/sales/[aisleId]">) {
  const { aisleId } = await params;
  const supabase = await requireUser();
  const { data: aisle } = await supabase.from("aisles")
    .select("id, label, assignments(role, end_date, associates(name))").eq("id", aisleId).eq("active", true).maybeSingle();
  if (!aisle) notFound();

  const query = await searchParams;
  const now = today();
  const kind: Kind = query.kind === "weekly" ? "weekly" : "monthly";
  const fallback = kind === "weekly" ? addDays(workWeek(now).start, -7) : lastMonth(now);
  const asked = typeof query.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.start) ? query.start : fallback;
  const start = kind === "weekly" ? workWeek(asked).start : `${asked.slice(0, 7)}-01`;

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
  const found = review.data as unknown as { data_as_of: string; sales_bays: Line[]; sales_skus: Line[] } | null;
  const figures = (l: Line) => Object.fromEntries(NUMBERS.map((k) => [k, l[k] === null ? "" : commas(String(l[k]))])) as Record<(typeof NUMBERS)[number], string>;
  const of = (lines: Line[], rank: Rank) => lines.filter((l) => l.rank === rank).sort((a, b) => a.position - b.position);
  const bayLines = (rank: Rank) => {
    const lines = of(found?.sales_bays ?? [], rank).map((l) => ({ spot: l.spot_id, ...figures(l) }));
    return lines.length ? lines : [EMPTY_BAY];
  };
  const skuLines = (rank: Rank) => {
    const lines = of(found?.sales_skus ?? [], rank)
      .map((l) => ({ spot: l.spot_id, sku: formatSku(l.sku!), description: known[l.sku!] ?? "", ...figures(l) }));
    return lines.length ? lines : [EMPTY_SKU];
  };
  const allowed = new Set((spotRows.data ?? []).map((s) => s.id as string));
  const ours = <T extends { spot: string }>(lines: T[]) => lines.map((l) => (allowed.has(l.spot) ? l : { ...l, spot: "" }));
  const initial: Draft = {
    asOf: found?.data_as_of ?? now,
    bays: { top: ours(bayLines("top")), bottom: ours(bayLines("bottom")) },
    skus: { top: ours(skuLines("top")), bottom: ours(skuLines("bottom")) },
  };

  const main = (aisle.assignments as unknown as { role: string; end_date: string | null; associates: { name: string } }[])
    .find((a) => a.role === "main" && !a.end_date);
  const link = (k: string, s: string) => `/sales/${aisle.id}?kind=${k}&start=${s}`;
  const choices = [
    { kind: "monthly" as Kind, start: lastMonth(now), note: "required" },
    { kind: "weekly" as Kind, start: addDays(workWeek(now).start, -7), note: "optional" },
  ];
  const older = (history.data ?? []).filter((r) => !choices.some((c) => c.kind === r.kind && c.start === r.period_start));

  return (
    <main className="page">
      <Back href="/sales" label="Sales review" />
      <div>
        <h1>Sales review: Aisle {aisle.label}</h1>
        <p className="muted">Main: {main?.associates.name ?? "none"}</p>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {choices.map((c) => (
          <Link key={c.kind} href={link(c.kind, c.start)} aria-current={c.kind === kind && c.start === start ? "page" : undefined}
            className={`chip flex-col text-center ${c.kind === kind && c.start === start ? "!border-[#0f5f52] !bg-[#0f5f52] text-white" : ""}`}>
            <span className="capitalize">{c.kind} ({c.note})</span>
            <span className="text-xs">{periodLabel(c.kind, c.start)}</span>
          </Link>
        ))}
      </div>
      <p className="muted">{found ? "Saved review for " : "New review for "}{periodLabel(kind, start)}.</p>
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
