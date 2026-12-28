"use server";

import { parseBarcode } from "@/lib/barcode";
import type { StackSku } from "@/lib/fixtures";
import { parseSku, skuForms } from "@/lib/sku";
import { requireUser } from "@/lib/supabase/server";

/** What a scanned barcode was saved as before, or null for one never entered. */
export async function findBarcode(scanned: string): Promise<{ barcode: string; sku: string; description: string } | null> {
  const barcode = parseBarcode(scanned);
  if (!barcode) return null;
  const supabase = await requireUser();
  const { data } = await supabase.from("barcode_items").select("sku, description").eq("barcode", barcode).maybeSingle();
  return data ? { barcode, sku: data.sku, description: data.description } : { barcode, sku: "", description: "" };
}

/** The description last saved for a SKU, from scanned barcodes, clip strips or wing stacks. Blank when there is none. */
export async function findDescription(typed: string): Promise<string> {
  const forms = skuForms(parseSku(typed) ?? "");
  if (!forms.length) return "";
  const supabase = await requireUser();
  const [scanned, strips, stacked, ...extra] = await Promise.all([
    supabase.from("barcode_items").select("description").in("sku", forms).neq("description", "").order("updated_at", { ascending: false }).limit(1),
    supabase.from("clip_strips").select("item").in("sku", forms).neq("item", "").limit(1),
    supabase.from("wing_stack_skus").select("description").in("sku", forms).neq("description", "").limit(1),
    // Products past the first on a clip strip.
    ...forms.map((sku) => supabase.from("clip_strips").select("more_skus").contains("more_skus", JSON.stringify([{ sku }])).limit(5)),
  ]);
  const more = extra.flatMap((r) => (r.data ?? []).flatMap((s) => s.more_skus as StackSku[])).find((k) => forms.includes(k.sku) && k.description);
  return scanned.data?.[0]?.description ?? strips.data?.[0]?.item ?? stacked.data?.[0]?.description ?? more?.description ?? "";
}
