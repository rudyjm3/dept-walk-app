import { aisleNotes, carriedAt, fromFlag, inBayOrder, productMap, type AisleWalks, type FlagRow, type OpenItem } from "@/lib/open-items";
import { approved } from "@/lib/onhands";
import { issueName } from "@/lib/tags";

export type Me = { id: string; name: string; ldap: string; temporary: boolean; own: boolean };

type Flag = FlagRow & { fixed_at: string | null; fixed_by: string | null; fixed_by_associate: string | null; by_name: string | null };

/** What `associate_data` returns. */
export type Data = {
  me: Me;
  aisles: { id: string; label: string; role: "main" | "support"; department: { number: string; name: string }; main: string | null; supports: string[] }[];
  flags: Flag[];
  strips: unknown[];
  stacks: unknown[];
  walks: AisleWalks[];
};

export type MyItem = OpenItem & {
  /** Out of stock: it waits for the supervisor to correct the on-hands. */
  out: boolean;
  /** Set once completed this week. `mine` can be undone by the person looking. */
  done?: { by: string; at: string; mine: boolean };
};
export type MyAisle = Data["aisles"][number] & {
  /** Open and done this week, safety first, then bay order. */
  items: MyItem[];
  open: number;
  done: number;
};

function item(f: Flag, products: ReturnType<typeof productMap>, me: string): MyItem {
  const carried = !f.fixed_at && f.created_at && carriedAt(f.open_since ?? f.created_at);
  const by = f.by_name ?? (f.fixed_by === "walk" ? "a walk" : f.fixed_by === "associate" ? "an associate" : "your supervisor");
  // Their count, checked by the supervisor. It is no longer theirs to undo.
  const checked = !!f.by_name && approved(f.onhands_changes).length > 0;
  return {
    ...fromFlag(f, products.get(f.place)),
    out: f.issues.map(issueName).includes("Out of stock"),
    ...(carried && { carried }),
    // Kept even when not out yet, to start the form from.
    stock: { sku: f.sku, skus: f.skus, stock_due: f.stock_due, stock_no_due: f.stock_no_due, stock_comment: f.stock_comment, onhands_changes: f.onhands_changes },
    ...(f.fixed_at && { done: { by: checked ? `${by}, approved by your supervisor` : by, at: f.fixed_at, mine: !checked && f.fixed_by_associate === me } }),
  };
}

/** One bay's items, whoever's aisle it is: safety first, then the order they were marked. */
export function bayItems(bay: Pick<Data, "flags" | "strips" | "stacks">, me: string): MyItem[] {
  const products = productMap(bay.strips, bay.stacks);
  return bay.flags.map((f) => item(f, products, me)).sort((x, y) => Number(y.safety) - Number(x.safety));
}

/** Their aisles, main first, each with its list. */
export function myAisles(data: Data): MyAisle[] {
  const products = productMap(data.strips, data.stacks);
  const items = data.flags.map((f) => item(f, products, data.me.id));
  const notes: MyItem[] = data.walks.flatMap(aisleNotes).map((n) => ({ ...n, out: false }));
  return data.aisles
    .map((a) => {
      const own = [...items, ...notes].filter((i) => i.aisleId === a.id);
      // Stable, so bay order holds within safety and within the rest.
      const sorted = inBayOrder(own).sort((x, y) => Number(y.safety) - Number(x.safety));
      const done = sorted.filter((i) => i.done).length;
      return { ...a, items: sorted, open: sorted.length - done, done };
    })
    .sort((a, b) => Number(b.role === "main") - Number(a.role === "main") || a.label.localeCompare(b.label, "en-US", { numeric: true }));
}

