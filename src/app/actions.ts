"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SWITCHES, type SwitchName } from "@/lib/switches";
import { AWAKE_COOKIE, AWAKE_OPTIONS, LOGIN_EMAIL_COOKIE } from "@/lib/env";
import { DEPARTMENT_COOKIE } from "@/lib/department";
import { fail, safePath, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { endAssociate } from "@/lib/associate/session";
import { createClient, requireUser } from "@/lib/supabase/server";

async function stayAwake() {
  (await cookies()).set(AWAKE_COOKIE, "1", AWAKE_OPTIONS);
}

export async function signIn(form: FormData) {
  const supabase = await createClient();
  const email = text(form, "email");
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: String(form.get("password") ?? ""),
  });
  if (error) {
    // Kept briefly in a cookie, not the address, so only the password is typed again.
    (await cookies()).set(LOGIN_EMAIL_COOKIE, email, { httpOnly: true, sameSite: "lax", path: "/login", maxAge: 60 });
    fail("/login", "That email and password did not work. Your email is still filled in.");
  }
  (await cookies()).delete({ name: LOGIN_EMAIL_COOKIE, path: "/login" });
  await endAssociate();
  await stayAwake();
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(AWAKE_COOKIE);
  redirect("/login");
}

export async function unlock(form: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("unlock_session", { p_pin: text(form, "pin") });
  if (error) fail("/unlock", "Could not check the PIN. Try again.");
  if (data === "password_required") {
    await supabase.auth.signOut({ scope: "local" });
    fail("/login", "Too many wrong PINs. Sign in with your password.");
  }
  if (data !== "ok") fail("/unlock", "Wrong PIN.");
  await stayAwake();
  redirect("/");
}

export async function lockNow() {
  const supabase = await createClient();
  await supabase.rpc("lock_session");
  redirect("/unlock");
}

export async function savePin(form: FormData) {
  const supabase = await requireUser();
  const pin = text(form, "pin");
  if (!/^\d{4}$/.test(pin)) fail("/settings", "The PIN must be 4 digits.");
  if (pin !== text(form, "confirm")) fail("/settings", "The two PINs do not match.");
  const { error } = await supabase.rpc("set_pin", { p_pin: pin });
  if (error) fail("/settings", error.message);
  await stayAwake();
  await flash("PIN saved.");
  redirect("/settings?saved=1");
}

export async function removePin() {
  const supabase = await requireUser();
  const { error } = await supabase.rpc("remove_pin");
  if (error) fail("/settings", error.message);
  await flash("PIN removed.");
  redirect("/settings");
}

export async function switchDepartment(form: FormData) {
  await requireUser();
  (await cookies()).set(DEPARTMENT_COOKIE, text(form, "id"), {
    path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365,
  });
  // Setting the cookie re-draws the screen where it is.
  if (!form.has("stay")) redirect(safePath(text(form, "back")));
}

/** Saves an on/off switch. Setting a cookie re-draws the screen where it is. */
export async function setSwitch(form: FormData) {
  await requireUser();
  const name = text(form, "name");
  if (!Object.hasOwn(SWITCHES, name)) return;
  (await cookies()).set(SWITCHES[name as SwitchName], text(form, "on") ? "1" : "", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
}
