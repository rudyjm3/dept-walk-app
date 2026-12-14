import { SubmitButton } from "@/components/SubmitButton";
import { RemoveItem } from "@/components/RemoveItem";
import Link from "next/link";
import { finishItem } from "@/app/open/actions";
import type { OpenItem } from "@/lib/open-items";

/** A list of open items with buttons to mark each done. */
export function OpenList({ items, back }: { items: OpenItem[]; back: string }) {
  return (
    <>
      {items.map((i) => (
        <div key={i.key} className="flex flex-col gap-1 border-t border-[#d9ddd6] pt-2">
          <Link href={i.href ?? (i.spotId ? `/bays/${i.spotId}` : `/walk/${i.aisleId}`)}>
            <strong className={i.safety ? "text-[#b91c1c]" : ""}>{i.safety ? "Safety · " : ""}{i.where}</strong>
            <br />{i.what}
            {i.note && <span className="muted"> · {i.note}</span>}
          </Link>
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
      ))}
    </>
  );
}
