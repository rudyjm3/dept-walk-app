"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { parseBays } from "@/lib/bay-pick";
import { applyShelves, setOtherDepartment, tagBays } from "@/app/setup/actions";

export type PickBay = { id: string; num: number; overhead: number; selling: number; strip: boolean; stripDone: boolean; stack: boolean; stackDone: boolean; other: string };
export type PickCap = { id: string; code: string; other: string };

/** Pick bays by tapping or typing, then set their shelves or tag their clip strips and wing stacks together. */
export function BulkSetup({ aisle, bays, clipStrips, caps = [] }: { aisle: string; bays: PickBay[]; clipStrips: boolean; caps?: PickCap[] }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const byNum = new Map(bays.map((b) => [b.num, b.id]));
  const choose = (ids: string[]) => { setPicked(new Set(ids)); setBad(false); };
  const type = (value: string) => {
    setTyped(value);
    const nums = parseBays(value, Math.max(...bays.map((b) => b.num)));
    setBad(nums === null);
    // Nothing stays picked while the typing is not valid, so Apply never acts on an older pick.
    setPicked(new Set(nums ? nums.flatMap((n) => byNum.get(n) ?? []) : []));
  };
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
    setTyped("");
  };
  const hidden = [...picked].map((id) => <input key={id} type="hidden" name="spot" value={id} />);
  const none = picked.size === 0 || bad;

  return (
    <section className="card">
      <h2>Several bays at once</h2>
      <p className="muted">Pick the bays that share the same shelves, or that have a clip strip or wing stack. Then apply. Do it again for the next group.</p>
      <label className="field">Type bay numbers, like 1, 3-6, 9
        <input className="input" value={typed} onChange={(e) => type(e.target.value)} inputMode="text" aria-invalid={bad} placeholder="1, 3-6, 9" />
      </label>
      {bad && <p className="text-sm font-semibold text-[#b91c1c]">Use bay numbers of this aisle, like 1, 3-6, 9.</p>}
      <div className="grid grid-cols-4 gap-1">
        <button type="button" className="btn-light !min-h-9 text-sm" onClick={() => choose(bays.map((b) => b.id))}>All</button>
        <button type="button" className="btn-light !min-h-9 text-sm" onClick={() => choose(bays.filter((b) => b.num % 2).map((b) => b.id))}>Odd</button>
        <button type="button" className="btn-light !min-h-9 text-sm" onClick={() => choose(bays.filter((b) => !(b.num % 2)).map((b) => b.id))}>Even</button>
        <button type="button" className="btn-light !min-h-9 text-sm" onClick={() => { choose([]); setTyped(""); }}>Clear</button>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {bays.map((b) => (
          <button key={b.id} type="button" onClick={() => toggle(b.id)} aria-pressed={picked.has(b.id)}
            className={`flex min-h-16 flex-col items-center justify-center rounded-lg border text-sm font-bold ${picked.has(b.id) ? "border-[#0f5f52] bg-[#0f5f52] text-white" : "border-[#d9ddd6] bg-white"}`}>
            {String(b.num).padStart(3, "0")}
            {b.other ? <span className="text-[10px] font-bold">{b.other}</span> : <span className="text-xs font-semibold">{b.overhead}/{b.selling}</span>}
            <span className="text-[10px] font-bold">
              {b.strip && `CS${b.stripDone ? "" : "?"} `}{b.stack && `WS${b.stackDone ? "" : "?"}`}
            </span>
          </button>
        ))}
      </div>
      <p className="muted">{picked.size} picked. Each bay shows overhead/selling shelves. CS and WS mean a clip strip or wing stack, with ? while its details are missing.</p>

      <form action={applyShelves} className="flex flex-col gap-2 border-t border-[#d9ddd6] pt-2">
        <h3 className="font-bold">Shelves for the picked bays</h3>
        <input type="hidden" name="aisle" value={aisle} />
        {hidden}
        <div className="grid grid-cols-2 gap-2">
          <label className="field">Overhead<input className="input" type="number" name="overhead" min={0} max={6} placeholder="Leave as is" /></label>
          <label className="field">Selling<input className="input" type="number" name="selling" min={0} max={12} placeholder="Leave as is" /></label>
        </div>
        <SubmitButton className="btn" disabled={none}>Apply shelves</SubmitButton>
      </form>

      <form action={tagBays} className="flex flex-col gap-2 border-t border-[#d9ddd6] pt-2">
        <h3 className="font-bold">Clip strips and wing stacks</h3>
        <input type="hidden" name="aisle" value={aisle} />
        {hidden}
        <label className="field">For the picked bays
          <select className="input" name="what" defaultValue="stack_left">
            {clipStrips && <option value="strip_left">Add a clip strip, left post</option>}
            {clipStrips && <option value="strip_right">Add a clip strip, right post</option>}
            <option value="stack_left">Add a wing stack, left</option>
            <option value="stack_right">Add a wing stack, right</option>
            {clipStrips && <option value="remove_strips">Remove their clip strips</option>}
            <option value="remove_stacks">Remove their wing stacks</option>
          </select>
        </label>
        <p className="muted">Bays that already have one there are skipped. Fill in the SKU and type later, from each bay.</p>
        <SubmitButton className="btn-light" disabled={none}>Apply</SubmitButton>
      </form>

      <form action={setOtherDepartment} className="flex flex-col gap-2 border-t border-[#d9ddd6] pt-2">
        <h3 className="font-bold">Another department&apos;s bays</h3>
        <input type="hidden" name="aisle" value={aisle} />
        {hidden}
        <p className="muted">For bays that are not yours to walk. They stay on the maps, grayed out with the department name, and are left out of walks and the bear tag audit.</p>
        {caps.length > 0 && (
          <fieldset>
            <legend className="muted mb-1">Caps too</legend>
            <div className="grid grid-cols-3 gap-1">
              {caps.map((c) => (
                <label key={c.id} className="chip pick text-xs"><input type="checkbox" name="spot" value={c.id} />{c.code}{c.other && ` · ${c.other}`}</label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="field">Department name or number
          <input className="input" name="department_name" maxLength={24} placeholder="Millwork 30" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <SubmitButton className="btn-light" name="what" value="other" disabled={none && caps.length === 0}>Mark as theirs</SubmitButton>
          <SubmitButton className="btn-light" name="what" value="ours" disabled={none && caps.length === 0}>Mark as ours again</SubmitButton>
        </div>
      </form>
    </section>
  );
}
