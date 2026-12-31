import { doneItem, undoDone } from "@/app/my/actions";
import { Link } from "@/components/Link";
import { SubmitButton } from "@/components/SubmitButton";
import { Tags } from "@/components/Tags";
import { stamp } from "@/lib/dates";
import type { MyItem } from "@/lib/associate/view";

/** One thing to fix, as its associate (or a helper) works it. */
export function MyItemCard({ item: i, bayLink = true, help = false }: { item: MyItem; bayLink?: boolean; help?: boolean }) {
  const stockLink = i.flagId ? `/my/stock/${i.flagId}${help ? "?help=1" : ""}` : "";
  const stock = i.tags.includes("Needs pack down") || i.out;
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <p className="text-lg leading-tight"><strong>{i.where}</strong>{i.place && ` · ${i.place}`}</p>
        {bayLink && i.flagId && i.spotId && (
          <Link href={`/my/bay/${i.spotId}`} className="flex min-h-11 flex-none items-center font-semibold text-brand underline">See on bay</Link>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Tags tags={[...i.tags, ...(i.carried ? [i.carried] : [])]} />
      </div>
      {i.note && <p className="muted">{i.note}</p>}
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
