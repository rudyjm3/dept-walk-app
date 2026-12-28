"use server";

import { redirect } from "next/navigation";
import { today } from "@/lib/dates";
import { startDayWalk } from "@/lib/day-walk";
import { DEFAULT_TYPES } from "@/lib/fixtures";
import { backTo, fail, text } from "@/lib/form";
import { absorbWalkItems } from "@/lib/absorb";
import { issuesFor } from "@/lib/issues";
import { issueName } from "@/lib/tags";
import { rememberBarcodes } from "@/lib/barcode-memory";
import { parseSku } from "@/lib/sku";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";

const DUPLICATE = "23505";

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
  const products = form.getAll("sku").map((value, i) => ({
    sku: parseSku(String(value)), description: String(form.getAll("description")[i] ?? "").trim().slice(0, 120), barcode: String(form.getAll("barcode")[i] ?? ""),
  })).filter((k) => k.sku !== "" || k.description).slice(0, 20);
  if (!issues.length) fail(path, "Pick at least one problem, or tap Fixed.");
  if (products.some((k) => k.sku === null)) fail(path, "A SKU is 6 or 10 digits.");
  const skus = products.map((k) => ({ sku: k.sku ?? "", description: k.description }));
  const row = { issues, sku: skus[0]?.sku ?? "", skus, note: text(form, "note").slice(0, 1000) };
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

export async function fixFlag(form: FormData) {
  const supabase = await requireUser();
  const path0 = `/bays/${text(form, "spot")}`;
  const path = backTo(form, path0);
  const { error } = await supabase.from("flags").update({ fixed_at: new Date().toISOString() }).eq("id", text(form, "id"));
  if (error) fail(path, "Could not mark it fixed.");
  await flash("Marked fixed.");
  redirect(path);
}

/** A bay that now belongs to another department takes nothing: a form opened before that may still be sent. */
async function refuseOtherDepartment(supabase: Awaited<ReturnType<typeof requireUser>>, spot: string, path: string) {
  const { data } = await supabase.from("spots").select("other_department").eq("id", spot).maybeSingle();
  if (!data || data.other_department) fail(path, "That bay belongs to another department.");
}

export async function addStrip(form: FormData) {
  const supabase = await requireUser();
  const spot = text(form, "spot");
  const path = `/bays/${spot}/setup`;
  const post = text(form, "post") === "right" ? "right" : "left";
  const sku = parseSku(text(form, "sku"));
  if (sku === null) fail(path, "A SKU is 6 or 10 digits.");
  await refuseOtherDepartment(supabase, spot, path);
  const mapped = text(form, "kind") === "mapped";
  const { error } = await supabase.from("clip_strips").insert({
    spot_id: spot, post, mapped, sku,
    cs_number: mapped ? Number(text(form, "cs_number")) || null : null,
    item: text(form, "item").slice(0, 120),
    other_department: text(form, "department").slice(0, 6),
  });
  if (error) fail(path, error.code === DUPLICATE ? "That post already has a clip strip." : "Could not add the clip strip.");
  const remembered = await rememberBarcodes(supabase, [{ barcode: text(form, "barcode"), sku: sku ?? "", description: text(form, "item") }]);
  await flash(`Clip strip added.${remembered}`);
  redirect(path);
}

/** Fills in or changes a clip strip, such as one tagged in bulk with no details yet. */
export async function updateStrip(form: FormData) {
  const supabase = await requireUser();
  const path0 = `/bays/${text(form, "spot")}/setup`;
  const path = backTo(form, path0);
  const sku = parseSku(text(form, "sku"));
  if (sku === null) fail(path, "A SKU is 6 or 10 digits.");
  const mapped = text(form, "kind") === "mapped";
  const { error } = await supabase.from("clip_strips").update({
    mapped, sku,
    cs_number: mapped ? Number(text(form, "cs_number")) || null : null,
    item: text(form, "item").slice(0, 120),
    other_department: text(form, "department").slice(0, 6),
  }).eq("id", text(form, "id"));
  if (error) fail(path, "Could not save the clip strip.");
  const remembered = await rememberBarcodes(supabase, [{ barcode: text(form, "barcode"), sku: sku ?? "", description: text(form, "item") }]);
  await flash(`Clip strip saved.${remembered}`);
  redirect(path);
}

/** Moves a clip strip or wing stack to another bay or end cap of the department. */
export async function moveFixture(form: FormData) {
  const supabase = await requireUser();
  const kind = text(form, "kind") === "strip" ? "strip" : "stack";
  const id = text(form, "id");
  const here = `/fixtures/${kind}/${id}`;
  const spot = text(form, "spot");
  if (!spot) fail(here, "Choose where to move it.");
  const { data: target } = await supabase.from("spots").select("other_department").eq("id", spot).maybeSingle();
  if (!target || target.other_department) fail(here, "That bay belongs to another department.");
  const { error } = await supabase.rpc("move_fixture", {
    p_kind: kind, p_id: id, p_spot: spot, p_side: text(form, "side") === "right" ? "right" : "left",
  });
  if (error) fail(here, "Could not move it. It needs a bay or end cap in the same department.");
  await flash("Moved.");
  redirect(here);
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

export async function saveStack(form: FormData) {
  const supabase = await requireUser();
  const spot = text(form, "spot");
  const path0 = `/bays/${spot}/setup`;
  const path = backTo(form, path0);
  const skus = form.getAll("sku").map((value, i) => ({
    sku: parseSku(String(value)),
    description: String(form.getAll("description")[i] ?? "").trim().slice(0, 120),
    other_department: String(form.getAll("department")[i] ?? "").trim().slice(0, 6),
  })).filter((s) => s.sku !== "");
  if (skus.some((s) => s.sku === null)) fail(path, "A SKU is 6 or 10 digits.");
  await refuseOtherDepartment(supabase, spot, path);
  const start = text(form, "start") || null;
  const end = text(form, "end") || null;
  if (start && end && end < start) fail(path, "The end date is before the start date.");
  const { error } = await supabase.rpc("save_wing_stack", {
    p_spot: spot, p_type: text(form, "type") || null, p_code: Number(text(form, "code")) || null,
    p_location: text(form, "location"), p_start: start, p_end: end, p_skus: skus,
    p_side: text(form, "side") === "right" ? "right" : "left",
    p_id: text(form, "id") || null,
  });
  if (error) fail(path, "Could not save the wing stack.");
  const remembered = await rememberBarcodes(supabase, form.getAll("sku").map((value, i) => ({
    barcode: String(form.getAll("barcode")[i] ?? ""),
    sku: String(value),
    description: String(form.getAll("description")[i] ?? ""),
  })));
  await flash(`Wing stack saved.${remembered}`);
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
