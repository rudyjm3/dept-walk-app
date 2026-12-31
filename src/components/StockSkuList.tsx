import type { ReactNode } from "react";
import { flagSkus, formatSku, type FlagSku } from "@/lib/sku";
import { counts, openSkus, skuChange, withWaiting, type OnHandsChange } from "@/lib/onhands";
import { hasOwnStock, ownStock, skuStock, stockWords } from "@/lib/stock-info";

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

/** Products on the item known only by their description, which have no on-hands to count. */
export function Unnumbered({ stock }: { stock: Stock }) {
  return flagSkus(stock).filter((k) => !k.sku).map((k, i) => (
    <div key={i} className="min-w-0 break-words rounded-lg border-[1.5px] border-line p-3">
      <p className="text-lg font-bold">{k.description}</p>
      <p className="muted">No SKU number. It closes with the item.</p>
      {hasOwnStock(k) && <p className="mt-1 font-semibold">{stockWords(ownStock(k))}</p>}
    </div>
  ));
}

/** An out of stock item's SKUs as cards, with where each one's on-hands stand. */
export function StockSkuList({ stock, actions }: { stock: Stock; /** Buttons for a change waiting to be checked. */ actions?: (change: OnHandsChange) => ReactNode }) {
  const skus = openSkus(withWaiting(flagSkus(stock).filter((k) => k.sku), stock.onhands_changes), stock.onhands_changes);
  const cards = skus.map((k) => {
    const change = skuChange(stock.onhands_changes, k.sku);
    return (
      <div key={k.sku} className="min-w-0 break-words rounded-lg border-[1.5px] border-line p-3">
        <SkuFacts stock={stock} sku={k} />
        {change?.status === "pending" && (
          <p className="mt-2 rounded-lg bg-amber-soft p-2 font-semibold">{change.associates?.name ?? "An associate"} changed on-hands {counts(change)}. Check it.</p>
        )}
        {change?.status === "pending" && actions?.(change)}
      </div>
    );
  });
  return <>{cards}<Unnumbered stock={stock} /></>;
}

/** A SKU the supervisor found stock of, waiting to be packed down. */
export function FoundCard({ change, children }: { change: OnHandsChange; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 break-words rounded-lg border-2 border-amber bg-amber-soft p-3">
      <p className="font-display text-xl font-bold">Pack down · found it</p>
      <div>
        <p className="font-bold">SKU {formatSku(change.sku)}</p>
        {change.back_note && <p>Look: “{change.back_note}”</p>}
        <p>On-hands changed back to {change.back_to}</p>
      </div>
      {children}
    </div>
  );
}
