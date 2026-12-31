import { redirect } from "next/navigation";
import { Back } from "@/components/Back";
import { Link } from "@/components/Link";
import { Notice } from "@/components/Notice";
import { ScanRow } from "@/components/ScanRow";
import { StockFields } from "@/components/StockFields";
import { FoundCard, SkuFacts, Unnumbered } from "@/components/StockSkuList";
import { SubmitButton } from "@/components/SubmitButton";
import { stamp } from "@/lib/dates";
import { changedBack, counts, openSkus, skuChange, toPack, withWaiting } from "@/lib/onhands";
import { flagItems, type FlagRow } from "@/lib/open-items";
import { FLAG_COLUMNS } from "@/lib/fixtures";
import { formatSku } from "@/lib/sku";
import { skuStock, stockSkus } from "@/lib/stock-info";
import { pageUser } from "@/lib/supabase/server";
import { addSku, changeIsOk, iChangedItBack, iCorrected, iPackedIt, saveSku } from "./actions";

/** One out of stock item, laid out as the associate's No stock page is, with the on-hands to check. */
export default async function OutOfStock({ params, searchParams }: PageProps<"/open/stock/[flagId]">) {
  const { flagId } = await params;
  const query = await searchParams;
  const supabase = await pageUser();
  const { data } = await supabase.from("flags")
    .select(`${FLAG_COLUMNS}, spots!inner(id, kind, num, active, aisles!inner(id, label))`)
    .eq("id", flagId).is("fixed_at", null).contains("issues", ["Out of stock"]).maybeSingle();
  if (!data) redirect("/open");
  const flag = data as unknown as FlagRow;
  const [item] = await flagItems(supabase, [flag]);
  const changes = flag.onhands_changes ?? [];
  const listed = stockSkus(flag).filter((k) => k.sku);
  const all = withWaiting(listed, changes);
  const skus = openSkus(all, changes);
  const corrected = all.filter((k) => !skus.includes(k));
  const found = flag.issues.includes("Needs pack down") ? toPack(changes, listed) : [];
  const picked = typeof query.sku === "string" ? query.sku : skus.length ? "" : "new";
  const edit = listed.find((k) => k.sku === picked);
  const back = changes.find((c) => c.id === query.back && c.status === "pending");
  const at = `/open/stock/${flagId}`;
  const history = changedBack(changes);

  return (
    <main className="page">
      <header className="band">
        <Back href="/open" label="Open items" />
        <div>
          <h1>Out of stock</h1>
          <p className="text-[#c6d5e4]">{[item.where, item.place].filter(Boolean).join(" · ")}</p>
        </div>
      </header>
      <Notice error={query.error} />
      {found.map((c) => (
        <FoundCard key={c.id} change={c}>
          <form action={iPackedIt} className="grid">
            <input type="hidden" name="id" value={flagId} />
            <input type="hidden" name="change" value={c.id} />
            <SubmitButton className="btn">Done</SubmitButton>
          </form>
        </FoundCard>
      ))}
      <section className="card !gap-3">
        <h2>Out of stock here</h2>
        {!skus.length && <p className="muted">No SKU saved yet.</p>}
        {skus.map((k) => {
          const change = skuChange(changes, k.sku);
          return (
            <div key={k.sku} className={`flex flex-col gap-2.5 rounded-lg border-[1.5px] p-3 ${k.sku === picked ? "border-ink bg-ground" : "border-line"}`}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 break-words"><SkuFacts stock={flag} sku={k} /></div>
                {k.sku !== picked && listed.includes(k) && <Link href={`${at}?sku=${k.sku}`} className="chip flex-none">Edit</Link>}
              </div>
              {change?.status === "pending" ? (
                <>
                  <div className="rounded-lg bg-amber-soft p-3">
                    <p className="font-display text-4xl font-bold">{counts(change)}</p>
                    <p>{change.associates?.name ?? "An associate"} · {stamp(change.created_at)}</p>
                    {change.note && <p className="muted break-words">“{change.note}”</p>}
                  </div>
                  <form action={changeIsOk} className="grid">
                    <input type="hidden" name="id" value={flagId} />
                    <input type="hidden" name="change" value={change.id} />
                    <input type="hidden" name="seen" value={change.created_at} />
                    <SubmitButton className="btn">Change is OK</SubmitButton>
                  </form>
                  {back?.id === change.id ? (
                    <form action={iChangedItBack} className="flex flex-col gap-2.5">
                      <input type="hidden" name="id" value={flagId} />
                      <input type="hidden" name="change" value={change.id} />
                    <input type="hidden" name="seen" value={change.created_at} />
                      <label className="field">On-hands now
                        <input className="input" name="to" inputMode="numeric" required pattern="-?[0-9]{1,5}" defaultValue={change.was ?? ""} />
                      </label>
                      <label className="field">Where you found it (optional)
                        <textarea className="input py-2.5" name="note" rows={2} maxLength={500} />
                      </label>
                      <fieldset className="flex flex-col gap-2">
                        <legend className="mb-1.5 text-[15px] font-semibold">What about the shelf?</legend>
                        {[["packdown", "Still needs pack down"], ["filled", "It’s filled, close it"]].map(([value, words]) => (
                          <label key={value} className="btn-light group relative has-[:checked]:!border-ink has-[:checked]:!bg-ink has-[:checked]:!text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-amber">
                            <input type="radio" className="sr-only" name="shelf" value={value} defaultChecked={value === "packdown"} />
                            <span aria-hidden className="hidden group-has-[:checked]:inline">✓&nbsp;</span>{words}
                          </label>
                        ))}
                      </fieldset>
                      <div className="grid grid-cols-[2fr_1fr] gap-2">
                        <SubmitButton className="btn">Save</SubmitButton>
                        <Link href={at} className="btn-light">Cancel</Link>
                      </div>
                    </form>
                  ) : <Link href={`${at}?back=${change.id}`} className="btn-light">I found some, I changed it back</Link>}
                </>
              ) : (
                <form action={iCorrected} className="grid">
                  <input type="hidden" name="id" value={flagId} />
                  <input type="hidden" name="sku" value={k.sku} />
                  <SubmitButton className="btn-light">I corrected on-hands</SubmitButton>
                </form>
              )}
            </div>
          );
        })}
        <Unnumbered stock={flag} />
        {picked !== "new" && <Link href={`${at}?sku=new`} className="btn-light">Add another SKU</Link>}
      </section>

      {edit && (
        <form key={JSON.stringify(edit)} action={saveSku} className="card">
          <h2>Change SKU {formatSku(edit.sku)}</h2>
          <input type="hidden" name="id" value={flagId} />
          <input type="hidden" name="sku" value={edit.sku} />
          <label className="field">Description
            <input className="input" name="description" maxLength={120} defaultValue={edit.description} />
          </label>
          <StockFields stock={skuStock(flag, edit.sku)} />
          <div className="grid grid-cols-[2fr_1fr] gap-2">
            <SubmitButton className="btn">Save</SubmitButton>
            <Link href={at} className="btn-light">Cancel</Link>
          </div>
        </form>
      )}
      {picked === "new" && (
        <form action={addSku} className="card">
          <h2>{skus.length ? "Which other item is out?" : "Which item is out?"}</h2>
          <input type="hidden" name="id" value={flagId} />
          <ScanRow keep>
            <label className="field">SKU<input className="input" name="sku" data-scan="sku" inputMode="numeric" required /></label>
            <label className="field">Description<input className="input" name="description" data-scan="description" maxLength={120} /></label>
          </ScanRow>
          <StockFields />
          <div className="grid grid-cols-[2fr_1fr] gap-2">
            <SubmitButton className="btn">Save as Out of stock</SubmitButton>
            <Link href={skus.length ? at : "/open"} className="btn-light">Cancel</Link>
          </div>
        </form>
      )}
      {corrected.length > 0 && (
        <section className="card">
          <h2>On-hands corrected</h2>
          {corrected.map((k) => <p key={k.sku}>✓ SKU {formatSku(k.sku)}</p>)}
        </section>
      )}
      {history.length > 0 && (
        <section className="card">
          <h2>Changed back</h2>
          {history.map((c) => (
            <p key={c.id} className="break-words">SKU {formatSku(c.sku)}: {counts(c)}, back to {c.back_to}{c.back_note && <span className="muted"> “{c.back_note}”</span>}</p>
          ))}
        </section>
      )}
      <p className="muted">The item closes when every SKU’s on-hands are corrected.</p>
    </main>
  );
}
