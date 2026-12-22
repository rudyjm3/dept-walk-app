import type { OpenItem } from "@/lib/open-items";

/** How many of a list's items were first marked before this work week. */
export function CarriedCount({ items }: { items: OpenItem[] }) {
  const n = items.filter((i) => i.carried).length;
  return n ? <p className="text-sm font-semibold text-[#7A2E0E]">{n} still open from earlier weeks</p> : null;
}
