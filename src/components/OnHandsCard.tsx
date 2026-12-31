import { formatSku } from "@/lib/sku";
import type { onHands } from "@/lib/trends";
import { Link } from "./Link";

/** The SKUs open as out of stock, whose on-hands still need correcting. */
export function OnHandsCard({ stock }: { stock: ReturnType<typeof onHands> }) {
  return (
    <section className="card">
      <h2>On-hands to correct</h2>
      {stock.skus.length === 0 && stock.unnamed.length === 0 ? <p className="muted">Nothing is marked out of stock.</p> : (
        <>
          <p className="text-lg font-bold"><span className="text-4xl">{stock.skus.length}</span> out of stock {stock.skus.length === 1 ? "SKU" : "SKUs"}</p>
          {stock.unnamed.length > 0 && <p className="muted">No SKU saved: {stock.unnamed.join(", ")}</p>}
          {stock.skus.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Show SKUs</summary>
              {stock.skus.map((k) => (
                <div key={k.sku} className="border-t border-line py-2">
                  <p className="font-bold">{k.places.join(", ")}</p>
                  <p>SKU {formatSku(k.sku)} {k.description}</p>
                  {k.notes?.map((n) => <p key={n} className="muted">{n}</p>)}
                  {k.checks?.map((c) => <p key={c.id} className="mt-2 rounded-lg bg-amber-soft p-2 font-semibold">{k.places.length > 1 && `${c.place}: `}{c.said}</p>)}
                </div>
              ))}
            </details>
          )}
          <Link href="/open" className="btn-light">Go to open items</Link>
        </>
      )}
    </section>
  );
}
