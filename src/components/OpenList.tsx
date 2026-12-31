import type { ReactNode } from "react";
import { ItemCard } from "@/components/ItemCard";
import { Tags } from "@/components/Tags";
import { groupByBay } from "@/lib/bay-order";
import { serverNow } from "@/lib/dates";
import type { OpenItem } from "@/lib/open-items";

/** Open items beside the bay they are at: each bay's items together, lowest bay first. */
export function OpenList({ items, aisleShown }: {
  items: OpenItem[];
  /** Under a heading for its aisle, a bay needs only its own number. */
  aisleShown?: boolean;
}) {
  const loaded = serverNow();
  return (
    <div className="flex flex-col gap-2.5">
      {groupByBay(items).map((g) => (
        <BayBlock key={g.items[0].key} where={g.where} red={g.items.some((i) => i.safety)} short={aisleShown}>
          {g.items.map((i) => <Item key={i.key} item={i} loaded={loaded} />)}
        </BayBlock>
      ))}
    </div>
  );
}

/** The bay's number down the left, navy, or red when something there is a safety issue. */
export function BayBlock({ where, red, short, children }: { where: string; red?: boolean; short?: boolean; children: ReactNode }) {
  const at = where.lastIndexOf("-");
  const [aisle, spot] = at < 0 ? [where.replace("Aisle ", ""), "aisle"] : [where.slice(0, at), where.slice(at + 1)];
  return (
    <section className="flex rounded-xl bg-white">
      <h3 aria-label={where} className={`w-[58px] flex-none rounded-l-xl px-1 py-3.5 text-center font-display text-[26px] font-bold leading-none text-white ${red ? "bg-danger" : "bg-ink"}`}>
        {!short && <span className={`block ${at < 0 ? "" : "text-[20px] opacity-80"}`}>{aisle}</span>}<span className={at < 0 ? "text-[17px]" : ""}>{spot}</span>
      </h3>
      <div className="min-w-0 flex-1 px-3.5">{children}</div>
    </section>
  );
}

function Item({ item: i, loaded }: { item: OpenItem; loaded: number }) {
  const edit = i.href ?? (i.spotId ? `/bays/${i.spotId}${i.edit ? `?place=${encodeURIComponent(i.edit)}#edit` : ""}` : `/walk/${i.aisleId}`);
  return (
    <ItemCard tags={i.tags} post={/^(strip|stack):|^walk:(clip_strips|wing_stacks)$/.test(i.flagPlace ?? "")} id={i.flagId} stock={i.stock} loaded={loaded} edit={edit} label={`${i.where}: ${i.tags.join(", ")}`}>
      <div className="flex flex-wrap items-center gap-1.5"><Tags tags={i.carried ? [i.carried, ...i.tags] : i.tags} /></div>
      {(i.place || (i.brief ?? i.note)) && <p className="mt-1.5 break-words leading-snug first-letter:uppercase">{[i.place, i.brief ?? i.note].filter(Boolean).join(". ")}</p>}
    </ItemCard>
  );
}
