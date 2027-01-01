import { notFound } from "next/navigation";
import { saveOnHands } from "@/app/my/actions";
import { StockForm } from "@/components/associate/StockForm";
import { Notice } from "@/components/Notice";
import { SkuFacts } from "@/components/StockSkuList";
import { SubmitButton } from "@/components/SubmitButton";
import { Back } from "@/components/Back";
import { Link } from "@/components/Link";
import { loadBay, isId } from "@/lib/associate/bay";
import { loadMine } from "@/lib/associate/data";
import { mine } from "@/lib/associate/session";
import { bayItems } from "@/lib/associate/view";
import { keptFlag, returnTo } from "@/lib/associate/return";
import { formatSku } from "@/lib/sku";
import { counts, openSkus, skuChange, toPack } from "@/lib/onhands";
import { skuStock, stockSkus } from "@/lib/stock-info";

export default async function NoStock({ params, searchParams }: PageProps<"/my/stock/[flagId]">) {
  const { flagId } = await params;
  const query = await searchParams;
  const { me, aisles } = await loadMine();
  const aisle = aisles.find((a) => a.items.some((i) => i.flagId === flagId && !i.done));
  // Not on one of their lists: an item on another aisle of the department, opened from its bay.
  const spot = aisle || !isId(flagId) ? null : await mine<string | null>("associate_flag_spot", { p_flag: flagId });
  const bay = spot ? await loadBay(spot) : null;
  const items = aisle ? aisles.flatMap((a) => a.items) : bay ? bayItems(bay, me.id) : [];
  const item = items.find((i) => i.flagId === flagId && !i.done);
  if (!item) notFound();
  const fromBay = query.from === "bay" || !aisle;
  // A clip strip or wing stack already says what it holds, and one already out may have its SKU.
  const needsSku = !item.out && !/^(strip|stack):|^walk:(clip_strips|wing_stacks)$/.test(item.flagPlace ?? "");

  const changes = item.stock?.onhands_changes ?? [];
  const skus = item.out && item.stock ? openSkus(stockSkus(item.stock).filter((k) => k.sku), changes) : [];
  // `sku` picks one to change, or "new" for another. With just one listed, that one is ready to change.
  const picked = typeof query.sku === "string" ? query.sku : skus.length === 1 ? skus[0].sku : skus.length ? "" : "new";
  // `onhands` says the count changed is being entered, not the date or comment.
  const counting = !!query.onhands && typeof query.sku === "string";
  const edit = counting ? undefined : skus.find((k) => k.sku === picked);
  const found = item.stock ? toPack(changes, stockSkus(item.stock)) : [];
  const support = aisle?.role === "support";
  const list = returnTo(flagId, { fromBay, spotId: item.spotId, support });
  const kept = keptFlag(item, items) ?? flagId;
  const afterSave = returnTo(kept, { fromBay, spotId: item.spotId, support });
  const here = `/my/stock/${flagId}`;
  const at = (sku: string) => `${here}?sku=${sku}${fromBay ? "&from=bay" : ""}`;
  // With several, Cancel goes back to choosing one.
  const cancel = typeof query.sku === "string" && skus.length > 1 ? `${here}${fromBay ? "?from=bay" : ""}` : list;

  return (
    <main className="page">
      <header className="band">
        <Back href={list} label={fromBay ? "Bay" : "List"} />
        <div>
          <h1>No stock</h1>
          <p className="text-[#c6d5e4]">{[item.where, item.place].filter(Boolean).join(" · ")}</p>
        </div>
      </header>
      <Notice error={query.error} />
      {skus.length > 0 ? (
        <section className="card !gap-3">
          <h2>Out of stock here</h2>
          {skus.map((k) => {
            const change = skuChange(changes, k.sku);
            const open = counting && picked === k.sku && change?.status !== "ok";
            return (
              <div key={k.sku} className={`flex flex-col gap-2.5 rounded-lg border-[1.5px] p-3 ${k.sku === picked ? "border-ink bg-ground" : "border-line"}`}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1 break-words"><SkuFacts stock={item.stock!} sku={k} /></div>
                  {(k.sku !== picked || counting) && <Link href={at(k.sku)} className="chip flex-none">Edit</Link>}
                </div>
                {change?.status === "pending" && !open && (
                  <div className="rounded-lg bg-amber-soft p-3">
                    <p className="font-bold">On-hands {counts(change)}</p>
                    <p>Waiting for your supervisor to check</p>
                  </div>
                )}
                {change?.status === "ok" ? <p className="font-semibold">✓ On-hands corrected</p> : open ? (
                  <form action={saveOnHands} className="flex flex-col gap-2.5">
                    <h3 className="font-bold">On-hands for SKU {formatSku(k.sku)}</h3>
                    <input type="hidden" name="id" value={flagId} />
                    <input type="hidden" name="sku" value={k.sku} />
                    <input type="hidden" name="back" value={list} />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="field">It was<input className="input" name="was" inputMode="numeric" required pattern="-?[0-9]{1,5}" defaultValue={change?.was ?? ""} /></label>
                      <label className="field">I changed it to<input className="input" name="became" inputMode="numeric" required pattern="-?[0-9]{1,5}" defaultValue={change?.became ?? ""} /></label>
                    </div>
                    <label className="field">Comment (optional)<textarea className="input py-2.5" name="note" rows={2} maxLength={500} defaultValue={change?.note} /></label>
                    <div className="grid grid-cols-[2fr_1fr] gap-2">
                      <SubmitButton className="btn">Save change</SubmitButton>
                      <Link href={cancel} className="btn-light">Cancel</Link>
                    </div>
                  </form>
                ) : <Link href={`${at(k.sku)}&onhands=1`} className="btn-light">{change ? "Fix the counts" : "I changed on-hands"}</Link>}
              </div>
            );
          })}
          {picked !== "new" && <Link href={at("new")} className="btn-light">Add another SKU</Link>}
        </section>
      ) : (item.brief ?? item.note) && <p className="card">{item.brief ?? item.note}</p>}
      {found.map((c) => (
        <section key={c.id} className="card !gap-1">
          <p>Found earlier: <strong>SKU {formatSku(c.sku)}</strong></p>
          {c.back_note && <p className="muted break-words">“{c.back_note}”</p>}
        </section>
      ))}
      {(edit || picked === "new") && (
        // Starts over whenever which SKU, or what is saved for it, changes.
        <StockForm key={JSON.stringify([item.key, picked, edit, item.stock])} id={item.key} back={afterSave} needsSku={needsSku} adding={skus.length > 0} cancel={cancel}
          edit={edit} stock={edit ? skuStock(item.stock!, edit.sku) : !item.out || skus.length || !item.stock ? undefined : skuStock(item.stock)} />
      )}
      {!edit && !counting && picked !== "new" && <Link href={list} className="btn-light">Cancel</Link>}
      <p className="muted">The item stays on the list as out of stock until the on-hands are checked.</p>
    </main>
  );
}
