import { cookies } from "next/headers";
import { cache } from "react";
import { ASSOCIATE_COOKIE } from "@/lib/env";
import { anonClient } from "./session";

/**
 * Which of their aisles have sales numbers turned off, and whether the Top/Bottom tab shows.
 * Never redirects, as the layout around the sign-in pages reads it: if it cannot be read, everything stays on.
 */
export const mySales = cache(async () => {
  const token = (await cookies()).get(ASSOCIATE_COOKIE)?.value;
  const { data } = token ? await anonClient().rpc("associate_sales", { p_token: token }) : { data: null };
  const result = data as { off: string[]; tab: boolean } | null;
  return { off: new Set(result?.off), tab: result?.tab ?? true };
});
