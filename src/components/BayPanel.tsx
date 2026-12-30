"use client";

import { alreadyOpen, tagged, type BayWalk, type WalkOpen, type WalkStop } from "@/lib/bay-walk";
import { CHECKS } from "@/lib/checks";
import { tagsFor, walkTag, type WalkTag } from "@/lib/walk-tags";
import { Icon } from "./Icon";
import { Link } from "./Link";
import { ScanRow } from "./ScanRow";

type Props = {
  stop: WalkStop; code: string; hasClipStrips: boolean; wingStacks?: boolean; walk: BayWalk; open: WalkOpen[];
  change: (patch: Partial<BayWalk>) => void;
  /** Called on the way to bay view. Left out with no signal. */
  onBayView?: () => void;
};

/** One bay or cap: what is already open there, every tag from top to bottom, and its own note. */
export function BayPanel({ stop, code, hasClipStrips, wingStacks = true, walk, open, change, onBayView }: Props) {
  const mine = walk.tags[stop.id] ?? {};
  const here = open.filter((o) => o.spot === stop.id);
  const put = (tags: Record<string, string[]>) => {
    const all = { ...walk.tags, [stop.id]: tags };
    if (!Object.keys(tags).length) delete all[stop.id];
    change({ tags: all });
  };
  const flip = (key: string) => {
    if (!(key in mine)) return put({ ...mine, [key]: [] });
    const left = { ...mine };
    delete left[key];
    put(left);
  };
  const flipIssue = (key: string, issue: string) => {
    const list = mine[key] ?? [];
    put({ ...mine, [key]: list.includes(issue) ? list.filter((i) => i !== issue) : [...list, issue] });
  };

  // Finding something fixed means this bay was looked at.
  const fix = (id: string) => change(walk.fixed.includes(id)
    ? { fixed: walk.fixed.filter((x) => x !== id) }
    : { fixed: [...walk.fixed, id], seen: [...new Set([...walk.seen, stop.id])] });

  const chip = (label: string, on: boolean, was: boolean, red: boolean, tap: () => void) => (
    <button key={label} type="button" aria-pressed={on || was} disabled={was} onClick={tap}
      className={`min-h-12 rounded-lg border-[1.5px] px-2 py-1 font-semibold leading-tight ${was ? "border-amber bg-amber-soft" : "cursor-pointer"} ${
        on ? (red ? "border-danger bg-danger text-white" : "border-amber bg-amber") : was ? "" : `border-edge bg-white ${red ? "text-danger" : ""}`}`}>
      {label}{was && <span className="block text-[13px] font-medium">already open</span>}
    </button>
  );
  const tagChip = (t: WalkTag) => chip(t.label, t.key in mine, !t.issues && !!alreadyOpen(open, walk, stop.id, t.key), t.key === "safety", () => flip(t.key));
  const groups = tagsFor(stop, hasClipStrips, wingStacks);
  // Tags this bay no longer offers, such as an answer from the old form, can still be taken off.
  const offered = new Set(groups.flatMap((g) => g.tags.map((t) => t.key)));
  const older = tagged(walk, stop.id).filter((k) => !offered.has(k));

  return (
    <div className="flex flex-col gap-3.5 px-4 pb-5 pt-3.5">
      {here.length > 0 && (
        <div className="rounded-lg bg-ground px-3 py-1">
          {here.map((o) => {
            const fixed = walk.fixed.includes(o.id);
            return (
              <div key={o.id} className="flex min-h-[58px] items-center gap-2.5 border-b border-line py-1.5 last:border-b-0">
                <span className="min-w-0 flex-1 leading-snug">
                  <strong>{o.tags.join(", ")}</strong> {o.since && <span className="text-sm font-semibold text-[#7a2e0e]">{o.since}</span>}
                  {o.detail && <span className="block break-words">{o.detail}</span>}
                </span>
                <button type="button" aria-pressed={fixed} onClick={() => fix(o.id)}
                  className={`min-h-11 flex-none cursor-pointer rounded-lg border-[1.5px] px-3.5 font-semibold ${fixed ? "border-ink bg-ink text-white" : "border-edge bg-white"}`}>
                  {fixed ? "✓ Fixed" : "Fixed?"}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {groups.map((g) => (
        <section key={g.name} className="flex flex-col gap-[7px]">
          <h2 className="!text-xl">{g.name}</h2>
          <div className="grid grid-cols-1 gap-1.5">{g.tags.map(tagChip)}</div>
          {g.tags.some((t) => t.key === "out_of_stock") && "out_of_stock" in mine && (
            <div className="flex flex-col gap-2 rounded-lg bg-ground p-3">
              <ScanRow onSku={(sku) => change({ skus: { ...walk.skus, [stop.id]: sku } })}>
                <label className="field">SKU that is out<input className="input" data-scan="sku" inputMode="numeric" autoComplete="off" defaultValue={walk.skus?.[stop.id] ?? ""}
                  onChange={(e) => change({ skus: { ...walk.skus, [stop.id]: e.target.value } })} /></label>
              </ScanRow>
            </div>
          )}
          {g.tags.filter((t) => t.issues && t.key in mine).map((t) => (
            <div key={t.key} className="flex flex-col gap-[7px] rounded-lg bg-ground p-3">
              <h3 className="font-display text-xl font-bold leading-tight">What is wrong with the {t.label.toLowerCase()}?</h3>
              <div className="grid grid-cols-1 gap-1.5">
                {t.issues!.map((i) => chip(i, mine[t.key].includes(i), !!alreadyOpen(open, walk, stop.id, t.key, i), false, () => flipIssue(t.key, i)))}
              </div>
            </div>
          ))}
        </section>
      ))}
      {older.length > 0 && (
        <section className="flex flex-col gap-[7px]">
          <h2 className="!text-xl">Also on this walk</h2>
          <div className="grid grid-cols-1 gap-1.5">
            {older.map((k) => chip(walkTag(k)?.label ?? CHECKS.find((c) => c.key === k)?.label ?? k, true, false, false, () => flip(k)))}
          </div>
        </section>
      )}
      <label className="field">Note for {code} only
        <textarea className="input py-2.5" rows={1} maxLength={1000} value={walk.notes[stop.id] ?? ""}
          onChange={(e) => change({ notes: { ...walk.notes, [stop.id]: e.target.value } })} />
      </label>
      {onBayView && (
        <Link href={`/bays/${stop.id}`} onClick={onBayView} className="flex min-h-11 items-center gap-1.5 self-start font-semibold text-brand">
          Mark exact spots in bay view<Icon name="right" size={18} />
        </Link>
      )}
    </div>
  );
}
