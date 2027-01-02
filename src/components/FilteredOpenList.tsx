"use client";

import type { OpenItem } from "@/lib/open-items";
import { hasPicked } from "@/lib/tag-filter";
import { OpenList } from "./OpenList";
import { NothingPicked, TagFilterBar, useTagFilter } from "./TagFilter";

/** One aisle's open items, with the tag filter over them. */
export function FilteredOpenList({ items, loaded }: { items: OpenItem[]; loaded: number }) {
  const [picked, setPicked] = useTagFilter("supervisor");
  const shown = items.filter((i) => hasPicked(i.tags, picked));
  return (
    <>
      <TagFilterBar items={items} picked={picked} onPick={setPicked} />
      {shown.length ? <OpenList items={shown} loaded={loaded} aisleShown /> : <NothingPicked onClear={() => setPicked([])} />}
    </>
  );
}
