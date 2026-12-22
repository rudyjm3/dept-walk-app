import type { SupabaseClient } from "@supabase/supabase-js";
import { parseBarcode } from "@/lib/barcode";
import { parseSku } from "@/lib/sku";

export type BarcodeItem = { barcode: string; sku: string; description: string };

/**
 * Keeps what was just saved against the barcode that was scanned, so the next scan fills it in.
 * A row with no barcode or no SKU is skipped, and a failure never blocks saving the fixture.
 */
export async function rememberBarcodes(supabase: SupabaseClient, rows: { barcode: string; sku: string; description: string }[]) {
  const byBarcode = new Map<string, BarcodeItem>();
  for (const r of rows) {
    const barcode = parseBarcode(r.barcode);
    const sku = parseSku(r.sku);
    if (barcode && sku) byBarcode.set(barcode, { barcode, sku, description: r.description.trim().slice(0, 120) });
  }
  if (!byBarcode.size) return;
  await supabase.from("barcode_items").upsert(
    [...byBarcode.values()].map((b) => ({ ...b, updated_at: new Date().toISOString() })),
    { onConflict: "owner_id,barcode" },
  );
}
