import type { Spot } from "./spots";

/** What the tablet keeps so walks can be done with no signal. No names are stored. */
export type PackAisle = {
  id: string; label: string; oneRun: boolean; departmentId: string;
  checks: { key: string; label: string; spots: Spot[] }[];
};
export type Pack = { savedAt: number; departments: { id: string; number: string; name: string }[]; aisles: PackAisle[] };

export type Entries = Record<string, { status: string; note: string; spots: string[] }>;
export type QueuedWalk = {
  id: string; aisle: string; label: string; on: string; keys: string[]; entries: Entries;
  /** When it was walked, so a late send takes its place in order. */
  at: string;
  /** Set when the server turned it down, so it is not retried on its own. */
  problem?: string;
};

export type SendResult = { status: "saved"; walk: string } | { status: "offline" | "locked" | "rejected" };

const PACK = "offline-pack";
const OUTBOX = "walk-outbox";
export const OUTBOX_EVENT = "walk-outbox";

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export const readPack = () => read<Pack | null>(PACK, null);
export const writePack = (pack: Pack) => { try { localStorage.setItem(PACK, JSON.stringify(pack)); } catch {} };
export const readOutbox = () => read<QueuedWalk[]>(OUTBOX, []);

/** Throws if the tablet cannot store it, so the caller keeps the form filled in. */
export function writeOutbox(list: QueuedWalk[]) {
  localStorage.setItem(OUTBOX, JSON.stringify(list));
  window.dispatchEvent(new Event(OUTBOX_EVENT));
}

export const enqueue = (walk: QueuedWalk) => writeOutbox([...readOutbox().filter((w) => w.id !== walk.id), walk]);
export const dequeue = (id: string) => writeOutbox(readOutbox().filter((w) => w.id !== id));

export async function sendWalk(walk: QueuedWalk): Promise<SendResult> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12_000);
  try {
    const response = await fetch("/api/walks", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(walk), signal: stop.signal,
    });
    if (response.status === 401 || response.status === 423) return { status: "locked" };
    if (response.status === 400) return { status: "rejected" };
    if (!response.ok) return { status: "offline" };
    const { walk: saved } = await response.json();
    return saved ? { status: "saved", walk: saved } : { status: "offline" };
  } catch {
    return { status: "offline" };
  } finally {
    clearTimeout(timer);
  }
}

/** Sends waiting walks oldest first, stopping as soon as one cannot get through. */
export async function flush(
  queue: QueuedWalk[],
  send: (walk: QueuedWalk) => Promise<SendResult>,
  done: (walk: QueuedWalk, result: SendResult) => void,
) {
  for (const walk of queue) {
    if (walk.problem) continue;
    const result = await send(walk);
    done(walk, result);
    if (result.status === "offline" || result.status === "locked") break;
  }
}
