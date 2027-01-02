"use client";

import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import { hasPicked, tagChoices } from "@/lib/tag-filter";
import { tagColor } from "@/lib/tags";
import { Tags } from "./Tags";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
/** Used where the browser will not keep anything. */
const memory = new Map<string, string>();
const read = (key: string) => {
  try { return sessionStorage.getItem(key) ?? memory.get(key) ?? ""; } catch { return memory.get(key) ?? ""; }
};
const write = (key: string, value: string) => {
  memory.set(key, value);
  try { sessionStorage.setItem(key, value); } catch {}
  listeners.forEach((l) => l());
};

/**
 * The tags picked to filter the open lists by. One pick follows the person from list to list, and back
 * from an item they opened, until they clear it or close the app. `who` keeps people on a shared device apart.
 */
export function useTagFilter(who: string) {
  const key = `tag-filter:${who}`;
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "");
  const picked = useMemo<string[]>(() => (raw ? raw.split("\n") : []), [raw]);
  const set = useCallback((tags: string[]) => write(key, tags.join("\n")), [key]);
  return [picked, set] as const;
}

const plural = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

/** The Filter button, the tags picked, and the sheet to pick them on. */
export function TagFilterBar({ items, picked, onPick, strip }: {
  /** Everything on the list that is still open, filtered or not. */
  items: { tags: string[] }[];
  picked: string[];
  onPick: (tags: string[]) => void;
  /** Across the screen under the page header, rather than a box within the page. */
  strip?: boolean;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const shown = items.filter((i) => hasPicked(i.tags, picked)).length;
  const toggle = (tag: string) => onPick(picked.includes(tag) ? picked.filter((t) => t !== tag) : [...picked, tag]);
  const close = () => sheet.current?.close();
  return (
    <div className={`flex flex-col gap-2 bg-white ${strip ? "filter-strip" : "rounded-xl p-3"}`}>
      <div className="flex items-center gap-3">
        <button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}
          className={`press flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-[1.5px] border-brand px-3.5 font-bold ${picked.length ? "bg-brand text-white" : "bg-white text-brand"}`}>
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>
          {picked.length ? `Filter (${picked.length})` : "Filter by tag"}
        </button>
        {picked.length > 0 && (
          <>
            <p role="status" className="muted min-w-0 flex-1">Showing {shown} of {items.length}</p>
            <button type="button" onClick={() => onPick([])} className="min-h-11 cursor-pointer font-semibold text-brand underline">Clear</button>
          </>
        )}
      </div>
      {picked.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {picked.map((t) => {
            const c = tagColor(t);
            return (
              <button key={t} type="button" aria-label={`Remove ${t}`} onClick={() => toggle(t)}
                className="press flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-[15px] font-semibold"
                style={{ background: c.fill, color: c.ink, borderColor: c.edge }}>
                {t}<span aria-hidden className="text-xl leading-none">×</span>
              </button>
            );
          })}
        </div>
      )}
      {/* A tap on the dimmed page behind lands on the dialog itself. */}
      <dialog ref={sheet} aria-label="Filter by tag" onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        className="mx-auto mb-0 mt-auto max-h-[90dvh] w-full max-w-xl rounded-t-2xl bg-ground p-0 text-ink backdrop:bg-ink/55">
        <div className="flex max-h-[90dvh] flex-col">
          <div className="flex items-center justify-between px-4 pt-3">
            <h2>Filter by tag</h2>
            <button type="button" aria-label="Close" onClick={close} className="size-11 cursor-pointer text-3xl leading-none">×</button>
          </div>
          <p className="muted px-4 pb-2">Pick one or more. Shows items with any of them.</p>
          <div className="min-h-0 overflow-y-auto px-4">
            <ul className="rounded-xl bg-white">
              {tagChoices(items, picked).map(({ tag, count }) => (
                <li key={tag} className="border-b border-line last:border-b-0">
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3">
                    <input type="checkbox" className="size-6 flex-none accent-brand" checked={picked.includes(tag)} onChange={() => toggle(tag)} />
                    <span className="min-w-0"><Tags tags={[tag]} /></span>
                    <span className="muted ml-auto">{count}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-[1fr_2fr] gap-2 p-4">
            <button type="button" className="btn-light" onClick={() => onPick([])}>Clear</button>
            <button type="button" className="btn" onClick={close}>Show {plural(shown)}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export function NothingPicked({ onClear }: { onClear: () => void }) {
  return (
    <div className="card">
      <p>Nothing open with these tags.</p>
      <button type="button" className="btn-light" onClick={onClear}>Clear filter</button>
    </div>
  );
}
