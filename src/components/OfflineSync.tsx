"use client";

import { aisleName } from "@/lib/desk";
import { useEffect, useState } from "react";
import { FLASH_COOKIE } from "@/lib/flash-cookie";
import { usePathname } from "next/navigation";
import { dequeue, flush, OUTBOX_EVENT, readOutbox, readPack, sendWalk, writeOutbox, writePack, type QueuedWalk } from "@/lib/offline";

export const toast = (message: string) => { document.cookie = `${FLASH_COOKIE}=${encodeURIComponent(message)}; path=/; max-age=30`; };

let sending = false;

async function sendWaiting() {
  if (sending) return;
  sending = true;
  try {
    await flush(readOutbox(), sendWalk, (walk, result) => {
      if (result.status === "saved") {
        dequeue(walk.id);
        toast(`${aisleName(walk.label)} walk sent.`);
      }
      if (result.status === "rejected")
        writeOutbox(readOutbox().map((w) => (w.id === walk.id ? { ...w, problem: "The app could not save this walk." } : w)));
    });
  } finally {
    sending = false;
  }
}

async function refreshPack() {
  const saved = readPack();
  if (saved && Date.now() - saved.savedAt < 2 * 60_000) return;
  try {
    const response = await fetch("/api/offline-pack");
    if (response.ok) writePack(await response.json());
    (await navigator.serviceWorker?.ready)?.active?.postMessage("refresh");
  } catch {}
}

/** Sends walks saved without signal, and keeps the offline copy of the aisles current. */
export function OfflineSync() {
  const [waiting, setWaiting] = useState<QueuedWalk[]>([]);
  // Walks are the supervisor's: nothing is sent or fetched on an associate's screens.
  const theirs = /^\/my(\/|$)/.test(usePathname());

  useEffect(() => {
    if (theirs) return;
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const count = () => setWaiting(readOutbox());
    const run = () => { sendWaiting().then(refreshPack); };
    count();
    run();
    const timer = setInterval(run, 30_000);
    window.addEventListener(OUTBOX_EVENT, count);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(timer);
      window.removeEventListener(OUTBOX_EVENT, count);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [theirs]);

  if (theirs || !waiting.length) return null;
  const discard = (walk: QueuedWalk) => {
    if (window.confirm(`Discard the ${aisleName(walk.label)} walk from ${walk.on}? It has not been saved anywhere else.`)) dequeue(walk.id);
  };
  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-3 md:max-w-2xl">
      <div role="status" className="card !border-2 !border-warn">
        <strong>{waiting.length} {waiting.length === 1 ? "walk" : "walks"} waiting to send</strong>
        {waiting.map((w) => (
          <div key={w.id} className="flex items-center justify-between gap-2 text-sm">
            <span>{aisleName(w.label)}, {w.on}{w.problem ? `. ${w.problem}` : ""}</span>
            {w.problem && <button type="button" className="chip" onClick={() => discard(w)}>Discard</button>}
          </div>
        ))}
        <p className="muted">They send on their own when there is signal and the app is unlocked.</p>
      </div>
    </div>
  );
}
