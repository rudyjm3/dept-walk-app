import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

/**
 * After a save from a list: redraws the page the person is on without moving it, so they keep
 * their place. Goes to `back` instead when an earlier error is in the address, to clear it.
 */
export async function stay(back: string) {
  const from = (await headers()).get("referer") ?? "";
  if (!from || /[?&]error=/.test(from)) redirect(back);
  refresh();
}
