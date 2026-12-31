"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { handledItem, setHandled, type Handled } from "@/lib/handled";
import type { ItemResult } from "@/lib/item-work";
import type { Removed } from "@/lib/removed";
import { Icon } from "./Icon";
import { Link } from "./Link";
import { ScanRow } from "./ScanRow";
import { StockFields } from "./StockFields";
import { ownStock, skuStock, stockSkus } from "@/lib/stock-info";
import { bySku, openSkus, toPack, waiting, type OnHandsChange } from "@/lib/onhands";
import { FoundCard, StockSkuList } from "./StockSkuList";
import { formatSku, type FlagSku } from "@/lib/sku";
import { SAVED_EVENT } from "./Toast";

/** Asked of the server directly rather than as a form action, which would redraw the list and take the item away. */
async function ask(body: { do: "finish" | "undo" | "delete" | "restore" | "nostock" | "stock" | "pack" | "ok"; id: string; change?: string; seen?: string; sku?: string; due?: string; noDue?: boolean; comment?: string; rows?: Record<string, unknown>[]; by?: "associate" | "me"; removed?: Removed }): Promise<ItemResult> {
  try {
    const response = await fetch("/api/items", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000),
    });
    if (response.status === 401 || response.status === 423) {
      // Asks for the PIN or password, as any other tap would.
      location.reload();
      return { error: "Unlock the app and try again." };
    }
    if (response.ok) return await response.json();
  } catch {}
  return { error: "No answer from the app. Check the signal and try again." };
}

/**
 * An open item with its two "did it" buttons, and Edit and Delete behind three dots. Once done or deleted
 * it stays in its place as a navy bar with Undo, until the list is opened again.
 */
export function ItemCard({ id, loaded, edit, label, tags = [], post = false, stock, children }: {
  /** What was said about something out of stock. */
  stock?: { sku?: string; skus?: FlagSku[]; stock_due?: string | null; stock_no_due?: boolean; stock_comment?: string; onhands_changes?: OnHandsChange[] };
  /** The issue names, which say whether there is stock to deal with. */
  tags?: string[];
  /** A clip strip or wing stack, which already says what it holds. */
  post?: boolean;
  /** Missing for a note about a whole aisle, which a walk closes. */
  id: string | null;
  /** When the server drew this list, to tell whether it already knows what was done here. */
  loaded: number;
  /** Left out where there is nothing more to edit than what is on the screen. */
  edit?: string; label: string; children: ReactNode;
}) {
  const [state, setState] = useState<Handled | null>(() => (id ? handledItem(id) : null));
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const done = state && state.at > loaded ? state : null;
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const sku = useRef<HTMLInputElement>(null);
  const out = tags.includes("Out of stock");
  const panel = useRef<HTMLDivElement>(null);
  const said = (suffix = "") => {
    const field = (name: string) => panel.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}${suffix}"]`);
    return { due: field("due")?.value ?? "", noDue: !!(field("no_due") as HTMLInputElement | null)?.checked, comment: field("comment")?.value ?? "" };
  };
  // SKUs are each corrected on the item's own page. Without one there is only the item to close.
  const listed = stock ? stockSkus(stock) : [];
  const skus = listed.filter((k) => k.sku);
  const changes = stock?.onhands_changes ?? [];
  const cards = bySku(tags, skus, changes);
  const found = tags.includes("Needs pack down") ? toPack(changes, listed) : [];

  const outOfStock = () => start(async () => {
    setError("");
    const result = await ask({ do: "nostock", id: id!, sku: sku.current?.value ?? "", ...said() });
    if ("error" in result) return setError(result.error);
    setAsking(false);
    window.dispatchEvent(new Event(SAVED_EVENT));
    router.refresh();
  });

  const change = () => start(async () => {
    setError("");
    // Saved row for row, including products known only by their description.
    const rows = listed.length ? listed.map((k, i) => ({ sku: k.sku, ...said(`_${i}`) })) : [{ sku: "", ...said() }];
    const result = await ask({ do: "stock", id: id!, rows });
    if ("error" in result) return setError(result.error);
    setAsking(false);
    window.dispatchEvent(new Event(SAVED_EVENT));
    router.refresh();
  });

  // Leaves the item on the list, with less to do.
  const step = (body: Parameters<typeof ask>[0]) => start(async () => {
    setError("");
    const result = await ask(body);
    if ("error" in result) return setError(result.error);
    window.dispatchEvent(new Event(SAVED_EVENT));
    router.refresh();
  });
  // The last thing to do on the item closes it, with Undo.
  const pack = (change: string) => (found.length === 1 && !out
    ? run({ do: "pack", change }, "You did it")
    : step({ do: "pack", id: id!, change }));

  const run = (body: Omit<Parameters<typeof ask>[0], "id">, text: string) => start(async () => {
    setError("");
    const result = await ask({ ...body, id: id! });
    if ("error" in result) return setError(result.error);
    const next = text ? { text, at: result.at, removed: result.removed } : null;
    setHandled(id!, next);
    setState(next);
    window.dispatchEvent(new Event(SAVED_EVENT));
  });

  const button = "press min-h-[46px] cursor-pointer rounded-lg border-[1.5px] border-edge bg-white px-1.5 font-semibold";
  const noStockPanel = (
    <div ref={panel} className="flex flex-col gap-2 rounded-lg bg-ground p-3">
              <ScanRow>
                <label className="field">{post ? "SKU, if only one item is out" : "SKU"}<input ref={sku} className="input" data-scan="sku" inputMode="numeric" autoComplete="off" /></label>
              </ScanRow>
              <StockFields />
              <div className="grid grid-cols-[2fr_1fr] gap-2">
                <button type="button" className="btn" disabled={busy} onClick={outOfStock}>{busy ? "Saving…" : "Save as out of stock"}</button>
                <button type="button" className={button} onClick={() => setAsking(false)}>Cancel</button>
              </div>
            </div>
  );

  if (done) return (
    <div className="flex flex-col gap-2.5 border-b border-line py-3 last:border-b-0">
      <div className="opacity-60">{children}</div>
      <div role="status" className="flex min-h-[46px] items-center gap-2.5 rounded-lg bg-ink pl-3 pr-1.5 font-semibold text-white">
        <span className="pop"><Icon name="check" size={24} width={3} /></span>
        <span className="min-w-0 flex-1">{done.text}</span>
        <button type="button" disabled={busy} className="min-h-11 cursor-pointer px-2.5 underline"
          onClick={() => run(done.removed ? { do: "restore", removed: done.removed } : { do: "undo" }, "")}>{busy ? "Undoing…" : "Undo"}</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );

  return (
    <div className="flex flex-col gap-2.5 border-b border-line py-3 last:border-b-0">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        {(edit || id) && <Menu edit={edit} label={label} onDelete={id ? () => run({ do: "delete" }, "Deleted") : undefined} />}
      </div>
      {id && found.map((c) => (
        <FoundCard key={c.id} change={c}>
          <button type="button" className="btn" disabled={busy} onClick={() => pack(c.id)}>Done</button>
        </FoundCard>
      ))}
      {id && cards ? (
        <>
          <StockSkuList stock={stock!} actions={(c) => (
            <div className="mt-2 flex flex-col gap-2">
              <button type="button" className="btn" disabled={busy} onClick={() => step({ do: "ok", id, change: c.id, seen: c.created_at })}>Change is OK</button>
              <Link href={`/open/stock/${id}?back=${c.id}`} className="btn-light">I found some, I changed it back</Link>
            </div>
          )} />
          {(!waiting(changes).length || openSkus(skus, changes).length > waiting(changes).length) && <Link href={`/open/stock/${id}`} className={found.length ? "btn-light" : "btn"}>Open</Link>}
        </>
      ) : id && found.length && !out ? (
        // Just the found stock: its own Done buttons are above.
        asking ? noStockPanel : <button type="button" className={button} disabled={busy} onClick={() => setAsking(true)}>No stock</button>
      ) : id ? (
        <>
          {out && <p className="text-[15px] font-semibold">On-hands corrected?</p>}
          <div className="grid grid-cols-[1.5fr_1fr] gap-2">
            <button type="button" className={button} disabled={busy} onClick={() => run({ do: "finish", by: "associate" }, "Associate did it")}>{out ? "Yes, by associate" : "Associate did it"}</button>
            <button type="button" className={button} disabled={busy} onClick={() => run({ do: "finish", by: "me" }, "You did it")}>{out ? "Yes, by me" : "I did it"}</button>
          </div>
          {!out && tags.includes("Needs pack down") && (asking ? noStockPanel : <button type="button" className={button} disabled={busy} onClick={() => setAsking(true)}>No stock</button>)}
          {out && (asking ? (
            <div ref={panel} className="flex flex-col gap-2 rounded-lg bg-ground p-3">
              {listed.length === 0 ? <StockFields stock={stock && skuStock(stock)} /> : listed.map((k, i) => (
                <fieldset key={i} className="flex min-w-0 flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
                  <legend className="sr-only">{k.sku ? `SKU ${formatSku(k.sku)}` : k.description}</legend>
                  <p aria-hidden className="font-bold">{k.sku && `SKU ${formatSku(k.sku)}`} {k.description}</p>
                  <StockFields suffix={`_${i}`} stock={ownStock(k)} />
                </fieldset>
              ))}
              <div className="grid grid-cols-[2fr_1fr] gap-2">
                <button type="button" className="btn" disabled={busy} onClick={change}>{busy ? "Saving…" : "Save"}</button>
                <button type="button" className={button} onClick={() => setAsking(false)}>Cancel</button>
              </div>
            </div>
          ) : <button type="button" className={button} disabled={busy} onClick={() => setAsking(true)}>Change date or comment</button>)}
        </>
      ) : <p className="muted">Closes when a walk marks it fixed.</p>}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}

function Menu({ edit, label, onDelete }: { edit?: string; label: string; onDelete?: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); dots.current?.focus(); }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const items = [...(box.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
      items[(items.indexOf(document.activeElement as HTMLElement) + 1) % items.length]?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);

  const row = "flex min-h-[50px] w-full cursor-pointer items-center gap-3 px-4 text-left text-[17px] font-semibold";
  return (
    <div ref={box} className="relative -mr-2.5 -mt-2 flex-none">
      <button ref={dots} type="button" aria-label={`${edit ? "Edit or delete" : "Delete"} ${label}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex size-11 cursor-pointer items-center justify-center">
        <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="12" cy="19" r="2.2" /></svg>
      </button>
      {open && (
        <div role="menu" className="menu-in absolute right-2 top-11 z-20 w-40 overflow-hidden rounded-lg bg-white shadow-[0_0_0_1.5px_#12283d,0_10px_24px_rgba(18,40,61,.28)]">
          {edit && <Link href={edit} role="menuitem" className={row}><Icon name="edit" size={22} />Edit</Link>}
          {onDelete && (
            <button type="button" role="menuitem" className={`${row} text-danger ${edit ? "border-t border-line" : ""}`} onClick={() => { setOpen(false); onDelete(); }}>
              <Icon name="trash" size={22} />Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}
