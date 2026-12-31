import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ASSOCIATE_COOKIE, ASSOCIATE_OWN_COOKIE, associateCookie, SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Associates are not Supabase users. They reach the database only through the associate_* functions, with the
 * token from their cookie, so this client never carries anyone's sign-in.
 */
export const anonClient = () => createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

export async function setAssociate(token: string, own: boolean) {
  const jar = await cookies();
  jar.set(ASSOCIATE_COOKIE, token, associateCookie(own));
  jar.set(ASSOCIATE_OWN_COOKIE, own ? "1" : "0", associateCookie(own));
}

/** Ends an associate's sign-in on this device, if there is one. */
export async function endAssociate() {
  const jar = await cookies();
  const token = jar.get(ASSOCIATE_COOKIE)?.value;
  if (!token) return;
  await anonClient().rpc("associate_logout", { p_token: token });
  jar.delete(ASSOCIATE_COOKIE);
  jar.delete(ASSOCIATE_OWN_COOKIE);
}

export const ownDevice = async () => (await cookies()).get(ASSOCIATE_OWN_COOKIE)?.value === "1";

/** Calls one of the associate functions as whoever is signed in here, sending them to sign in again if need be. */
export async function mine<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const token = (await cookies()).get(ASSOCIATE_COOKIE)?.value;
  if (!token) redirect("/login");
  const { data, error } = await anonClient().rpc(name, { p_token: token, ...args });
  if (error) {
    if (error.message.includes("associate_signed_out")) redirect("/my/out");
    if (error.message.includes("associate_temporary_pin")) redirect("/my/pin");
    throw new Error(error.message);
  }
  return data as T;
}
