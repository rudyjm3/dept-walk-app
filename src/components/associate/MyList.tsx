"use client";

import { useEffect, type ReactNode } from "react";
import { hasPicked } from "@/lib/tag-filter";
import { NothingPicked, TagFilterBar, useTagFilter } from "../TagFilter";

export type ListedAisle = {
  id: string;
  name: string;
  summary: string;
  /** Safety first, then bay order, as the list reads unfiltered. */
  items: { key: string; tags: string[]; done: boolean; /** Its place in plain bay order. */ bay: number; card: ReactNode }[];
};

/** An associate's aisles and their items, filtered by tag. The cards are drawn on the server. */
export function MyList({ who, aisles }: { who: string; aisles: ListedAisle[] }) {
  const [picked, setPicked] = useTagFilter(who);
  const open = aisles.flatMap((a) => a.items.filter((i) => !i.done));
  const shown = aisles.map((a) => ({
    ...a,
    // Filtered, it runs straight from the lowest bay up.
    list: picked.length ? a.items.filter((i) => hasPicked(i.tags, picked)).sort((x, y) => x.bay - y.bay) : a.items,
  }));
  // Coming back from an item's own page, to the same item.
  useEffect(() => {
    const id = location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, [picked]);
  return (
    <>
      {/* Stays while a tag is picked, so there is a way to clear it once the last open item is done. */}
      {(open.length > 0 || picked.length > 0) && <TagFilterBar items={open} picked={picked} onPick={setPicked} strip />}
      {picked.length > 0 && shown.every((a) => !a.list.length) && <NothingPicked onClear={() => setPicked([])} />}
      {shown.filter((a) => !picked.length || a.list.length).map((a) => (
        <section key={a.id} className="flex flex-col gap-2">
          <h2>{a.name}</h2>
          <p className="muted">{a.summary}</p>
          {a.list.length === 0 ? <p className="card">Nothing to fix.</p> : (
            <div className="card !gap-3">{a.list.map((i) => <div key={i.key} className="border-t border-line pt-3 first:border-t-0 first:pt-0">{i.card}</div>)}</div>
          )}
        </section>
      ))}
    </>
  );
}
