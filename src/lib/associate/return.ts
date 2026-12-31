/**
 * Where an associate was when they opened an item's No stock page, to send them back to it: their own list,
 * the list of the aisle they support, or a bay. The item's id brings them to it on the page.
 */
export function returnTo(flagId: string, { fromBay, spotId, support }: { fromBay: boolean; spotId: string | null; support: boolean }) {
  const page = fromBay && spotId ? `/my/bay/${spotId}` : support ? "/my/list?help=1" : "/my/list";
  return `${page}#${flagId}`;
}

const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const OURS = new RegExp(`^/my/(list(\\?help=1)?|bay/${ID})(#${ID})?$`, "i");

/** A form's "back" is only ever one of those pages. */
export const safeReturn = (value: string) => (OURS.test(value) ? value : "/my/list");
