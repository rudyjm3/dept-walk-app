"use client";

import { useEffect, useState } from "react";
import { FLASH_COOKIE, readFlash } from "@/lib/flash-cookie";

/** Fired after each save, for anything that needs to refresh. */
export const SAVED_EVENT = "app-saved";

/** Shows each success message for 6 seconds, or until closed. */
export function Toast() {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  // A save can land on the same screen, so watch for the cookie rather than a page change.
  useEffect(() => {
    const timer = setInterval(() => {
      const message = readFlash(document.cookie);
      if (!message) return;
      document.cookie = `${FLASH_COOKIE}=; path=/; max-age=0`;
      setToast({ id: Date.now(), message });
      window.dispatchEvent(new Event(SAVED_EVENT));
    }, 300);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3">
      {toast && <ToastCard message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

export function ToastCard({ message, onClose }: { message: string; onClose?: () => void }) {
  return (
    <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border-2 border-[#166534] bg-white py-2 pl-4 pr-2 shadow-lg">
      <span className="flex-1 font-semibold text-[#166534]">{message}</span>
      <button type="button" aria-label="Close" onClick={onClose}
        className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border border-[#d9ddd6] text-[#17212b]">
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}
