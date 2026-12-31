"use client";

import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { findBarcode, findDescription } from "@/app/bays/barcode-actions";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { parseBarcode } from "@/lib/barcode";
import { formatSku, parseSku } from "@/lib/sku";

const SUPERVISOR = { findBarcode, findDescription };

type Status = { tone: "found" | "new" | "error"; text: string };

const TONE: Record<Status["tone"], string> = {
  found: "border-[#8fb0f0] bg-[#e6eefb] text-[#12283d]",
  new: "border-[#e0b866] bg-[#fdf0d8] text-[#5e4108]",
  error: "border-warn bg-white text-warn",
};

/**
 * One SKU and description on a clip strip or wing stack, with a Scan barcode button under them. The inputs
 * stay ordinary form fields marked data-scan="sku" and data-scan="description"; a scan fills them in.
 * A handheld scanner that types the barcode into the SKU box and presses Enter works the same way.
 */
export function ScanRow({ children, keep = false, onSku, lookup = SUPERVISOR }: { children: ReactNode; /** How an associate looks things up, with their own sign-in. */ lookup?: { findBarcode: typeof findBarcode; findDescription: typeof findDescription }; /** Told the SKU a scan filled in. */ onSku?: (sku: string) => void; /** Sending the form may not save it, so the scan stays until this row is replaced. */ keep?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  // The description this row filled in from a typed SKU, so it can be replaced if the SKU changes.
  const filled = useRef("");
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  // Held in state: React puts a hidden input's own value back on every redraw, so one set by hand is lost.
  const [barcode, setBarcode] = useState("");
  const { pending } = useFormStatus();
  const [wasPending, setWasPending] = useState(pending);
  if (wasPending !== pending) {
    setWasPending(pending);
    // Saved: the rows may have moved up, so a barcode must not carry over to another item.
    if (!pending && !keep) { setBarcode(""); setStatus(null); }
  }

  const field = (name: string) => box.current?.querySelector<HTMLInputElement>(`[data-scan="${name}"]`) ?? null;

  async function apply(raw: string) {
    const code = parseBarcode(raw);
    const sku = field("sku");
    const description = field("description");
    if (!code || !sku) return setStatus({ tone: "error", text: "That did not read as a barcode. Try again." });
    setBarcode(code);
    // A SKU already in the box stays, so an item saved earlier only needs a scan and a save.
    // A handheld leaves the scanned code in the box, and a label code is as long as a SKU.
    if (!parseSku(sku.value) || parseBarcode(sku.value)) sku.value = "";
    setStatus(null);
    // The SKU box may be empty or about to change, so the form must not be saved until the lookup is back.
    sku.setCustomValidity("Checking the barcode. Try again in a moment.");
    let known: Awaited<ReturnType<typeof findBarcode>> = null;
    try { known = await lookup.findBarcode(code); } catch { /* offline or locked: treat it as a new barcode */ }
    finally { sku.setCustomValidity(""); }
    if (known?.sku) {
      sku.value = formatSku(known.sku);
      if (description) description.value = known.description;
      onSku?.(sku.value);
      setStatus({ tone: "found", text: "Found it. SKU and description are filled in. Change them if the item is different now." });
    } else if (known && sku.value) {
      setStatus({ tone: "new", text: "New barcode. If the SKU above is this item, just save. If not, change the SKU and description first. Next time a scan fills them in." });
    } else {
      sku.focus();
      setStatus({
        tone: known ? "new" : "error",
        text: known
          ? "New barcode. The barcode is not the SKU, so type the SKU from the label and a description once, then save. Next time you scan it, both fill in."
          : "Could not check saved items. Type the SKU and description, then save.",
      });
    }
  }

  // Fills the description saved for a typed SKU. One typed by hand is never overwritten.
  async function describe(sku: HTMLInputElement) {
    const description = field("description");
    const digits = parseSku(sku.value);
    if (!description) return;
    if (filled.current && description.value === filled.current) description.value = "";
    filled.current = "";
    if (!digits || description.value.trim()) return;
    let known = "";
    try { known = await lookup.findDescription(digits); } catch { /* offline or locked: leave it to be typed */ }
    // The SKU may have changed, or a description been typed, while looking.
    if (!known || parseSku(sku.value) !== digits || description.value.trim()) return;
    description.value = filled.current = known;
    setStatus({ tone: "found", text: "Filled in the description saved for this SKU. Save to keep it." });
  }

  // A handheld types the barcode into the SKU box. No SKU starts 98, so a label code cannot be mistaken for one.
  const typed = (el: EventTarget) => (el instanceof HTMLInputElement && el.dataset.scan === "sku" && parseBarcode(el.value) ? el.value : null);
  const onKeyDown = (e: KeyboardEvent) => {
    const raw = e.key === "Enter" ? typed(e.target) : null;
    if (raw) { e.preventDefault(); apply(raw); }
  };
  const onBlur = (e: FocusEvent) => {
    const raw = typed(e.target);
    if (raw) return void apply(raw);
    if (e.target instanceof HTMLInputElement && e.target.dataset.scan === "sku" && e.target.value !== e.target.defaultValue) describe(e.target);
  };

  // A handheld trigger pulled with no box selected types into the page: a fast run of digits ending in Enter.
  const scan = useRef(apply);
  useEffect(() => { scan.current = apply; });
  useEffect(() => {
    let typedSoFar = "", last = 0;
    const key = (e: globalThis.KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]")) return void (typedSoFar = "");
      // With several rows, the first one still empty takes the scan.
      const rows = [...document.querySelectorAll<HTMLElement>("[data-scanrow]")].filter((r) => r.offsetParent);
      const mine = rows.find((r) => !r.querySelector<HTMLInputElement>('[data-scan="sku"]')?.value) ?? rows[0];
      if (mine !== box.current) return;
      if (e.timeStamp - last > 80) typedSoFar = "";
      last = e.timeStamp;
      if (/^\d$/.test(e.key)) typedSoFar += e.key;
      else if (e.key === "Enter" && parseBarcode(typedSoFar)) { e.preventDefault(); scan.current(typedSoFar); typedSoFar = ""; }
      else if (e.key !== "Shift") typedSoFar = "";
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, []);

  const button = (
    <button type="button" className="btn-light gap-2" onClick={() => { setStatus(null); setScanning(true); }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" /><path d="M7 8v8M11 8v8M14 8v8M17 8v8" />
      </svg>
      Scan barcode
    </button>
  );

  return (
    <div ref={box} data-scanrow className="flex flex-col gap-1.5" onKeyDown={onKeyDown} onBlur={onBlur}>
      <input type="hidden" name="barcode" value={barcode} />
      {children}
      {button}
      {status && <p role="status" className={`rounded-lg border p-2.5 text-sm ${TONE[status.tone]}`}>{status.text}</p>}
      {scanning && (
        <BarcodeScanner
          onCode={(code) => { setScanning(false); apply(code); }}
          onClose={(typeInstead) => { setScanning(false); if (typeInstead) setTimeout(() => field("sku")?.focus(), 0); }}
        />
      )}
    </div>
  );
}
