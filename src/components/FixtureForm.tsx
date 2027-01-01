"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { removeFixture, saveFixture } from "@/app/bays/actions";
import { Link } from "@/components/Link";
import { Icon } from "@/components/Icon";
import { StackMark, StripMark } from "@/components/Marks";
import { ScanRow } from "@/components/ScanRow";
import { SubmitButton } from "@/components/SubmitButton";
import { aisleName, DESK_SIDES } from "@/lib/desk";
import type { Places } from "@/lib/bay-data";
import { today } from "@/lib/dates";
import { fiscalMonth } from "@/lib/fiscal";
import { choiceType, stripSkus, stripType, type Stack, type StackSku, type Strip, type WingType } from "@/lib/fixtures";
import { reviewQuarter } from "@/lib/quarter";
import { formatSku } from "@/lib/sku";

export type Side = "left" | "right";
export type Fixture = { kind: "strip"; it?: Strip } | { kind: "stack"; it?: Stack };

const NAME = { strip: "Clip strip", stack: "Wing stack" };
const MOST = 20;
const BLANK: StackSku = { sku: "", description: "", other_department: "" };

/** One row of joined choices, of which one is picked. */
function Choices({ label, name, options, picked, onPick }: { label: string; name: string; options: [string, string][]; picked: string; onPick?: (value: string) => void }) {
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend className="mb-1.5 text-[15px] font-semibold">{label}</legend>
      <div className="flex overflow-hidden rounded-lg border-[1.5px] border-edge">
        {options.map(([value, text]) => (
          <label key={value} className="relative flex min-h-[46px] flex-auto cursor-pointer items-center justify-center border-l border-edge bg-white px-2 font-semibold first:border-l-0 has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-amber">
            <input type="radio" name={name} value={value} defaultChecked={picked === value} onChange={() => onPick?.(value)} className="absolute size-px opacity-0" />{text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-3 border-t border-line py-4">
    <h3 className="font-display text-xl font-bold leading-tight">{title}</h3>
    {children}
  </div>
);

/**
 * The one form for a clip strip or a wing stack, new or saved: what is on it, where it goes, and its type
 * and dates. Naming another place moves it. A post should hold one of each, so a second asks first.
 */
export function FixtureForm({ kind, it, types, places, spot, side, line, back, onSaved, children, quarter, after }: Fixture & {
  types: WingType[]; places: Places;
  /** The bay or end cap it is on, or that is being filled in. */
  spot: string;
  /** The post a new one starts on. */
  side: Side;
  /** On the paint desk, the next place in line for a new one. */
  line?: number;
  /** Where removing it returns to. */
  back: string;
  onSaved?: (id: string, moved: boolean) => void;
  children?: React.ReactNode;
  /** Saving marks it reviewed for the fiscal quarter starting then. */
  quarter?: string;
  /** The map or list to go back to once it is saved. */
  after?: string;
}) {
  const strip = kind === "strip";
  const wasOut = !strip && (it as Stack | undefined)?.stand === "stack_out";
  const name = wasOut ? "Stack-out" : NAME[kind];
  // Map numbers are given out by fiscal quarter, so the field says which quarter's map to read.
  const mapQuarter = fiscalMonth(quarter ?? reviewQuarter(today()).start).quarter;
  const here = places.aisles.find((a) => a.spots.some((s) => s.id === spot));
  const saved = strip ? (it ? stripSkus(it as Strip) : []) : (it as Stack | undefined)?.wing_stack_skus ?? [];
  const wasSide = (strip ? (it as Strip | undefined)?.post : (it as Stack | undefined)?.side) ?? side;
  const code = strip ? (it as Strip | undefined)?.cs_number : (it as Stack | undefined)?.map_code;
  const type = strip && it ? stripType(it as Strip, types)?.id : (it as Stack | undefined)?.type_id;

  const [rows, setRows] = useState(() => (saved.length ? saved : [BLANK]).map((k, id) => ({ ...k, id })));
  const [nextId, setNextId] = useState(rows.length);
  const [aisle, setAisle] = useState(here?.id ?? "");
  const [to, setTo] = useState(spot);
  const [post, setPost] = useState<string>(wasSide);
  const [error, setError] = useState("");
  /** Counts saves, so a scanned barcode is let go of only once it is saved. */
  const [saves, setSaves] = useState(0);
  const [asking, setAsking] = useState<FormData | null>(null);
  const [confirming, startConfirm] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);

  const on = places.aisles.find((a) => a.id === aisle);
  const spots = on?.spots ?? [];
  // Along the paint desk there are no posts, only its front and right side.
  const desk = !strip && !!on?.desk;
  const place = (side: string, there: boolean) => (there ? DESK_SIDES[side === "right" ? "right" : "left"].toLowerCase() : `${side} post`);
  const codeOf = (id: string) => places.aisles.flatMap((a) => a.spots).find((s) => s.id === id)?.code ?? "";

  async function save(form: FormData) {
    setError("");
    try {
      const result = await saveFixture(form);
      if (result.taken) {
        setAsking(form);
        dialog.current?.showModal();
        return;
      }
      dialog.current?.close();
      if (result.error) setError(result.error);
      else if (result.id) {
        setSaves((n) => n + 1);
        onSaved?.(result.id, !!result.moved);
      }
    } catch (e) {
      unstable_rethrow(e);
      dialog.current?.close();
      setError("It did not save. Check your signal and try again. What you typed is still here.");
    }
  }

  return (
    <section id={kind} aria-label={`${name} form`} className="card !gap-0 scroll-mt-3">
      <div className="flex items-center gap-3 pb-4">
        {strip ? <StripMark strip={(it as Strip | undefined) ?? NEW_STRIP} types={types} size={52} />
          : <StackMark type={types.find((t) => t.id === type)} code={code ?? null} department="" size={52} />}
        <div className="min-w-0">
          <h2>{name}, {place(wasSide, !strip && !!here?.desk)}</h2>
          <p className="muted">{it ? `On ${codeOf(spot)} now${saved.length ? "" : ", details needed"}` : "New"}</p>
        </div>
      </div>

      {/* React clears a form after its action. Everything typed has to stay if it did not save. */}
      <form action={save} onReset={(e) => e.preventDefault()} className="flex flex-col">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={it?.id ?? ""} />
        <input type="hidden" name="from" value={spot} />
        {quarter && <input type="hidden" name="quarter" value={quarter} />}
        {after && <input type="hidden" name="after" value={after} />}

        <Group title="Products">
          {rows.map((k, i) => (
            <fieldset key={k.id} className="flex min-w-0 flex-col gap-2 rounded-lg bg-ground p-3">
              <legend className="sr-only">SKU {i + 1}</legend>
              <div className="flex min-h-11 items-center justify-between">
                <span aria-hidden className="font-bold">SKU {i + 1}</span>
                {i > 0 && (
                  <button type="button" aria-label={`Delete SKU ${i + 1}`} onClick={() => setRows(rows.filter((r) => r.id !== k.id))}
                    className="-mr-2 flex min-h-11 cursor-pointer items-center gap-2 px-2 font-semibold text-danger">
                    <Icon name="trash" size={22} />Delete
                  </button>
                )}
              </div>
              <ScanRow key={saves} keep>
                <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2.5">
                  <label className="field">SKU<input className="input" name="sku" data-scan="sku" inputMode="numeric" autoComplete="off" defaultValue={formatSku(k.sku)} /></label>
                  <label className="field"><span>From dept{places.department && <span className="font-medium text-muted"> if not {places.department}</span>}</span>
                    <input className="input" name="department" inputMode="numeric" maxLength={6} autoComplete="off" defaultValue={k.other_department} /></label>
                </div>
                <label className="field">Description<input className="input" name="description" data-scan="description" maxLength={120} defaultValue={k.description} /></label>
              </ScanRow>
            </fieldset>
          ))}
          {rows.length < MOST && (
            <button type="button" onClick={() => { setRows([...rows, { ...BLANK, id: nextId }]); setNextId(nextId + 1); }}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 self-center px-2 font-semibold">
              <span className="flex size-9 flex-none items-center justify-center rounded-full bg-brand text-white">
                <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
              </span>
              Add another SKU
            </button>
          )}
        </Group>

        <Group title="Location">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="field">Aisle
              <select className="input" value={aisle} onChange={(e) => {
                const next = places.aisles.find((a) => a.id === e.target.value);
                setAisle(e.target.value);
                // The desk has one place to stand things, so it needs no choosing.
                setTo(e.target.value === here?.id ? spot : next?.desk ? next.spots[0]?.id ?? "" : "");
              }}>
                {/* Clip strips hang on posts, and the desk has none. */}
                {places.aisles.filter((a) => !strip || !a.desk).map((a) => <option key={a.id} value={a.id}>{a.desk ? aisleName(a.label) : a.label}</option>)}
              </select>
            </label>
            <label className="field">{desk ? "Location" : "Bay or end cap"}
              <select className="input" name="to" required value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="" disabled>Choose</option>
                {spots.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
              </select>
            </label>
          </div>
          {desk && <Choices label="What is it?" name="stand" options={[["wing", "Wing stack"], ["stack_out", "Stack-out"]]} picked={(it as Stack | undefined)?.stand ?? "wing"} />}
          <Choices label={desk ? "Side of the desk" : "Post"} name="side" options={desk ? [["left", DESK_SIDES.left], ["right", DESK_SIDES.right]] : [["left", "Left"], ["right", "Right"]]} picked={wasSide} onPick={setPost} />
          {desk && (
            <label className="field"><span>Place in line<span className="font-medium text-muted"> {post === "left" ? "1 is the far left of the front" : "1 is nearest the front"}</span></span>
              <input className="input" type="number" name="line_no" min={1} max={99} defaultValue={(it as Stack | undefined)?.line_no ?? line ?? ""} /></label>
          )}
          <Choices label="Location in system" name="location" options={[["home", "Home"], ["secondary", "Secondary"], ["none", "None yet"]]} picked={it?.location ?? "none"} />
          {to && (to !== spot || post !== wasSide) && (
            <p role="status" className="rounded-lg bg-amber-soft px-3 py-2.5 text-[15px]">
              {to !== spot ? (it ? `Saving moves it from ${codeOf(spot)} to ${codeOf(to)}.` : `Saving adds it to ${codeOf(to)}.`) : `Saving puts it on the ${place(post, desk)}.`}
            </p>
          )}
        </Group>

        <Group title="Type and dates">
          {types.length ? (
            <fieldset className="grid min-w-0 grid-cols-2 gap-2">
              <legend className="sr-only">Type</legend>
              {types.map((t) => (
                <label key={t.id} className="relative flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-lg border-[1.5px] border-edge bg-white px-2.5 text-[15px] font-semibold leading-tight has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-amber">
                  <input type="radio" name="type" value={t.id} defaultChecked={(it ? type : choiceType(types)?.id ?? types[0].id) === t.id} className="absolute size-px opacity-0" />
                  <span aria-hidden className="size-[18px] flex-none rounded-sm border-[1.5px]" style={{ background: t.color, borderColor: t.color.toLowerCase() === "#ffffff" ? "#48607a" : "#ffffff" }} />
                  <span className="min-w-0 break-words">{t.name}</span>
                </label>
              ))}
            </fieldset>
          ) : <Link href="/setup/wing-types" className="btn-light">Add types first</Link>}
          <label className="field"><span>{strip ? "CS" : wasOut ? "Stack-out" : "WS"} number<span className="font-medium text-muted"> from the Q{mapQuarter} map, if it has one</span></span>
            <input className="input" type="number" name="code" min={1} max={999} defaultValue={code ?? ""} /></label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="field min-w-0">Start<input className="input" type="date" name="start" defaultValue={it?.start_date ?? ""} /></label>
            <label className="field min-w-0">End<input className="input" type="date" name="end" defaultValue={it?.end_date ?? ""} /></label>
          </div>
        </Group>

        <div className="flex flex-col gap-2 border-t border-line pt-4">
          {error && <p role="alert" className="error">{error}</p>}
          <SubmitButton className="btn">{it ? "Save" : "Add"} {name.toLowerCase()}</SubmitButton>
        </div>
      </form>

      {it && (
        <form action={removeFixture} className="flex flex-col pt-1">
          <input type="hidden" name="spot" value={spot} />
          <input type="hidden" name="id" value={it.id} />
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="back" value={back} />
          <SubmitButton busy="Removing…" confirm={`Remove this ${name.toLowerCase()} from ${codeOf(spot)}?`}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 font-semibold text-danger">
            <Icon name="trash" size={22} />Remove {name.toLowerCase()}
          </SubmitButton>
        </form>
      )}
      {children}

      <dialog ref={dialog} aria-labelledby={`${kind}-ask`} onClose={() => setAsking(null)} onCancel={(e) => { if (confirming) e.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg bg-white p-5 text-ink backdrop:bg-ink/60">
        <h2 id={`${kind}-ask`}>There is already a {name.toLowerCase()} there</h2>
        <p className="mt-2 leading-snug">
          The {String(asking?.get("side") ?? "")} post of {codeOf(String(asking?.get("to") ?? ""))} should only have one {name.toLowerCase()}. If you confirm, both stay there, with a warning on the map and in bay view.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" className="btn-light !min-h-[52px]" disabled={confirming} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className="btn" disabled={confirming} onClick={() => {
            if (!asking) return;
            asking.set("confirm", "yes");
            startConfirm(() => save(asking));
          }}>{confirming ? "Saving…" : "Confirm"}</button>
        </div>
      </dialog>
    </section>
  );
}

const NEW_STRIP: Strip = {
  id: "", spot_id: "", post: "left", type_id: null, mapped: false, cs_number: null, location: "none", start_date: null, end_date: null,
  sku: "", item: "", other_department: "", more_skus: [],
};
