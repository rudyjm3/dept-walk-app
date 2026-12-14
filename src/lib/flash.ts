import { cookies } from "next/headers";
import { FLASH_COOKIE } from "./flash-cookie";

export async function flash(message: string) {
  (await cookies()).set(FLASH_COOKIE, message, { path: "/", sameSite: "lax", maxAge: 30 });
}
