import { SubmitButton } from "@/components/SubmitButton";
import { RemoveItem } from "@/components/RemoveItem";
import { finishItem } from "@/app/open/actions";
import { groupByBay } from "@/lib/bay-order";
import { EditIcon } from "@/components/EditIcon";
import { Tags } from "@/components/Tags";
import type { OpenItem } from "@/lib/open-items";

/** A list of open items with buttons to mark each done. `byBay` puts each bay's items together, lowest bay first. */
export function OpenList({ items, back, byBay }: { items: OpenItem[]; back: string; byBay?: boolean }) {
  if (!byBay) return <>{items.map((i) => <Item key={i.key} item={i} back={back} />)}</>;
  return (
    <>
      {groupByBay(items).map((g) => (
        <section key={g.where} className="flex flex-col gap-2 border-t-2 border-[#17212b] pt-2">
          <h3 className="font-bold">{g.where}{g.items.length > 1 && <span className="muted"> · {g.items.length} items</span>}</h3>
          {g.items.map((i) => <Item key={i.key} item={i} back={back} inBay />)}
        </section>
      ))}
    </>
  );
}

/** `inBay` leaves out the bay number, which the group's heading already shows. */
export function Item({ item: i, back, inBay }: { item: OpenItem; back: string; inBay?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border-t border-[#d9ddd6] pt-2">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {!inBay && <strong className={`block ${i.safety ? "text-[#b91c1c]" : ""}`}>{i.safety ? "Safety · " : ""}{i.where}</strong>}
          <span className="flex flex-wrap items-center gap-1.5">
            <Tags tags={i.carried ? [i.carried, ...i.tags] : i.tags} />
            {(i.place || i.note) && <span className="muted">{[i.place, i.note].filter(Boolean).join(" · ")}</span>}
          </span>
        </div>
        <EditIcon href={i.href ?? (i.spotId ? `/bays/${i.spotId}${i.edit ? `?place=${encodeURIComponent(i.edit)}#edit` : ""}` : `/walk/${i.aisleId}`)}
          label={`Edit ${i.where}: ${i.tags.join(", ")}`} />
      </div>
      {i.flagId ? (
        <form action={finishItem} className="grid grid-cols-2 gap-1">
          <input type="hidden" name="id" value={i.flagId} />
          <input type="hidden" name="back" value={back} />
          <SubmitButton name="by" value="associate" className="chip">Associate did it</SubmitButton>
          <SubmitButton name="by" value="me" className="chip">I did it</SubmitButton>
          <RemoveItem />
        </form>
      ) : (
        <p className="muted">Closes when a walk marks this check OK.</p>
      )}
    </div>
  );
}
