import { OpenList, Item } from "@/components/OpenList";
import { inAisleBayOrder, type OpenItem } from "@/lib/open-items";

/**
 * The department's open items for working down the store: safety items first, wherever they
 * are, then each aisle in turn with each bay's items together, lowest bay first. Chips at
 * the top stay in view and jump to the safety items or an aisle.
 */
export function OpenByAisle({ items, back }: { items: OpenItem[]; back: string }) {
  const safety = inAisleBayOrder(items.filter((i) => i.safety));
  const aisles = new Map<string, OpenItem[]>();
  for (const i of inAisleBayOrder(items.filter((i) => !i.safety))) aisles.set(i.aisle, [...(aisles.get(i.aisle) ?? []), i]);
  const jump = [
    ...(safety.length ? [{ id: "safety", label: "Safety", count: safety.length, red: true }] : []),
    ...[...aisles].map(([aisle, list]) => ({ id: `aisle-${aisle}`, label: aisle, count: list.length, red: false })),
  ];
  return (
    <>
      <nav aria-label="Jump to" className="sticky top-0 z-10 -mx-1 flex gap-1.5 overflow-x-auto bg-[#f3f3f1] px-1 py-2">
        {jump.map((j) => (
          <a key={j.id} href={`#${j.id}`} className={`chip shrink-0 gap-1.5 px-3 ${j.red ? "text-[#b91c1c]" : ""}`}>
            {j.label}<span className="font-normal text-[#4f5b66]">{j.count}</span>
          </a>
        ))}
      </nav>
      <section className="card">
        {safety.length > 0 && (
          <section id="safety" className="flex scroll-mt-16 flex-col gap-2">
            <h2 className="text-[#b91c1c]">Safety first <span className="muted">· {safety.length}</span></h2>
            {safety.map((i) => <Item key={i.key} item={i} back={back} />)}
          </section>
        )}
        {[...aisles].map(([aisle, list]) => (
          <section key={aisle} id={`aisle-${aisle}`} className="flex scroll-mt-16 flex-col gap-2">
            <h2>Aisle {aisle} <span className="muted">· {list.length} open</span></h2>
            <OpenList items={list} back={back} byBay />
          </section>
        ))}
      </section>
    </>
  );
}
