"use server";

import { redirect } from "next/navigation";
import { rememberBarcodes } from "@/lib/barcode-memory";
import { parseBarcode } from "@/lib/barcode";
import { flash } from "@/lib/flash";
import { fail, text } from "@/lib/form";
import { noStock } from "@/lib/item-work";
import { approve, changeBack, corrected, packed } from "@/lib/onhands-work";
import { parseCount } from "@/lib/onhands";
import { parseSku } from "@/lib/sku";
import { readStock, stockRow, stockSaid, stockSkus, withOwnStock } from "@/lib/stock-info";
import { pageUser } from "@/lib/supabase/server";

const here = (id: string) => `/open/stock/${id}`;

/** Back to the item, or to the list once it is no longer out of stock. */
async function after(id: string, problem: string | null, saved: string) {
  if (problem) fail(here(id), problem);
  await flash(saved);
  const supabase = await pageUser();
  const { data } = await supabase.from("flags").select("id").eq("id", id).is("fixed_at", null).contains("issues", ["Out of stock"]).maybeSingle();
  redirect(data ? here(id) : "/open");
}

export async function iCorrected(form: FormData) {
  const id = text(form, "id");
  await after(id, await corrected(await pageUser(), id, text(form, "sku")), "On-hands marked corrected.");
}

export async function changeIsOk(form: FormData) {
  const id = text(form, "id");
  await after(id, await approve(await pageUser(), id, text(form, "change"), text(form, "seen")), "Change checked.");
}

export async function iChangedItBack(form: FormData) {
  const id = text(form, "id");
  const change = text(form, "change");
  const to = parseCount(form.get("to"));
  if (to === null) fail(`${here(id)}?back=${change}`, "Enter the on-hands count now.");
  await after(id, await changeBack(await pageUser(), id, change, text(form, "seen"), to, text(form, "note"), text(form, "shelf") !== "filled"), "Saved.");
}

export async function iPackedIt(form: FormData) {
  const id = text(form, "id");
  const result = await packed(await pageUser(), id, text(form, "change"));
  await after(id, "error" in result ? result.error : null, "Marked done.");
}

export async function saveSku(form: FormData) {
  const id = text(form, "id");
  const sku = text(form, "sku");
  const supabase = await pageUser();
  const { data: f } = await supabase.from("flags").select("sku, skus, stock_due, stock_no_due, stock_comment")
    .eq("id", id).is("fixed_at", null).contains("issues", ["Out of stock"]).maybeSingle();
  if (!f || !stockSkus(f).some((k) => k.sku === sku)) fail(here(id), "That item changed. It is up to date now.");
  const info = readStock(form.get("due"), form.get("no_due"), form.get("comment"));
  const description = text(form, "description").slice(0, 120);
  const skus = stockSkus(f).map((k) => (k.sku === sku ? withOwnStock({ ...k, description }, info) : k));
  const whole = stockSaid(info) ? stockRow(info) : {};
  const saved = await supabase.from("flags").update({ skus, ...whole }).eq("id", id).eq("skus", JSON.stringify(f.skus ?? [])).select("id");
  await after(id, saved.error ? "Could not save it. Try again." : saved.data.length ? null : "That item changed. It is up to date now.", "Saved.");
}

export async function addSku(form: FormData) {
  const id = text(form, "id");
  const add = `${here(id)}?sku=new`;
  const sku = parseSku(text(form, "sku"));
  if (!sku) fail(add, "Type or scan a 6 or 10 digit SKU.");
  const supabase = await pageUser();
  const result = await noStock(supabase, id, sku, readStock(form.get("due"), form.get("no_due"), form.get("comment")));
  if ("error" in result) fail(add, result.error);
  const description = text(form, "description").slice(0, 120);
  if (description) {
    const { data: f } = await supabase.from("flags").select("skus").eq("id", id).maybeSingle();
    if (f) await supabase.from("flags").update({ skus: (f.skus as { sku: string }[]).map((k) => (k.sku === sku ? { ...k, description } : k)) })
      .eq("id", id).eq("skus", JSON.stringify(f.skus));
  }
  await rememberBarcodes(supabase, [{ barcode: parseBarcode(text(form, "barcode")) ?? "", sku, description }]);
  await after(id, null, "SKU added.");
}
