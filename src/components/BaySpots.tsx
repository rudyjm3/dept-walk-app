"use client";

import { useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { fixFlag, saveSpots } from "@/app/bays/actions";
import type { Flag, Stack, Strip, WingType } from "@/lib/fixtures";
import { useGone } from "@/lib/handled";
import { issuesFor, levelName, zoneName } from "@/lib/issues";
import { flagSkus, parseSku } from "@/lib/sku";
import { togglePick } from "@/lib/spot-pick";
import type { Spot } from "@/lib/spots";
import { issueName } from "@/lib/tags";
import { BayDiagram } from "./BayDiagram";
import { stockOf } from "@/lib/open-items";
import { FlagSkus } from "./FlagSkus";
import { StockFields } from "./StockFields";
import { SubmitButton } from "./SubmitButton";

type Props = {
  spot: Spot;
  strips: Strip[];
  stacks: Stack[];
  types: WingType[];
  flags: Flag[];
  /** When the server drew the page. */
  loaded: number;
  /** The place named in the address: a shelf spot to edit, or a clip strip or wing stack. */
  place: string;
  front: "left" | "right";
  /** The form for a clip strip or wing stack, shown while no shelf spot is picked. */
  children?: ReactNode;
};

const nameOf = (place: string) => {
  const [, level, zone] = place.split(":");
  return `${levelName(level)}, ${zoneName(level, zone)}`;
};

/** The bay drawing, where any number of shelf spots can be picked and tagged together. */
export function BaySpots({ spot, strips, stacks, types, flags: drawn, loaded, place, front, children }: Props) {
  // Deleting or finishing from the list below clears the drawing straight away, and Undo puts it back.
  const gone = useGone(loaded);
  const flags = drawn.filter((f) => !gone(f.id));
  const [picked, setPicked] = useState(() => {
    const [kind, level, zone] = place.split(":");
    return kind === "shelf" && zoneName(level, zone) ? [place] : [];
  });
  const [problem, setProblem] = useState("");
  const form = useRef<HTMLFormElement>(null);
  // A single flagged spot has its own form, filled in; everything else shares one.
  const formKey = (list: string[]) => (list.length === 1 && flags.find((f) => f.place === list[0])?.id) || "new";
  // Ticked, typed or scanned since the form opened.
  const unsaved = () => [...(form.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input:not([type=hidden]), textarea") ?? [])]
    .some((el) => (el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked !== el.defaultChecked : el.value !== el.defaultValue));
  const pick = (p: string) => {
    const next = togglePick(picked, p);
    if (next.length && formKey(next) !== formKey(picked) && unsaved() && !window.confirm("Drop what you haven't saved?")) return;
    setProblem("");
    setPicked(next);
  };
  // The fixture may already be the one in the address, so its link alone would leave the spots picked.
  const toFixture = (e: MouseEvent) => {
    if (unsaved() && !window.confirm("Drop what you haven't saved?")) return e.preventDefault();
    setProblem("");
    setPicked([]);
  };

  const one = picked.length === 1;
  const current = one ? flags.find((f) => f.place === picked[0]) : undefined;
  const had = current?.issues.map(issueName) ?? [];
  const groups = [
    { field: "issue_oh", title: "Overhead", places: picked.filter((p) => p.startsWith("shelf:oh")) },
    { field: "issue_s", title: "Shelves", places: picked.filter((p) => !p.startsWith("shelf:oh")) },
  ].filter((g) => g.places.length);
  const taken = picked.filter((p) => flags.some((f) => f.place === p)).length;

  // Checked here first, so a missing tag or SKU doesn't lose what was picked and typed.
  const check = (e: FormEvent<HTMLFormElement>) => {
    const form = new FormData(e.currentTarget);
    if ((e.nativeEvent as SubmitEvent).submitter?.dataset.fix) return;
    const skus = form.getAll("sku").map((v) => parseSku(String(v)));
    const missing = groups.find((g) => !form.getAll(g.field).length);
    const message = missing ? `Pick at least one problem${groups.length > 1 ? ` under ${missing.title}` : ""}.`
      : skus.includes(null) ? "A SKU is 6 or 10 digits."
      : groups.some((g) => form.getAll(g.field).includes("Out of stock")) && !skus.some(Boolean) ? "Add the SKU that is out of stock." : "";
    if (message) e.preventDefault();
    setProblem(message);
  };

  return (
    <>
      <BayDiagram spot={spot} strips={strips} stacks={stacks} types={types} flags={flags} front={front}
        selected={picked.length ? picked : place ? [place] : []} onPick={pick} onFixture={toFixture} />
      {!picked.length && children}
      {picked.length > 0 && (
        // Kept while spots are added, so tags already ticked stay ticked.
        <form id="edit" ref={form} key={formKey(picked)} action={saveSpots} onSubmit={check} className="card scroll-mt-2 !border-2 !border-ink">
          <div className="flex items-start justify-between gap-3">
            <h2>{one ? nameOf(picked[0]) : `${picked.length} spots picked`}</h2>
            <button type="button" className="min-h-11 flex-none cursor-pointer font-semibold text-brand" onClick={() => { setProblem(""); setPicked([]); }}>Clear</button>
          </div>
          {!one && <p className="muted">{picked.map(nameOf).join(" · ")}</p>}
          {!one && <p className="muted">The tags, SKU and note go on each one{taken ? ". Spots already flagged keep what they have" : ""}.</p>}
          <input type="hidden" name="spot" value={spot.id} />
          {picked.map((p) => <input key={p} type="hidden" name="place" value={p} />)}
          <input type="hidden" name="id" value={current?.id ?? ""} />
          {groups.map((g) => (
            <fieldset key={g.field} className="flex min-w-0 flex-col gap-1">
              <legend className={groups.length > 1 ? "mb-1 font-display text-xl font-bold" : "sr-only"}>{g.title}</legend>
              <div className="grid grid-cols-2 gap-1">
                {[...new Set([...issuesFor(g.places[0]), ...had])].map((issue) => (
                  <label key={issue} className="chip pick text-center">
                    <input type="checkbox" name={g.field} value={issue} defaultChecked={had.includes(issue)} />{issue}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <FlagSkus initial={flagSkus(current ?? {})} />
          <label className="field">Note<textarea className="input py-2" name="note" rows={2} maxLength={1000} defaultValue={current?.note} /></label>
          <StockFields whenTicked stock={current && stockOf(current)} />
          {problem && <p role="alert" className="error">{problem}</p>}
          <SubmitButton className="btn">{one ? "Save flag" : `Save ${picked.length} spots`}</SubmitButton>
          {current && <SubmitButton className="btn-light" data-fix="1" formAction={fixFlag}>Fixed</SubmitButton>}
        </form>
      )}
    </>
  );
}
