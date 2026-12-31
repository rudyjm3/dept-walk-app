import { notFound } from "next/navigation";
import { StockForm } from "@/components/associate/StockForm";
import { Back } from "@/components/Back";
import { loadMine } from "@/lib/associate/data";

export default async function NoStock({ params, searchParams }: PageProps<"/my/stock/[flagId]">) {
  const { flagId } = await params;
  const help = !!(await searchParams).help;
  const { aisles } = await loadMine();
  const item = aisles.flatMap((a) => a.items).find((i) => i.flagId === flagId && !i.done);
  if (!item) notFound();
  // A clip strip or wing stack already says what it holds, and one already out may have its SKU.
  const needsSku = !item.out && !/^(strip|stack):|^walk:(clip_strips|wing_stacks)$/.test(item.flagPlace ?? "");

  return (
    <main className="page">
      <header className="band">
        <Back href={help ? "/my/list?help=1" : "/my/list"} label="List" />
        <div>
          <h1>No stock</h1>
          <p className="text-[#c6d5e4]">{[item.where, item.place].filter(Boolean).join(" · ")}</p>
        </div>
      </header>
      {item.note && <p className="card">{item.note}</p>}
      {/* Starts over whenever what is saved changes, so a form kept from before cannot show old or empty boxes. */}
      <StockForm key={JSON.stringify([item.key, item.stock])} id={item.key} help={help} needsSku={needsSku} due={item.stock?.due ?? ""} noDue={!!item.stock?.noDue} comment={item.stock?.comment ?? ""} />
      <p className="muted">The item stays on the list as out of stock until your supervisor corrects the on-hands.</p>
    </main>
  );
}
