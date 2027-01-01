import type { SupabaseClient } from "@supabase/supabase-js";
import { finishItem, moveMarks, openMarks, type ItemResult } from "./item-work";
import { allCorrected, approved, ONHANDS_COLUMNS, waiting, withWaiting, type OnHandsChange } from "./onhands";
import { hasOwnStock, readStock, skuStock, stockRow, stockSkus, withOwnStock } from "./stock-info";
import { issueName } from "./tags";
import type { FlagSku } from "./sku";

/** The supervisor's side of on-hands changes. Each returns what went wrong, if anything. */

const FAILED = "Could not save it. Try again.";
const CHANGED = "That item changed. It is up to date now.";
const NOTHING = readStock("", false, "");

type Flag = {
  id: string; spot_id: string; place: string; issues: string[]; sku: string; skus: FlagSku[];
  stock_due: string | null; stock_no_due: boolean; stock_comment: string; onhands_changes: OnHandsChange[];
};

async function openFlag(supabase: SupabaseClient, id: string): Promise<Flag | null> {
  const { data } = await supabase.from("flags")
    .select(`id, spot_id, place, issues, sku, skus, stock_due, stock_no_due, stock_comment, ${ONHANDS_COLUMNS}`)
    .eq("id", id).is("fixed_at", null).contains("issues", ["Out of stock"]).maybeSingle();
  return data as unknown as Flag | null;
}

/**
 * Once nothing on an item waits for a correction it is closed, or, where something found again still needs
 * packing down, goes back to being that.
 */
async function settle(supabase: SupabaseClient, id: string): Promise<string | null> {
  const f = await openFlag(supabase, id);
  // Never closed over a change nobody has checked.
  if (!f || waiting(f.onhands_changes).length) return null;
  const skus = stockSkus(f).filter((k) => k.sku);
  // Each write applies only to the SKU list just checked, so one added meanwhile is not closed over.
  const checked = JSON.stringify(f.skus);
  const packDown = f.issues.map(issueName).includes("Needs pack down");
  // Every SKU changed back leaves none listed, which is nothing left to correct.
  const nothingLeft = !skus.length && f.onhands_changes.some((c) => c.status === "changed_back");
  if (!nothingLeft && !allCorrected(skus, f.onhands_changes)) return null;
  if (!packDown) {
    // Approving is not doing: the item stays the work of whoever sent the count.
    const sender = approved(f.onhands_changes).find((c) => c.by_associate)?.by_associate;
    const { error } = await supabase.from("flags")
      .update({ fixed_at: new Date().toISOString(), ...(sender ? { fixed_by: "associate", fixed_by_associate: sender } : { fixed_by: "me" }) }).eq("id", id).eq("skus", checked);
    return error ? FAILED : null;
  }
  // Out of stock again later, each SKU needs correcting afresh. Only once the item has stopped being so.
  const past = async () => (await supabase.from("onhands_changes").update({ status: "past" }).eq("flag_id", id).eq("status", "ok")).error ? FAILED : null;
  const issues = f.issues.filter((i) => issueName(i) !== "Out of stock");
  // The SKUs corrected are finished with. A product known only by its description stays.
  const row = { issues, ...stockRow(NOTHING), sku: "", skus: (f.skus ?? []).filter((k) => !k.sku) };
  if (f.place === "walk:out_of_stock") {
    if (!(await moveMarks(supabase, f.spot_id, "out_of_stock", "needs_filling"))) return FAILED;
    const other = await supabase.from("flags").select("id").eq("spot_id", f.spot_id).eq("place", "walk:needs_filling").is("fixed_at", null).maybeSingle();
    if (other.data) {
      if (await past()) return FAILED;
      // The history goes with it.
      if ((await supabase.from("onhands_changes").update({ flag_id: other.data.id }).eq("flag_id", id)).error) return FAILED;
      return (await supabase.from("flags").delete().eq("id", id).eq("skus", checked)).error ? FAILED : null;
    }
    const moved = await supabase.from("flags").update({ ...row, place: "walk:needs_filling" }).eq("id", id).eq("skus", checked).select("id");
    if (moved.error) return FAILED;
    return moved.data?.length ? past() : null;
  }
  const updated = await supabase.from("flags").update(row).eq("id", id).eq("skus", checked).select("id");
  if (updated.error) return FAILED;
  if (!updated.data?.length) return null;
  if (await past()) return FAILED;
  if (f.place === "walk:clip_strips" || f.place === "walk:wing_stacks") {
    for (const m of (await openMarks(supabase, f.spot_id, f.place.slice(5))) ?? []) {
      const next = [...new Set(m.issues.map((i) => (issueName(i) === "Out of stock" ? "Needs pack down" : i)))];
      await supabase.from("walk_check_spots").update({ issues: next }).eq("walk_check_id", m.walk_check_id).eq("spot_id", f.spot_id);
    }
  }
  return null;
}

/** The supervisor corrected a SKU's on-hands themselves. A change still waiting is taken as right. */
export async function corrected(supabase: SupabaseClient, id: string, sku: string) {
  const f = await openFlag(supabase, id);
  if (!f || !withWaiting(stockSkus(f), f.onhands_changes).some((k) => k.sku === sku)) return CHANGED;
  const waitingNow = f.onhands_changes.find((c) => c.sku === sku && c.status === "pending");
  if (waitingNow) return approve(supabase, id, waitingNow.id, waitingNow.created_at);
  const { error } = await supabase.from("onhands_changes")
    .insert({ flag_id: id, sku, status: "ok", reviewed_at: new Date().toISOString() });
  return error ? FAILED : settle(supabase, id);
}

/** `seen` is when the counts on screen were sent. An associate sending new ones needs looking at again. */
export async function approve(supabase: SupabaseClient, id: string, change: string, seen: string) {
  const { data, error } = await supabase.from("onhands_changes")
    .update({ status: "ok", reviewed_at: new Date().toISOString() })
    .eq("id", change).eq("flag_id", id).eq("status", "pending").eq("created_at", seen).select("id");
  if (error) return FAILED;
  return data?.length ? settle(supabase, id) : CHANGED;
}

/** The product turned up: the count went back, so the SKU is not out after all. */
export async function changeBack(supabase: SupabaseClient, id: string, change: string, seen: string, to: number, note: string, packDown: boolean) {
  const f = await openFlag(supabase, id);
  const was = f?.onhands_changes.find((c) => c.id === change && c.status === "pending" && c.created_at === seen);
  if (!f || !was) return CHANGED;
  // Each one left keeps what it showed, which may have come from the one going.
  // One with its own stock information already, numbered or not, is left exactly as it is.
  const skus = stockSkus(f).filter((k) => k.sku !== was.sku).map((k) => (hasOwnStock(k) ? k : withOwnStock(k, skuStock(f, k.sku))));
  const issues = packDown ? [...new Set([...f.issues, "Needs pack down"])] : f.issues;
  const { data, error } = await supabase.rpc("onhands_change_back", {
    p_flag: id, p_change: change, p_seen: seen, p_to: to, p_note: note, p_was_skus: f.skus, p_skus: skus, p_issues: issues,
  });
  if (error) return FAILED;
  if (!data) return CHANGED;
  if (packDown && (await supabase.from("onhands_changes").update({ pack_down: true }).eq("id", change)).error) return FAILED;
  return settle(supabase, id);
}

/** The supervisor packed down a found SKU. The last one finishes the pack down, and the item with nothing else out. */
export async function packed(supabase: SupabaseClient, id: string, change: string): Promise<ItemResult> {
  const failed = { error: FAILED };
  const { data: f, error } = await supabase.from("flags").select(`issues, ${ONHANDS_COLUMNS}`).eq("id", id).is("fixed_at", null).maybeSingle();
  if (error) return failed;
  const { issues, onhands_changes: changes } = (f ?? { issues: [], onhands_changes: [] }) as unknown as Pick<Flag, "issues" | "onhands_changes">;
  if (!changes.some((c) => c.id === change && c.pack_down)) return { error: CHANGED };
  const more = changes.some((c) => c.id !== change && c.pack_down);
  const out = issues.map(issueName).includes("Out of stock");
  // Left marked, so Undo brings the pack down back.
  if (!more && !out) return finishItem(supabase, id, "me");
  if ((await supabase.from("onhands_changes").update({ pack_down: false }).eq("id", change)).error) return failed;
  if (!more && (await supabase.from("flags").update({ issues: issues.filter((i) => issueName(i) !== "Needs pack down") }).eq("id", id)).error) return failed;
  return { at: Date.now() };
}
