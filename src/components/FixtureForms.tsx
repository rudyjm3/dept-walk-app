import { StackMark } from "@/components/Marks";
import { ScanRow } from "@/components/ScanRow";
import { SubmitButton } from "@/components/SubmitButton";
import { saveStack, updateStrip } from "@/app/bays/actions";
import type { Stack, Strip, WingType } from "@/lib/fixtures";
import { formatSku } from "@/lib/sku";

/** Details of a clip strip. `back` is the page to return to after saving; blank means the bay's setup page. */
export function StripForm({ strip, spot, back = "" }: { strip: Strip; spot: string; back?: string }) {
  return (
    <form key={JSON.stringify(strip)} action={updateStrip} className="flex flex-col gap-2">
      <input type="hidden" name="spot" value={spot} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="id" value={strip.id} />
      <div className="grid grid-cols-2 gap-2">
        <label className="field">Type<select className="input" name="kind" defaultValue={strip.mapped ? "mapped" : "own"}><option value="own">Our choice</option><option value="mapped">CMAP (quarterly)</option></select></label>
        <label className="field">CS number (mapped)<input className="input" type="number" name="cs_number" min={1} max={999} defaultValue={strip.cs_number ?? ""} /></label>
      </div>
      <ScanRow>
        <div className="grid grid-cols-2 gap-2">
          <label className="field">SKU<input className="input" name="sku" data-scan="sku" inputMode="numeric" defaultValue={formatSku(strip.sku)} /></label>
          <label className="field">Other department<input className="input" name="department" inputMode="numeric" maxLength={6} defaultValue={strip.other_department} /></label>
        </div>
        <label className="field">Item<input className="input" name="item" data-scan="description" maxLength={120} defaultValue={strip.item} /></label>
      </ScanRow>
      <SubmitButton className="btn-light">Save clip strip</SubmitButton>
    </form>
  );
}

/** Details of a bay's wing stack, or a new one when there is none. */
export function StackForm({ stack, types, spot, back = "" }: { stack?: Stack; types: WingType[]; spot: string; back?: string }) {
  // One blank row is always offered, so SKUs are added one save at a time.
  const rows = [...(stack?.wing_stack_skus ?? []), { sku: "", description: "", other_department: "" }];
  if (!stack) rows.push({ sku: "", description: "", other_department: "" });
  return (
    <form key={JSON.stringify(stack ?? null)} action={saveStack} className="flex flex-col gap-2">
      <input type="hidden" name="spot" value={spot} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="id" value={stack?.id ?? ""} />
      <div className="flex items-end gap-2">
        {stack && <StackMark type={types.find((t) => t.id === stack.type_id)} code={stack.map_code} department="" size={44} />}
        <label className="field flex-1">Type
          <select className="input" name="type" defaultValue={stack ? (stack.type_id ?? "") : types[0]?.id}>
            {stack && !stack.type_id && <option value="">Not set yet</option>}
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="field w-24">Map WS-<input className="input" type="number" name="code" min={1} max={999} defaultValue={stack?.map_code ?? ""} /></label>
      </div>
      <label className="field">Post
        <select className="input" name="side" defaultValue={stack?.side ?? "left"}>
          <option value="left">Left (standard)</option><option value="right">Right</option>
        </select>
      </label>
      <label className="field">Location in system
        <select className="input" name="location" defaultValue={stack?.location ?? "none"}>
          <option value="home">Home location</option><option value="secondary">Secondary location</option><option value="none">None yet</option>
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="field">Start<input className="input" type="date" name="start" defaultValue={stack?.start_date ?? ""} /></label>
        <label className="field">End<input className="input" type="date" name="end" defaultValue={stack?.end_date ?? ""} /></label>
      </div>
      {rows.map((k, i) => (
        <ScanRow key={i} buttonBelow>
          <div className="grid grid-cols-[1fr_1fr_4rem] gap-1">
            <input className="input" name="sku" data-scan="sku" inputMode="numeric" placeholder="SKU" aria-label={`SKU ${i + 1}`} defaultValue={formatSku(k.sku)} />
            <input className="input" name="description" data-scan="description" placeholder="Description" aria-label={`Description ${i + 1}`} defaultValue={k.description} />
            <input className="input !px-1" name="department" placeholder="Dept" aria-label={`Other department ${i + 1}`} defaultValue={k.other_department} />
          </div>
        </ScanRow>
      ))}
      <p className="muted">Save to get another blank SKU row. Clear a SKU to remove it.</p>
      <SubmitButton className="btn">Save wing stack</SubmitButton>
    </form>
  );
}
