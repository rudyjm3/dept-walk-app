import { aisleName } from "@/lib/desk";
import { OpenList } from "@/components/OpenList";
import { inAisleBayOrder, type OpenItem } from "@/lib/open-items";

/** Safety first, then each aisle, for the jump links and the list under them. */
function sections(items: OpenItem[]) {
  const safety = inAisleBayOrder(items.filter((i) => i.safety));
  const aisles = new Map<string, OpenItem[]>();
  for (const i of inAisleBayOrder(items.filter((i) => !i.safety))) aisles.set(i.aisle, [...(aisles.get(i.aisle) ?? []), i]);
  return { safety, aisles: [...aisles] };
}

/**
 * The department's open items for working down the store: safety items first, wherever they
 * are, then each aisle in turn with each bay's items together, lowest bay first. The links at
 * the top stay in view and jump to the safety items or an aisle.
 */
export function OpenByAisle({ items }: { items: OpenItem[] }) {
  const { safety, aisles } = sections(items);
  const jump = [
    ...(safety.length ? [{ id: "safety", label: "Safety", count: safety.length, red: true }] : []),
    ...aisles.map(([aisle, list]) => ({ id: `aisle-${aisle}`, label: aisle, count: list.length, red: false })),
  ];
  return (
    <>
      <nav aria-label="Jump to" className="tabs sticky top-0 z-10">
        {jump.map((j) => (
          <a key={j.id} href={`#${j.id}`} className={`press flex min-h-12 flex-[1_0_auto] items-center justify-center gap-1.5 px-3 font-bold ${j.red ? "text-danger" : ""}`}>
            {j.label}<span className="font-medium text-muted">{j.count}</span>
          </a>
        ))}
      </nav>
      {safety.length > 0 && (
        <section id="safety" className="flex scroll-mt-16 flex-col gap-2.5">
          <h2 className="text-danger">Safety first</h2>
          <OpenList items={safety} byBay />
        </section>
      )}
      {aisles.map(([aisle, list]) => (
        <section key={aisle} id={`aisle-${aisle}`} className="flex scroll-mt-16 flex-col gap-2.5 pt-2">
          <h2>{aisleName(aisle)}</h2>
          <OpenList items={list} byBay aisleShown />
        </section>
      ))}
    </>
  );
}
