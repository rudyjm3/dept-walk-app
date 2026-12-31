import { formatSku, type FlagSku } from "@/lib/sku";
import { counts, skuChange, type OnHandsChange } from "@/lib/onhands";
import { skuStock, stockWords } from "@/lib/stock-info";

type Stock = { sku?: string; skus?: FlagSku[]; stock_due?: string | null; stock_no_due?: boolean; stock_comment?: string; onhands_changes?: OnHandsChange[] };

/** What one SKU is, when more is due and any comment. */
export function SkuFacts({ stock, sku }: { stock: Stock; sku: FlagSku }) {
  const said = skuStock(stock, sku.sku);
  return (
    <>
      <p className="text-lg font-bold">SKU {formatSku(sku.sku)}</p>
      {sku.description && <p>{sku.description}</p>}
      <p className="mt-1 font-semibold">{stockWords({ ...said, comment: "" }) || "No date entered"}</p>
      {said.comment && <p className="muted">“{said.comment}”</p>}
    </>
  );
}

/** An out of stock item's SKUs as cards, with where each one's on-hands stand. */
export function StockSkuList({ stock }: { stock: Stock }) {
  const skus = (stock.skus?.length ? stock.skus : stock.sku ? [{ sku: stock.sku, description: "" }] : []).filter((k) => k.sku);
  return skus.map((k) => {
    const change = skuChange(stock.onhands_changes, k.sku);
    return (
      <div key={k.sku} className="min-w-0 break-words rounded-lg border-[1.5px] border-line p-3">
        <SkuFacts stock={stock} sku={k} />
        {change?.status === "pending" && (
          <p className="mt-2 rounded-lg bg-amber-soft p-2 font-semibold">{change.associates?.name ?? "An associate"} changed on-hands {counts(change)}. Check it.</p>
        )}
        {change?.status === "ok" && <p className="mt-2 font-semibold">✓ On-hands corrected</p>}
      </div>
    );
  });
}
