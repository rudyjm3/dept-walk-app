import { WHOLE } from "./issues";
import type { FlagSku } from "./sku";
import { hasOwnStock, ownStock, stockSaid, withOwnStock } from "./stock-info";

/** Tapping adds or removes a spot. A whole shelf and single spots on it replace each other. */
export function togglePick(picked: string[], place: string): string[] {
  if (picked.includes(place)) return picked.filter((p) => p !== place);
  const [, level, zone] = place.split(":");
  const whole = `shelf:${level}:${WHOLE}`;
  return [...picked.filter((p) => (zone === WHOLE ? !p.startsWith(`shelf:${level}:`) : p !== whole)), place];
}

/** Adding to a spot that already has something open keeps what is there. */
export function mergeMark(
  was: { issues: string[]; skus: FlagSku[]; note: string },
  add: { issues: string[]; skus: FlagSku[]; note: string },
) {
  const skus = was.skus.map((k) => ({ ...k }));
  for (const k of add.skus) {
    const same = skus.find((x) => (k.sku ? x.sku === k.sku : !x.sku && x.description === k.description));
    if (!same) skus.push(k);
    else {
      if (k.description) same.description = k.description;
      // Only what was said replaces what was there.
      if (hasOwnStock(k) && stockSaid(ownStock(k))) Object.assign(same, withOwnStock(same, ownStock(k)));
    }
  }
  const note = !add.note || was.note.includes(add.note) ? was.note : [was.note, add.note].filter(Boolean).join(" · ");
  return { issues: [...new Set([...was.issues, ...add.issues])], skus, note };
}
