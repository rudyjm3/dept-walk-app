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
      {toast && <ToastCard key={toast.id} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  );
}

export function ToastCard({ message, onClose }: { message: string; onClose?: () => void }) {
  return (
    <div className="toast-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-[#14201d] py-2.5 pl-3 pr-2 text-white shadow-[0_12px_32px_-8px_rgba(9,20,17,0.55)] ring-1 ring-white/15">
      <span className="flex size-9 flex-none items-center justify-center rounded-full bg-[#34d399] text-[#06281d]">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden><path d="M3.5 9.5l3.6 3.6L14.5 5.4" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
      <span className="min-w-0 flex-1 text-base font-semibold leading-snug">{message}</span>
      <button type="button" aria-label="Close" onClick={onClose}
        className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full text-[#c9d6d1] hover:bg-white/10 hover:text-white">
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}
