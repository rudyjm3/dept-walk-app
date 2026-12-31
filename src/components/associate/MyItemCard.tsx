import { doneItem, packFound, undoDone } from "@/app/my/actions";
import { Link } from "@/components/Link";
import { SubmitButton } from "@/components/SubmitButton";
import { FoundCard, SkuFacts } from "@/components/StockSkuList";
import { Tags } from "@/components/Tags";
import { stamp } from "@/lib/dates";
import { openSkus, toPack } from "@/lib/onhands";
import { stockSkus } from "@/lib/stock-info";
import type { MyItem } from "@/lib/associate/view";

/** One thing to fix, as its associate (or a helper) works it. */
export function MyItemCard({ item: i, bayLink = true }: { item: MyItem; /** False on the bay view itself. */ bayLink?: boolean }) {
  const stockLink = i.flagId ? `/my/stock/${i.flagId}${bayLink ? "" : "?from=bay"}` : "";
  const stock = i.tags.includes("Needs pack down") || i.out;
  const listed = i.stock ? stockSkus(i.stock) : [];
  const changes = i.stock?.onhands_changes;
  const found = !i.done && i.flagId && i.tags.includes("Needs pack down") ? toPack(changes, listed) : [];
  const still = openSkus(listed.filter((k) => k.sku), changes);
  return (
    <div id={i.flagId ?? undefined} className="flex scroll-mt-3 flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <p className="text-lg leading-tight"><strong>{i.where}</strong>{i.place && ` · ${i.place}`}</p>
        {bayLink && i.flagId && i.spotId && (
          <Link href={`/my/bay/${i.spotId}`} className="flex min-h-11 flex-none items-center font-semibold text-brand underline">See on bay</Link>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Tags tags={[...i.tags, ...(i.carried ? [i.carried] : [])]} />
      </div>
      {(found.length ? i.brief : i.note) && <p className="muted">{found.length ? i.brief : i.note}</p>}
      {found.map((c) => (
        <FoundCard key={c.id} change={c}>
          <div className="grid grid-cols-2 gap-2">
            <form action={packFound} className="grid">
              <input type="hidden" name="change" value={c.id} />
              <SubmitButton className="btn">Done</SubmitButton>
            </form>
            <Link href={`${stockLink}${bayLink ? "?" : "&"}sku=new`} className="btn-light">No stock</Link>
          </div>
        </FoundCard>
      ))}
      {i.done ? (
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">✓ Done by {i.done.by}, {stamp(i.done.at)}</p>
          {i.done.mine && (
            <form action={undoDone}>
              <input type="hidden" name="id" value={i.key} />
              <SubmitButton busy="Undoing…" className="chip">Undo</SubmitButton>
            </form>
          )}
        </div>
      ) : found.length ? i.out && (
        <div className="flex flex-col gap-2 rounded-lg border-2 border-line p-3">
          <p className="font-display text-xl font-bold">Still out of stock</p>
          {still.map((k) => <div key={k.sku}><SkuFacts stock={i.stock!} sku={k} /></div>)}
          <p className="muted">Waiting on the on-hands correction.</p>
          <Link href={stockLink} className="btn-light">Change date or comment</Link>
        </div>
      ) : i.out ? (
        <>
          <p className="muted">Waiting on the on-hands correction.</p>
          <Link href={stockLink} className="btn-light">Change date or comment</Link>
        </>
      ) : i.flagId ? (
        <div className={`grid gap-2 ${stock ? "grid-cols-2" : ""}`}>
          <form action={doneItem} className="grid">
            <input type="hidden" name="id" value={i.key} />
            <SubmitButton className="btn">Done</SubmitButton>
          </form>
          {stock && <Link href={stockLink} className="btn-light">No stock</Link>}
        </div>
      ) : <p className="muted">A note for the whole aisle. It closes on your supervisor&apos;s next walk.</p>}
    </div>
  );
}
