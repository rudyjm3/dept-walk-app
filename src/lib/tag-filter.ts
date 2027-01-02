import { WALK_TAGS } from "./walk-tags";

/** Whether an item shows under the picked tags: any one of them is enough, and none picked shows all. */
export const hasPicked = (tags: string[], picked: string[]) => !picked.length || tags.some((t) => picked.includes(t));

const order = [...new Set(WALK_TAGS.map((t) => t.label))];
const rank = (tag: string) => (order.indexOf(tag) + 1 || order.length + 1);

/**
 * The tags to offer for a list, in the walk's own order, each with how many items have it.
 * A picked tag stays on offer when nothing has it any more, so it can still be unpicked.
 */
export function tagChoices(items: { tags: string[] }[], picked: string[] = []) {
  const counts = new Map<string, number>(picked.map((t) => [t, 0]));
  for (const i of items) for (const t of new Set(i.tags)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => rank(a.tag) - rank(b.tag) || a.tag.localeCompare(b.tag));
}
