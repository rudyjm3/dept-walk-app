"use client";

import { useEffect, useRef, useState } from "react";
import { parseBarcode } from "@/lib/barcode";

type Detector = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };
type DetectorCtor = new (options?: { formats: string[] }) => Detector;
type Stop = { stop(): void };

const FORMATS = ["upc_a", "upc_e", "ean_13", "ean_8", "code_128"];

/**
 * Full-screen camera view that reads a shelf label barcode on its own. Chrome on Android has a
 * built-in reader; anything else falls back to ZXing, loaded only then. A mis-read is ignored
 * until the check digit works out, so a wrong barcode is never handed back.
 */
export function BarcodeScanner({ onCode, onClose }: { onCode: (barcode: string) => void; onClose: (typeInstead: boolean) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const handlers = useRef({ onCode, onClose });
  const [problem, setProblem] = useState("");
  const [unknown, setUnknown] = useState("");
  const [torch, setTorch] = useState<{ available: boolean; on: boolean; toggle: () => void }>({ available: false, on: false, toggle: () => {} });

  useEffect(() => { handlers.current = { onCode, onClose }; });

  useEffect(() => {
    cancel.current?.focus();
    const el = video.current;
    let finished = false;
    let timer: number | undefined;
    let stream: MediaStream | undefined;
    let zxing: Stop | undefined;

    const stopAll = () => {
      finished = true;
      if (timer !== undefined) window.clearInterval(timer);
      zxing?.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
    const found = (raw: string) => {
      const barcode = parseBarcode(raw);
      if (finished) return;
      if (!barcode) return setUnknown(raw.slice(0, 40));
      stopAll();
      handlers.current.onCode(barcode);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") handlers.current.onClose(false); };
    document.addEventListener("keydown", onKey);

    async function start() {
      if (!el || !navigator.mediaDevices?.getUserMedia) {
        setProblem("The camera is not available here. Type the SKU instead.");
        return;
      }
      const Native = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
      try {
        if (Native) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
          if (finished) return stopAll();
          el.srcObject = stream;
          await el.play();
          const track = stream.getVideoTracks()[0];
          const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
          if (caps.torch) {
            let on = false;
            const toggle = () => {
              on = !on;
              track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {});
              setTorch({ available: true, on, toggle });
            };
            setTorch({ available: true, on, toggle });
          }
          const detector = new Native({ formats: FORMATS });
          let busy = false;
          timer = window.setInterval(async () => {
            if (busy || finished || el.readyState < 2) return;
            busy = true;
            try { for (const r of await detector.detect(el)) found(r.rawValue); } catch { /* a frame that cannot be read */ }
            busy = false;
          }, 200);
        } else {
          const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
          const hints = new Map();
          hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.CODE_128]);
          const reader = new BrowserMultiFormatReader(hints);
          const controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, el, (result) => {
            if (result) found(result.getText());
          });
          if (finished) controls.stop(); else zxing = controls;
        }
      } catch {
        setProblem("The camera did not open. Allow camera access for this site, or type the SKU instead.");
      }
    }
    start();

    return () => {
      document.removeEventListener("keydown", onKey);
      stopAll();
    };
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label="Scan barcode" className="fixed inset-0 z-50 flex flex-col bg-[#0f1417] text-white">
      <div className="flex items-center justify-between p-4">
        <button ref={cancel} type="button" onClick={() => onClose(false)} className="min-h-11 cursor-pointer rounded-lg border border-[#6b7782] px-4 font-semibold">Cancel</button>
        {torch.available && (
          <button type="button" onClick={torch.toggle} aria-pressed={torch.on} className="min-h-11 cursor-pointer rounded-lg border border-[#6b7782] px-4 font-semibold aria-pressed:bg-white aria-pressed:text-[#0f1417]">Flashlight</button>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#2a3238]">
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        {!problem && (
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-[80%] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border-[3px] border-white">
            <div className="absolute left-3 right-3 top-1/2 h-0.5 bg-[#e5484d]" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3 p-4">
        {problem
          ? <p role="alert" className="text-center text-base">{problem}</p>
          : <p role="status" className="text-center text-base font-semibold">{unknown ? `Read "${unknown}", which is not a barcode this app knows.` : "Hold steady over the barcode. It reads on its own."}</p>}
        <button type="button" onClick={() => onClose(true)} className="min-h-12 cursor-pointer rounded-lg border border-[#9aa5b1] px-4 font-semibold">Type the SKU instead</button>
      </div>
    </div>
  );
}
