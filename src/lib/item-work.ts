import type { SupabaseClient } from "@supabase/supabase-js";
import { coverWalkItems, giveBack, type Absorbed } from "./absorb";
import { today } from "./dates";
import { parseSku } from "./sku";
import { hasOwnStock, readStock, stockRow, stockSaid, stockSkus, withOwnStock, type StockInfo } from "./stock-info";
import { issueName } from "./tags";
import { dropEmptyWalk } from "./day-walk";
import { AUDIT_PLACE } from "./open-items";
import { AUDIT_FIELDS, FLAG_FIELDS, ONHANDS_FIELDS, restorable, type Removed } from "./removed";

/** What a button on an open item gets back: when it was done, by the server's clock, or what went wrong. */
export type ItemResult = { error: string } | { at: number; removed?: Removed };
const done = (removed?: Removed): ItemResult => ({ at: Date.now(), ...(removed && { removed }) });

export async function finishItem(supabase: SupabaseClient, id: string, by: unknown): Promise<ItemResult> {
  const { error } = await supabase.from("flags")
    .update({ fixed_at: new Date().toISOString(), fixed_by: by === "associate" ? "associate" : "me" }).eq("id", id).is("fixed_at", null);
  return error ? { error: "Could not mark it done. Try again." } : done();
}

export async function undoItem(supabase: SupabaseClient, id: string): Promise<ItemResult> {
  const problem = await reopen(supabase, id);
  return problem ? { error: problem } : done();
}

/** For an item entered by mistake: erased, so it never counts as done. What was erased goes back to the screen for Undo. */
export async function deleteItem(supabase: SupabaseClient, id: string): Promise<ItemResult> {
  const failed = { error: "Could not delete it. Try again." };
  const { data, error: missing } = await supabase.from("flags").select(FLAG_FIELDS).eq("id", id).maybeSingle();
  if (missing) return failed;
  // Already gone: nothing to bring back.
  if (!data) return done();
  const flag = data as unknown as { spot_id: string; place: string; created_at: string; absorbed?: Absorbed[] };
  let audit: Record<string, unknown> | undefined;
  // A tag problem also leaves a red mark on the audit, which goes first: the item is what offers another try.
  // Only the latest mark goes, so earlier weeks' audit history stays.
  if (flag.place === AUDIT_PLACE) {
    const { data: latest, error } = await supabase.from("tag_audits").select(AUDIT_FIELDS).eq("spot_id", flag.spot_id)
      .neq("issues", "{}").order("week_start", { ascending: false }).limit(1).maybeSingle();
    if (error) return failed;
    if (latest) {
      audit = latest as unknown as Record<string, unknown>;
      if ((await supabase.from("tag_audits").delete().eq("spot_id", flag.spot_id).eq("week_start", audit.week_start as string)).error) return failed;
    }
  }
  // Its on-hands history goes with the item, so Undo needs it back.
  const changes = await supabase.from("onhands_changes").select(ONHANDS_FIELDS).eq("flag_id", id);
  if ((changes.error) || (await supabase.from("flags").delete().eq("id", id)).error) {
    if (audit) await supabase.from("tag_audits").insert(audit);
    return failed;
  }
  if (/^(shelf|strip|stack):/.test(flag.place)) await dropEmptyWalk(supabase, flag.spot_id, flag.created_at);
  // What the mark had taken over from a walk was no mistake: it goes back to being that walk's item.
  if (flag.absorbed?.length) await giveBack(supabase, flag.spot_id, flag.absorbed);
  const onhands = changes.data as unknown as Record<string, unknown>[];
  return done({ flag: data as unknown as Record<string, unknown>, ...(audit && { audit }), ...(onhands.length && { onhands }) });
}

export async function restoreItem(supabase: SupabaseClient, removed: Removed): Promise<ItemResult> {
  const { flag, audit, onhands } = restorable(removed);
  const spot = await spotNow(supabase, String(flag.place), String(flag.spot_id));
  if (!spot) return { error: REMOVED };
  flag.spot_id = spot;
  // Every step can be run again, so if one fails Undo stays on the screen to finish the rest.
  const again = { error: "It is not all back yet. Tap Undo again." };
  const { error } = await supabase.from("flags").upsert(flag, { onConflict: "id", ignoreDuplicates: true });
  if (error) return { error: error.code === "23505" ? "The same thing is already open there." : "Could not bring it back. Tap Undo again." };
  if (onhands && (await supabase.from("onhands_changes").upsert(onhands, { onConflict: "id", ignoreDuplicates: true })).error) return again;
  if (audit && (await supabase.from("tag_audits").upsert(audit, { onConflict: "spot_id,week_start", ignoreDuplicates: true })).error) return again;
  if ((flag.absorbed as Absorbed[] | undefined)?.length) await coverWalkItems(supabase, String(flag.spot_id), String(flag.place), flag.issues as string[]);
  // A mark in bay view belongs to that day's walk, which went too if this was all it held.
  if (/^(shelf|strip|stack):/.test(String(flag.place))
    && (await supabase.rpc("start_day_walk", { p_spot: flag.spot_id, p_day: today(new Date(String(flag.created_at))) })).error) return again;
  return done();
}

const REMOVED = "That item was removed from its bay, so it cannot be reopened.";

/** A clip strip or wing stack may have been moved since: its item goes where it is now. Null when it was removed. */
async function spotNow(supabase: SupabaseClient, place: string, spot: string): Promise<string | null> {
  const [kind, id] = place.split(":");
  if (kind !== "strip" && kind !== "stack") return spot;
  const { data } = await supabase.from(kind === "strip" ? "clip_strips" : "wing_stacks")
    .select("spot_id, spots!inner(active)").eq("id", id).eq("active", true).eq("spots.active", true).maybeSingle();
  return data?.spot_id ?? null;
}

/** Puts an item marked done by mistake back on the open list. Returns what went wrong, if anything. */
export async function reopen(supabase: SupabaseClient, id: string): Promise<string | null> {
  const { data: flag } = await supabase.from("flags").select("spot_id, place").eq("id", id).not("fixed_at", "is", null).maybeSingle();
  if (!flag) return "That item is not marked done any more.";
  const spot = await spotNow(supabase, flag.place, flag.spot_id);
  if (!spot) return REMOVED;
  const { data, error } = await supabase.from("flags").update({ fixed_at: null, fixed_by: null, spot_id: spot })
    .eq("id", id).select("fixed_at").maybeSingle();
  if (error?.code === "23505") return "The same thing is already open there.";
  if (error || !data) return "Could not undo it.";
  // The database keeps items closed on a bay that now belongs to another department.
  return data.fixed_at ? "That bay belongs to another department." : null;
}

/**
 * No stock to pack down: the item becomes out of stock for a SKU and stays open until on-hands are corrected.
 * An item a walk made keeps in step with its walk marks.
 */
type Mark = { walk_check_id: string; issues: string[]; carried: boolean; walk_checks: { walk_id: string; walks: { created_at: string } } };

/**
 * The walk marks behind the open item at a bay's walk tag: those made since it was last done. Earlier ones
 * belong to an item already finished, and stay as they are.
 */
export async function openMarks(supabase: SupabaseClient, spot: string, key: string): Promise<Mark[] | null> {
  const last = await supabase.from("flags").select("fixed_at").eq("spot_id", spot).eq("place", `walk:${key}`)
    .not("fixed_at", "is", null).order("fixed_at", { ascending: false }).limit(1).maybeSingle();
  const marks = await supabase.from("walk_check_spots").select("walk_check_id, issues, carried, walk_checks!inner(check_key, walk_id, walks!inner(created_at))")
    .eq("spot_id", spot).eq("walk_checks.check_key", key);
  if (last.error || marks.error) return null;
  const since = last.data ? Date.parse(last.data.fixed_at) : 0;
  return (marks.data as unknown as Mark[]).filter((m) => Date.parse(m.walk_checks.walks.created_at) >= since);
}

/**
 * Walks that marked a bay as needing a pack down now mark it out of stock, so that correcting or deleting one
 * still finds its item.
 */
export async function moveMarks(supabase: SupabaseClient, spot: string, from = "needs_filling", to = "out_of_stock"): Promise<boolean> {
  const marks = await openMarks(supabase, spot, from);
  if (!marks) return false;
  for (const m of marks) {
    const found = await supabase.from("walk_checks").select("id, status")
      .eq("walk_id", m.walk_checks.walk_id).eq("check_key", to).maybeSingle();
    if (found.error) return false;
    let check = found.data?.id as string | undefined;
    if (!check) {
      const made = await supabase.from("walk_checks")
        .insert({ walk_id: m.walk_checks.walk_id, check_key: to, status: "needs_work" }).select("id").single();
      if (made.error) return false;
      check = made.data.id as string;
    } else if (found.data!.status !== "needs_work") {
      if ((await supabase.from("walk_checks").update({ status: "needs_work" }).eq("id", check)).error) return false;
    }
    // A walk that already has the bay out of stock keeps its own mark.
    const added = await supabase.from("walk_check_spots")
      .upsert({ walk_check_id: check, spot_id: spot, issues: [], carried: m.carried }, { onConflict: "walk_check_id,spot_id", ignoreDuplicates: true });
    if (added.error) return false;
    if ((await supabase.from("walk_check_spots").delete().eq("walk_check_id", m.walk_check_id).eq("spot_id", spot)).error) return false;
    // A check with no bays left has nothing to fix, unless it still carries a note.
    const left = await supabase.from("walk_check_spots").select("spot_id").eq("walk_check_id", m.walk_check_id).limit(1);
    if (left.error) return false;
    if (!left.data.length) {
      const cleared = await supabase.from("walk_checks").update({ status: "ok" }).eq("id", m.walk_check_id).eq("note", "").eq("note_open", false);
      if (cleared.error) return false;
    }
  }
  return true;
}

const STOCK_COLUMNS = "sku, skus, stock_due, stock_no_due, stock_comment";

/**
 * Changes when more is due, or the comment. `rows` are in the order of the item's SKUs, since some have only
 * a description. An item with no SKU sends one row for the whole of it.
 */
export async function saveStock(supabase: SupabaseClient, id: string, rows: { sku: string; info: StockInfo }[]): Promise<ItemResult> {
  const failed = { error: "Could not save it. Try again." };
  const changed = { error: "That item changed. Reopen the list and try again." };
  const { data: f, error } = await supabase.from("flags").select(STOCK_COLUMNS).eq("id", id).is("fixed_at", null)
    .contains("issues", ["Out of stock"]).maybeSingle();
  if (error) return failed;
  if (!f || !rows.length) return changed;
  const list = stockSkus(f);
  // A SKU added since the form was opened would be saved over.
  if (list.length && (rows.length !== list.length || list.some((k, i) => rows[i].sku !== k.sku))) return changed;
  const skus = list.map((k, i) => withOwnStock(k, rows[i].info));
  const whole = (rows.find((r) => stockSaid(r.info)) ?? rows[0]).info;
  // Only over the list that was read, so a change made meanwhile is not undone.
  const saved = await supabase.from("flags").update({ skus, sku: skus[0]?.sku ?? "", ...stockRow(whole) }).eq("id", id)
    .eq("skus", JSON.stringify(f.skus ?? [])).select("id");
  if (saved.error) return failed;
  return saved.data?.length ? done() : changed;
}

export async function noStock(supabase: SupabaseClient, id: string, rawSku: unknown, info: StockInfo = readStock("", false, "")): Promise<ItemResult> {
  const failed = { error: "Could not save it. Try again." };
  const { data: f } = await supabase.from("flags").select(`spot_id, place, issues, ${STOCK_COLUMNS}`).eq("id", id).is("fixed_at", null).maybeSingle();
  if (!f) return { error: "That item is no longer open." };
  const sku = parseSku(String(rawSku ?? ""));
  if (sku === null) return { error: "A SKU is 6 or 10 digits." };
  // A clip strip or wing stack already says what it holds.
  if (!sku && !/^(strip|stack):|^walk:(clip_strips|wing_stacks)$/.test(f.place)) return { error: "Type or scan the SKU." };
  // Naming the SKU turns a pack down into out of stock. One already out keeps a pack down it also has.
  const named = (f.issues as string[]).map(issueName);
  // It also stays where another found SKU still waits to be packed down.
  const found = await supabase.from("onhands_changes").select("sku").eq("flag_id", id).eq("pack_down", true);
  if (found.error) return failed;
  const packDown = named.includes("Out of stock") || (found.data as { sku: string }[]).some((c) => c.sku !== sku);
  const issues = [...new Set([...named.filter((i) => i !== "Needs pack down" || packDown), "Out of stock"])];
  const had = stockSkus(f);
  const added = !sku || had.some((k) => k.sku === sku) ? had : [...had, { sku, description: "" }].slice(0, 20);
  // What was said goes with the SKU typed, or with all of them when none was.
  const skus = stockSaid(info) ? added.map((k) => (!sku || k.sku === sku ? withOwnStock(k, info) : k)) : added;
  // Left alone when nothing was said, so what is already saved stays.
  const said = stockSaid(info) ? stockRow(info) : {};
  const row = { issues, skus, sku: skus[0]?.sku ?? "", ...said };

  if (f.place === "walk:needs_filling") {
    if (!(await moveMarks(supabase, f.spot_id))) return failed;
    const { data: other } = await supabase.from("flags").select(`id, issues, ${STOCK_COLUMNS}`)
      .eq("spot_id", f.spot_id).eq("place", "walk:out_of_stock").is("fixed_at", null).maybeSingle();
    if (other) {
      const kept = stockSkus(other);
      const both = [
        ...kept.map((o) => ({ ...o, ...skus.find((k) => k.sku === o.sku && hasOwnStock(k)) })),
        ...skus.filter((k) => !kept.some((o) => o.sku === k.sku)),
      ].slice(0, 20);
      // Its on-hands history goes with it, ahead of the list, so a SKU out again is no longer one to pack down.
      if ((await supabase.from("onhands_changes").update({ flag_id: other.id }).eq("flag_id", id)).error) return failed;
      const keep = issues.includes("Needs pack down") ? { issues: [...new Set([...(other.issues as string[] ?? []), "Needs pack down"])] } : {};
      if ((await supabase.from("flags").update({ skus: both, sku: both[0]?.sku ?? "", ...said, ...keep }).eq("id", other.id)).error) return failed;
      return (await supabase.from("flags").delete().eq("id", id)).error ? failed : done();
    }
    return (await supabase.from("flags").update({ ...row, place: "walk:out_of_stock" }).eq("id", id)).error ? failed : done();
  }
  const updated = await supabase.from("flags").update(row).eq("id", id).eq("skus", JSON.stringify(f.skus ?? [])).select("id");
  if (updated.error) return failed;
  if (!updated.data?.length) return { error: "That item changed. Reopen the list and try again." };
  if (f.place === "walk:clip_strips" || f.place === "walk:wing_stacks") {
    for (const m of (await openMarks(supabase, f.spot_id, f.place.slice(5))) ?? []) {
      const next = [...new Set(m.issues.map((i) => (issueName(i) === "Needs pack down" ? "Out of stock" : i)))];
      await supabase.from("walk_check_spots").update({ issues: next }).eq("walk_check_id", m.walk_check_id).eq("spot_id", f.spot_id);
    }
  }
  return done();
}
