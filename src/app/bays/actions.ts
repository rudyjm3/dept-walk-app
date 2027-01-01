"use server";

import { markReviewed } from "@/lib/quarter-mark";
import { readStock, stockRow, stockSaid, stockSkus, withOwnStock } from "@/lib/stock-info";
import { redirect } from "next/navigation";
import { today } from "@/lib/dates";
import { startDayWalk } from "@/lib/day-walk";
import { DEFAULT_TYPES } from "@/lib/fixtures";
import { backTo, fail, text } from "@/lib/form";
import { absorbWalkItems } from "@/lib/absorb";
import { issuesFor, levelName, zoneName } from "@/lib/issues";
import { mergeMark } from "@/lib/spot-pick";
import { issueName } from "@/lib/tags";
import { rememberBarcodes } from "@/lib/barcode-memory";
import { parseSku } from "@/lib/sku";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";

const DUPLICATE = "23505";

/** The SKU rows of a flag form, each with its date and comment if it is out of stock. */
function readProducts(form: FormData) {
  const rows = form.getAll("row").map(String);
  return form.getAll("sku").map((value, i) => ({
    sku: parseSku(String(value)), description: String(form.getAll("description")[i] ?? "").trim().slice(0, 120), barcode: String(form.getAll("barcode")[i] ?? ""),
    stock: readStock(form.get(`due_${rows[i]}`), form.get(`no_due_${rows[i]}`), form.get(`comment_${rows[i]}`)),
  })).filter((k) => k.sku !== "" || k.description || stockSaid(k.stock)).slice(0, 20);
}

/** What to save: the SKUs, and for the item as a whole the first thing said about one. */
function stockOfForm(products: ReturnType<typeof readProducts>, out: boolean) {
  const said = out ? products.find((k) => stockSaid(k.stock))?.stock : undefined;
  const skus = products.filter((k) => k.sku || k.description).map((k) => {
    const entry = { sku: k.sku ?? "", description: k.description };
    return said ? withOwnStock(entry, k.stock) : entry;
  });
  return { skus, whole: said ?? (out ? products[0]?.stock : undefined) ?? readStock("", false, "") };
}

export async function saveFlag(form: FormData) {
  const supabase = await requireUser();
  const spot = text(form, "spot");
  const place = text(form, "place");
  const path0 = `/bays/${spot}`;
  const path = backTo(form, path0);
  const opened = text(form, "id");
  // An older item may have a problem that is no longer offered for a new one.
  const { data: was } = opened ? await supabase.from("flags").select("issues, fixed_at").eq("id", opened).maybeSingle() : { data: null };
  // Marked done or deleted since the form opened: what is saved now is a new problem.
  const id = was && !was.fixed_at ? opened : "";
  const allowed = [...issuesFor(place), ...((was?.issues ?? []) as string[]).map(issueName)];
  const issues = form.getAll("issue").map(String).filter((i) => allowed.includes(i));
  const products = readProducts(form);
  if (!issues.length) fail(path, "Pick at least one problem, or tap Fixed.");
  if (products.some((k) => k.sku === null)) fail(path, "A SKU is 6 or 10 digits.");
  if (place.startsWith("shelf:") && issues.includes("Out of stock") && !products.some((k) => k.sku)) fail(path, "Add the SKU that is out of stock.");
  const { skus, whole } = stockOfForm(products, issues.includes("Out of stock"));
  const row = { issues, sku: skus[0]?.sku ?? "", skus, note: text(form, "note").slice(0, 1000), ...stockRow(whole) };
  // A clip strip or wing stack may have been moved since this form opened: flag it where it is now.
  let flagSpot = spot;
  const [kind, fixtureId] = place.split(":");
  if (!id && (kind === "strip" || kind === "stack")) {
    const { data } = await supabase.from(kind === "strip" ? "clip_strips" : "wing_stacks")
      .select("spot_id").eq("id", fixtureId).eq("active", true).maybeSingle();
    if (!data) fail(path, "That item was removed. Reopen the bay and try again.");
    flagSpot = data.spot_id;
  }
  const { data: saved, error } = await (id
    ? supabase.from("flags").update(row).eq("id", id)
    : supabase.from("flags").insert({ ...row, spot_id: flagSpot, place })).select("id, spot_id").maybeSingle();
  if (error || !saved) fail(path, "The flag did not save. Try again.");
  if (!id) await startDayWalk(supabase, flagSpot);
  await absorbWalkItems(supabase, saved.id, saved.spot_id, place, issues);
  const remembered = await rememberBarcodes(supabase, products.map((k) => ({ ...k, sku: k.sku ?? "" })));
  await flash(`${id ? "Flag updated." : "Flag saved."}${remembered}`);
  redirect(path);
}

/**
 * Saves the same tags on every picked shelf spot. One spot on its own is edited: what is sent replaces
 * what was there. With several, each keeps what it already had and gets these added.
 */
export async function saveSpots(form: FormData) {
  const supabase = await requireUser();
  const spot = text(form, "spot");
  const path = `/bays/${spot}`;
  const places = [...new Set(form.getAll("place").map(String))].filter((p) => {
    const [kind, level, zone] = p.split(":");
    return kind === "shelf" && !!zoneName(level, zone);
  });
  if (!places.length) fail(path, "Pick at least one spot.");

  const { data, error: readError } = await supabase.from("flags").select("id, place, issues, sku, skus, note, stock_due, stock_no_due, stock_comment")
    .eq("spot_id", spot).in("place", places).is("fixed_at", null);
  if (readError) fail(path, "The flags did not save. Try again.");
  const open = new Map((data ?? []).map((f) => [f.place as string, f]));

  const products = readProducts(form);
  if (products.some((k) => k.sku === null)) fail(path, "A SKU is 6 or 10 digits.");
  const { skus, whole: stock } = stockOfForm(products, true);
  const note = text(form, "note").slice(0, 1000);
  const replace = places.length === 1;

  const marks = places.map((place) => {
    const was = open.get(place);
    const offered = issuesFor(place);
    // An older item may have a problem that is no longer offered for a new one.
    const allowed = [...offered, ...((was?.issues ?? []) as string[]).map(issueName)];
    const issues = form.getAll(place.startsWith("shelf:oh") ? "issue_oh" : "issue_s").map(String).filter((i) => allowed.includes(i));
    return { place, was, issues };
  });
  if (marks.some((m) => !m.issues.length)) fail(path, replace ? "Pick at least one problem, or tap Fixed." : "Pick at least one problem for the spots you picked.");
  if (marks.some((m) => m.issues.includes("Out of stock")) && !products.some((k) => k.sku)) fail(path, "Add the SKU that is out of stock.");

  // Worked out for every spot before any is written, so one that is full saves nothing.
  const writes = marks.map(({ place, was, issues }) => {
    const next = replace || !was
      ? { issues, skus, note }
      : mergeMark({ issues: was.issues, skus: stockSkus(was), note: was.note }, { issues, skus, note });
    if (next.skus.length > 20 || next.note.length > 1000) {
      const [, level, zone] = place.split(":");
      fail(path, `${levelName(level)}, ${zoneName(level, zone)} has no room for more ${next.skus.length > 20 ? "SKUs" : "note"}. Nothing was saved.`);
    }
    return { place, was, next };
  });

  let done = 0;
  // One at a time: each may take over part of the same walk item.
  for (const { place, was, next } of writes) {
    // With several spots, one already flagged keeps what was said unless something new was.
    const out = next.issues.includes("Out of stock");
    const said = out && (replace || stockSaid(stock)) ? stockRow(stock) : replace ? stockRow(readStock("", false, "")) : {};
    const row = { issues: next.issues, sku: next.skus[0]?.sku ?? "", skus: next.skus, note: next.note, ...said };
    const { data: saved, error } = await (was
      ? supabase.from("flags").update(row).eq("id", was.id)
      : supabase.from("flags").insert({ ...row, spot_id: spot, place })).select("id, spot_id").maybeSingle();
    if (error || !saved) break;
    if (!was) await startDayWalk(supabase, spot);
    await absorbWalkItems(supabase, saved.id, saved.spot_id, place, next.issues);
    done++;
  }
  if (done < marks.length) fail(path, done ? `Only ${done} of ${marks.length} saved. Pick the others again.` : "The flag did not save. Try again.");
  const remembered = await rememberBarcodes(supabase, products.map((k) => ({ ...k, sku: k.sku ?? "" })));
  const head = marks.length > 1 ? `${marks.length} spots saved.` : marks[0].was ? "Flag updated." : "Flag saved.";
  await flash(`${head}${remembered}`);
  // A new address each time, so the page comes back with nothing picked.
  redirect(`${path}?saved=${Date.now()}`);
}

export async function fixFlag(form: FormData) {
  const supabase = await requireUser();
  const path0 = `/bays/${text(form, "spot")}`;
  const path = backTo(form, path0);
  const { error } = await supabase.from("flags").update({ fixed_at: new Date().toISOString() }).eq("id", text(form, "id"));
  if (error) fail(path, "Could not mark it fixed.");
  await flash("Marked fixed.");
  redirect(path);
}

export type SaveResult = { id?: string; moved?: boolean; taken?: boolean; error?: string };

/**
 * Saves a clip strip or wing stack: a new one, or changes to one, which may include where it is. Answers
 * instead of redirecting, so whatever was typed is still there if it did not save. `taken` means that
 * post already has one and nothing was saved: send it again with confirm set to save it anyway.
 */
export async function saveFixture(form: FormData): Promise<SaveResult> {
  const supabase = await requireUser();
  const strip = text(form, "kind") === "strip";
  const name = strip ? "Clip strip" : "Wing stack";
  const id = text(form, "id") || null;
  const from = text(form, "from");
  const to = text(form, "to");
  const each = (key: string, i: number) => String(form.getAll(key)[i] ?? "").trim();
  const rows = form.getAll("sku").map((value, i) => ({
    sku: parseSku(String(value)), description: each("description", i).slice(0, 120), other_department: each("department", i).slice(0, 6), barcode: each("barcode", i),
  })).filter((k) => k.sku !== "" || k.description || k.other_department).slice(0, 20);
  if (rows.some((k) => k.sku === null)) return { error: "A SKU is 6 or 10 digits." };
  // A clip strip's first product may be just a description, as before.
  if (rows.some((k, i) => k.sku === "" && !(strip && i === 0))) return { error: "Add the SKU for each product, or delete the ones you don't need." };
  const start = text(form, "start") || null;
  const end = text(form, "end") || null;
  if (start && end && end < start) return { error: "The end date is before the start date." };
  if (!to) return { error: "Choose a bay or end cap." };
  // Several stand along the paint desk, so there it is no conflict, and each has its place in the line.
  const { data: target } = await supabase.from("spots").select("aisles(layout)").eq("id", to).maybeSingle();
  const desk = (target?.aisles as unknown as { layout: string } | undefined)?.layout === "desk";
  if (strip && desk) return { error: "Clip strips hang on a bay or end cap. The paint desk has no posts for them." };
  const lineNo = Number(text(form, "line_no"));
  const { data, error } = await supabase.rpc("save_fixture", {
    p_kind: strip ? "strip" : "stack", p_id: id, p_from: from, p_to: to, p_side: text(form, "side") === "right" ? "right" : "left",
    p_type: text(form, "type") || null, p_code: Number(text(form, "code")) || null,
    p_location: ["home", "secondary"].includes(text(form, "location")) ? text(form, "location") : "none",
    p_start: start, p_end: end, p_skus: rows.map(({ sku, description, other_department }) => ({ sku, description, other_department })),
    p_confirm: desk || text(form, "confirm") === "yes",
  });
  if (error) return { error: `The ${name.toLowerCase()} did not save. It may have been moved or removed since you opened it. Reopen the bay and try again.` };
  if (!data) return { taken: true };
  if (!strip) {
    const { error: missed } = await supabase.from("wing_stacks").update({
      stand: desk && text(form, "stand") === "stack_out" ? "stack_out" : "wing",
      line_no: desk && lineNo >= 1 && lineNo <= 99 ? Math.floor(lineNo) : null,
    }).eq("id", data as string);
    if (missed) return { id: data as string, error: "It saved, but not its place at the desk. Save it again." };
  }
  const remembered = await rememberBarcodes(supabase, rows.map((k) => ({ ...k, sku: k.sku ?? "" })));
  const moved = from !== to;
  // Saved from the quarterly list or a map: that counts as looking at it this quarter.
  const quarter = text(form, "quarter");
  if (quarter) await markReviewed(supabase, strip ? "strip" : "stack", data as string, quarter);
  await flash(`${name} ${!id ? "added" : moved ? "moved" : "saved"}.${remembered}`);
  const after = text(form, "after");
  if (/^\/(map|quarter|aisles\/[0-9a-f-]+)$/.test(after)) redirect(after);
  return { id: data as string, moved };
}

/** Removing keeps the history, and closes anything still open on it. */
export async function removeFixture(form: FormData) {
  const supabase = await requireUser();
  const path = backTo(form, `/bays/${text(form, "spot")}/setup`);
  const id = text(form, "id");
  const strip = text(form, "kind") === "strip";
  const { error } = await supabase.from(strip ? "clip_strips" : "wing_stacks").update({ active: false }).eq("id", id);
  if (error) fail(path, "Could not remove it.");
  await supabase.from("flags").update({ fixed_at: new Date().toISOString() })
    .eq("place", `${strip ? "strip" : "stack"}:${id}`).is("fixed_at", null);
  await flash(strip ? "Clip strip removed." : "Wing stack removed.");
  redirect(path);
}

export async function saveBayShelves(form: FormData) {
  const supabase = await requireUser();
  const spot = text(form, "spot");
  const path = `/bays/${spot}/setup`;
  const { error } = await supabase.from("spots").update({
    ...(form.has("overhead") ? { overhead_shelves: Number(text(form, "overhead")) } : {}),
    selling_shelves: Number(text(form, "selling")),
  }).eq("id", spot);
  if (error) fail(path, "Check the shelf counts.");
  await flash("Shelf counts saved.");
  redirect(path);
}

export async function addDefaultTypes() {
  const supabase = await requireUser();
  const { error } = await supabase.from("wing_stack_types")
    .upsert(DEFAULT_TYPES, { onConflict: "owner_id,name", ignoreDuplicates: true });
  if (error) fail("/setup/wing-types", "Could not add the standard types.");
  await flash("Standard types added.");
  redirect("/setup/wing-types");
}

export async function saveType(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const row = { name: text(form, "name"), color: text(form, "color") };
  const { error } = id
    ? await supabase.from("wing_stack_types").update(row).eq("id", id)
    : await supabase.from("wing_stack_types").insert(row);
  if (error) fail("/setup/wing-types", error.code === DUPLICATE ? "That type name is already used." : "Could not save the type.");
  await flash(id ? "Wing stack type updated." : "Wing stack type added.");
  redirect(`/setup/wing-types?saved=${today()}`);
}
