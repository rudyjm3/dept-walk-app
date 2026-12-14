/** A one-time success message, handed from a server action to the next screen. */
export const FLASH_COOKIE = "flash";

export function readFlash(cookies: string): string | null {
  const found = cookies.split("; ").find((c) => c.startsWith(`${FLASH_COOKIE}=`));
  if (!found) return null;
  try {
    return decodeURIComponent(found.slice(FLASH_COOKIE.length + 1)) || null;
  } catch {
    return null;
  }
}
