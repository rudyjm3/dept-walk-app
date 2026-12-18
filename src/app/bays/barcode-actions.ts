"use server";

import { parseBarcode } from "@/lib/barcode";
import { requireUser } from "@/lib/supabase/server";

/** What a scanned barcode was saved as before, or null for one never entered. */
export async function findBarcode(scanned: string): Promise<{ barcode: string; sku: string; description: string } | null> {
  const barcode = parseBarcode(scanned);
  if (!barcode) return null;
  const supabase = await requireUser();
  const { data } = await supabase.from("barcode_items").select("sku, description").eq("barcode", barcode).maybeSingle();
  return data ? { barcode, sku: data.sku, description: data.description } : { barcode, sku: "", description: "" };
}
