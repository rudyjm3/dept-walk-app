"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { safeReturn } from "@/lib/associate/return";
import { anonClient, endAssociate, mine, setAssociate } from "@/lib/associate/session";
import { parseCount } from "@/lib/onhands";
import { parseBarcode } from "@/lib/barcode";
import { AWAKE_COOKIE } from "@/lib/env";
import { flash } from "@/lib/flash";
import { fail, text } from "@/lib/form";
import { today } from "@/lib/dates";
import { previousFiscalMonth } from "@/lib/fiscal";
import { checkDraft, monthTitle, pastMonths, sectionsDone, type Draft, type Kind } from "@/lib/sales";
import { parseSku, skuForms } from "@/lib/sku";
import { createClient } from "@/lib/supabase/server";

export async function associateSignIn(form: FormData) {
  const ldap = text(form, "ldap");
  const own = !!form.get("own");
  const { data, error } = await anonClient().rpc("associate_login", { p_ldap: ldap, p_pin: text(form, "pin"), p_own: own });
  if (error) fail("/login", "Could not sign in. Try again.");
  const result = data as { status: "ok" | "wrong" | "locked"; token?: string; temporary?: boolean };
  if (result.status === "locked") fail("/login", "Too many wrong PINs. Ask your supervisor to unlock your login.");
  if (result.status !== "ok") fail("/login", "That LDAP and PIN did not work.");
  // One person per device: a supervisor signed in here is signed out, so their screens cannot be reached.
  await (await createClient()).auth.signOut({ scope: "local" });
  (await cookies()).delete(AWAKE_COOKIE);
  await endAssociate();
  await setAssociate(result.token!, own);
  redirect(result.temporary ? "/my/pin" : "/my");
}

export async function associateSignOut() {
  await endAssociate();
  redirect("/login");
}

export async function changePin(form: FormData) {
  const pin = text(form, "pin");
  if (!/^\d{4}$/.test(pin)) fail("/my/pin", "The PIN must be 4 digits.");
  if (pin !== text(form, "confirm")) fail("/my/pin", "The two PINs do not match.");
  if ((await mine<string>("associate_change_pin", { p_pin: pin })) === "same") fail("/my/pin", "Pick a PIN that is not the temporary one.");
  await flash("PIN saved.");
  redirect("/my");
}

/** Holds off the idle sign-out on a shared device while someone is typing. */
export async function stillHere() {
  await mine("associate_me");
}

const WHY: Record<string, string> = {
  gone: "That item changed. The list is up to date now.",
  out: "Out of stock items wait for your supervisor to correct the on-hands.",
  taken: "The same thing is already open there.",
};

async function change(name: "associate_done" | "associate_undo", form: FormData, saved: string) {
  const result = await mine<string>(name, { p_flag: text(form, "id") });
  await flash(result === "ok" ? saved : WHY[result] ?? "Could not save it. Try again.");
  refresh();
}

export async function doneItem(form: FormData) {
  await change("associate_done", form, "Marked done.");
}

export async function packFound(form: FormData) {
  const result = await mine<string>("associate_pack", { p_change: text(form, "change") });
  await flash(result === "ok" ? "Marked done." : WHY[result] ?? "Could not save it. Try again.");
  refresh();
}

export async function undoDone(form: FormData) {
  await change("associate_undo", form, "Back on the list.");
}

export async function saveNoStock(_: { error: string }, form: FormData) {
  const sku = parseSku(text(form, "sku"));
  if (sku === null) return { error: "A SKU is 6 or 10 digits." };
  // With none, the date and comment would go for every SKU already listed.
  if (!sku && text(form, "adding")) return { error: "Type or scan the SKU." };
  const due = text(form, "due");
  const noDue = !!text(form, "no_due");
  const result = await mine<string>("associate_no_stock", {
    p_flag: text(form, "id"), p_sku: sku, p_description: text(form, "description"),
    p_barcode: parseBarcode(text(form, "barcode")) ?? "",
    p_due: !noDue && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, p_no_due: noDue, p_comment: text(form, "comment"),
  });
  if (result === "sku") return { error: "Type or scan the SKU." };
  await flash(result === "ok" ? "Saved as out of stock." : WHY.gone);
  redirect(safeReturn(text(form, "back")));
}

/** What an associate changed a SKU's on-hands from and to, for the supervisor to check. */
export async function saveOnHands(form: FormData) {
  const id = text(form, "id");
  const sku = text(form, "sku");
  const was = parseCount(form.get("was"));
  const became = parseCount(form.get("became"));
  const back = safeReturn(text(form, "back"));
  const here = `/my/stock/${id}?sku=${encodeURIComponent(sku)}${back.startsWith("/my/bay/") ? "&from=bay" : ""}`;
  if (was === null || became === null) fail(`${here}&onhands=1`, "Enter both counts as whole numbers.");
  const result = await mine<string>("associate_onhands", { p_flag: id, p_sku: sku, p_was: was, p_became: became, p_note: text(form, "note") });
  await flash(result === "ok" ? "Sent to your supervisor to check." : WHY.gone);
  redirect(back);
}

export async function findMyBarcode(scanned: string): Promise<{ barcode: string; sku: string; description: string } | null> {
  const barcode = parseBarcode(scanned);
  if (!barcode) return null;
  return { barcode, ...(await mine<{ sku: string; description: string }>("associate_find_barcode", { p_barcode: barcode })) };
}

export async function findMyDescription(typed: string): Promise<string> {
  const forms = skuForms(parseSku(typed) ?? "");
  return forms.length ? mine<string>("associate_find_description", { p_skus: forms }) : "";
}

export async function saveMyReview(_: { error: string }, form: FormData) {
  const aisle = text(form, "aisle");
  const kind: Kind = text(form, "kind") === "weekly" ? "weekly" : "monthly";
  const start = text(form, "start");
  let draft: Draft;
  try {
    draft = JSON.parse(text(form, "draft"));
  } catch {
    return { error: "Could not read the form. Try saving again." };
  }
  const checked = checkDraft(draft);
  if (checked.error !== undefined) return { error: checked.error };
  const result = await mine<string>("associate_save_review", {
    p_aisle: aisle, p_kind: kind, p_start: start, p_as_of: draft.asOf, p_bays: checked.bays, p_skus: checked.skus,
  });
  if (result !== "ok") return { error: "The review did not save. Your entries are still here; try again." };
  // Last month's review that is still missing a part goes back to the home card, which lists what is left.
  const left = 4 - sectionsDone(checked.bays, checked.skus);
  if (kind === "monthly" && pastMonths(today()).includes(start)) {
    await flash(left ? `Saved. ${left} ${left === 1 ? "section" : "sections"} left for ${monthTitle(start)}.` : `${monthTitle(start)} saved.`);
    redirect(`/my/past?saved=${aisle}:${kind}:${start}`);
  }
  if (left && kind === "monthly" && start === previousFiscalMonth(today()).key) {
    await flash(`Saved. ${left} ${left === 1 ? "section" : "sections"} left to finish.`);
    redirect(`/my?saved=${aisle}:${kind}:${start}`);
  }
  await flash("Sales review saved.");
  redirect(`/my/sales?aisle=${aisle}&kind=${kind}&start=${start}&saved=1`);
}
