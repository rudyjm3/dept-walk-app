import { notFound } from "next/navigation";
import { StockForm } from "@/components/associate/StockForm";
import { Back } from "@/components/Back";
import { Link } from "@/components/Link";
import { loadMine } from "@/lib/associate/data";
import { formatSku } from "@/lib/sku";
import { skuStock, stockSkus, stockWords } from "@/lib/stock-info";

export default async function NoStock({ params, searchParams }: PageProps<"/my/stock/[flagId]">) {
  const { flagId } = await params;
  const query = await searchParams;
  const help = !!query.help;
  const { aisles } = await loadMine();
  const item = aisles.flatMap((a) => a.items).find((i) => i.flagId === flagId && !i.done);
  if (!item) notFound();
  // A clip strip or wing stack already says what it holds, and one already out may have its SKU.
  const needsSku = !item.out && !/^(strip|stack):|^walk:(clip_strips|wing_stacks)$/.test(item.flagPlace ?? "");

  const skus = item.out && item.stock ? stockSkus(item.stock).filter((k) => k.sku) : [];
  // `sku` picks one to change, or "new" for another. With just one listed, that one is ready to change.
  const picked = typeof query.sku === "string" ? query.sku : skus.length === 1 ? skus[0].sku : skus.length ? "" : "new";
  const edit = skus.find((k) => k.sku === picked);
  const list = help ? "/my/list?help=1" : "/my/list";
  const here = `/my/stock/${flagId}`;
  const at = (sku: string) => `${here}?sku=${sku}${help ? "&help=1" : ""}`;
  // With several, Cancel goes back to choosing one.
  const cancel = typeof query.sku === "string" && skus.length > 1 ? `${here}${help ? "?help=1" : ""}` : list;

  return (
    <main className="page">
      <header className="band">
        <Back href={list} label="List" />
        <div>
          <h1>No stock</h1>
          <p className="text-[#c6d5e4]">{[item.where, item.place].filter(Boolean).join(" · ")}</p>
        </div>
      </header>
      {skus.length > 0 ? (
        <section className="card !gap-3">
          <h2>Out of stock here</h2>
          {skus.map((k) => {
            const said = skuStock(item.stock!, k.sku);
            return (
              <div key={k.sku} className={`flex items-start gap-3 rounded-lg border-[1.5px] p-3 ${k.sku === picked ? "border-ink bg-ground" : "border-line"}`}>
                <div className="min-w-0 flex-1 break-words">
                  <p className="text-lg font-bold">SKU {formatSku(k.sku)}</p>
                  {k.description && <p>{k.description}</p>}
                  <p className="mt-1 font-semibold">{stockWords({ ...said, comment: "" }) || "No date entered"}</p>
                  {said.comment && <p className="muted">“{said.comment}”</p>}
                </div>
                {k.sku !== picked && <Link href={at(k.sku)} className="chip flex-none">Edit</Link>}
              </div>
            );
          })}
          {picked !== "new" && <Link href={at("new")} className="btn-light">Add another SKU</Link>}
        </section>
      ) : item.note && <p className="card">{item.note}</p>}
      {(edit || picked === "new") && (
        // Starts over whenever which SKU, or what is saved for it, changes.
        <StockForm key={JSON.stringify([item.key, picked, edit, item.stock])} id={item.key} help={help} needsSku={needsSku} adding={skus.length > 0} cancel={cancel}
          edit={edit} stock={edit ? skuStock(item.stock!, edit.sku) : skus.length || !item.stock ? undefined : skuStock(item.stock)} />
      )}
      {!edit && picked !== "new" && <Link href={list} className="btn-light">Cancel</Link>}
      <p className="muted">The item stays on the list as out of stock until your supervisor corrects the on-hands.</p>
    </main>
  );
}
