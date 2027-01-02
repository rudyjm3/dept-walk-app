"use server";

import { redirect } from "next/navigation";
import { FORMER, isFormer } from "@/lib/associates";
import { today } from "@/lib/dates";
import { fail, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";

export async function saveDepartment(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const row = { number: text(form, "number"), name: text(form, "name") };
  const { error } = id
    ? await supabase.from("departments").update(row).eq("id", id)
    : await supabase.from("departments").insert(row);
  if (error) fail("/setup", error.code === "23505" ? "That department number is already used." : "Could not save the department.");
  await flash(id ? "Department updated." : "Department added.");
  redirect("/setup");
}

export async function setSales(form: FormData) {
  const supabase = await requireUser();
  const on = text(form, "on") === "1";
  const { error } = await supabase.from("departments").update({ sales_on: on }).eq("id", text(form, "id"));
  if (error) fail("/setup/sales", "Could not save the setting.");
  await flash(on ? "Sales numbers turned on." : "Sales numbers turned off.");
  redirect("/setup/sales");
}

const AISLE = /^\d{1,2}(\/\d{1,2})?$/;

/** Quick add: "10, 11, 28/27" creates three aisles that can then be edited. */
export async function addAisles(form: FormData) {
  const supabase = await requireUser();
  const labels = [...new Set(text(form, "labels").split(/[,\s]+/).filter(Boolean))];
  if (!labels.length || !labels.every((l) => AISLE.test(l))) fail("/setup/aisles", "Enter aisle numbers like 10, 11, 28/27.");
  for (const label of labels) {
    const { error } = await supabase.rpc("save_aisle", {
      p_id: null, p_department: text(form, "department"), p_label: label, p_note: "", p_bay_count: 20,
      p_layout: "odd_even", p_walk_side: null, p_walk_after: null, p_clip: true, p_end_caps: [1, 2], p_side_caps: [],
    });
    if (error) fail("/setup/aisles", error.code === "23505" ? `Aisle ${label} already exists.` : `Could not add aisle ${label}.`);
  }
  await flash("Aisles added.");
  redirect("/setup/aisles");
}

/** The paint desk is its own stop on the walk, with its own setup page. */
export async function addPaintDesk(form: FormData) {
  const supabase = await requireUser();
  const { data, error } = await supabase.rpc("add_paint_desk", { p_department: text(form, "department") });
  if (error) fail("/setup/aisles", error.code === "23505" ? "This department already has a paint desk." : "Could not add the paint desk.");
  await flash("Paint desk added.");
  redirect(`/setup/aisles/${data}`);
}

export async function saveAisle(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const path = `/setup/aisles/${id}`;
  const label = text(form, "label");
  if (!AISLE.test(label)) fail(path, "The aisle number should look like 13 or 28/27.");
  const caps = (key: string) => form.getAll(key).map(Number).filter((n) => n >= 1 && n <= 4);
  const side = text(form, "walk_side") || null;
  const layout = text(form, "layout");
  const both = layout === "odd_even";
  const [odd, even] = [Number(text(form, "last_odd")), Number(text(form, "last_even"))];
  const count = both ? Math.max(odd, even) : Number(text(form, "bay_count"));
  if (!count) fail(path, "Choose the last bay for at least one side.");
  // Kept only where a side stops short of what the bay count says.
  const short = (last: number, full: number) => (both && last !== full ? last : null);
  const start = (key: string) => (both ? Number(text(form, key)) || 0 : 0);
  const space = (key: string) => (start(`${key}_start`) ? text(form, `${key}_space`).slice(0, 24) : "");
  const { error } = await supabase.rpc("save_aisle_layout", {
    p_id: id, p_department: text(form, "department"), p_label: label, p_note: text(form, "note"),
    p_bay_count: count, p_layout: layout,
    p_walk_side: side, p_walk_after: side ? Number(text(form, "walk_after")) || null : null,
    p_clip: form.has("clip"), p_end_caps: caps("end_cap"), p_side_caps: caps("side_cap"),
    p_last_odd: short(odd, count % 2 ? count : count - 1), p_last_even: short(even, count % 2 ? count - 1 : count),
    p_odd_start: start("odd_start"), p_even_start: start("even_start"), p_odd_space: space("odd"), p_even_space: space("even"),
  });
  if (error) fail(path, error.code === "23505" ? "That aisle number is already used." : "Could not save the aisle.");
  await flash("Aisle saved.");
  redirect(`${path}?saved=1`);
}

export async function saveShelves(form: FormData) {
  const supabase = await requireUser();
  const path = `/setup/aisles/${text(form, "aisle")}`;
  const results = await Promise.all(form.getAll("spot").map((id) =>
    supabase.from("spots").update({
      ...(form.has(`oh_${id}`) ? { overhead_shelves: Number(form.get(`oh_${id}`)) } : {}),
      selling_shelves: Number(form.get(`sell_${id}`)),
    }).eq("id", String(id))));
  if (results.some((r) => r.error)) fail(path, "Some shelf counts did not save. Check the numbers.");
  await flash("Shelf counts saved.");
  redirect(`${path}?saved=1`);
}

/** The same shelf counts for several bays; a blank field leaves that count alone. */
export async function applyShelves(form: FormData) {
  const supabase = await requireUser();
  const path = `/setup/aisles/${text(form, "aisle")}`;
  const ids = form.getAll("spot").map(String);
  const counts = {
    ...(text(form, "overhead") !== "" && { overhead_shelves: Number(text(form, "overhead")) }),
    ...(text(form, "selling") !== "" && { selling_shelves: Number(text(form, "selling")) }),
  };
  if (!ids.length) fail(path, "Pick at least one bay.");
  if (!Object.keys(counts).length) fail(path, "Enter overhead or selling shelves.");
  const { error } = await supabase.from("spots").update(counts).in("id", ids).eq("kind", "bay");
  if (error) fail(path, "Check the shelf counts.");
  await flash(`Shelves saved for ${ids.length} bay${ids.length === 1 ? "" : "s"}.`);
  redirect(path);
}

/** Tags bays with a clip strip or wing stack, or removes theirs, without any details. */
export async function tagBays(form: FormData) {
  const supabase = await requireUser();
  const path = `/setup/aisles/${text(form, "aisle")}`;
  const picked = form.getAll("spot").map(String);
  const what = text(form, "what");
  if (!picked.length) fail(path, "Pick at least one bay.");
  // Bays that belong to another department take no clip strips or wing stacks.
  const { data: ours } = await supabase.from("spots").select("id").in("id", picked).eq("other_department", "");
  const ids = (ours ?? []).map((r) => r.id as string);
  if (!ids.length) fail(path, "Those bays belong to another department.");
  if (what.startsWith("remove_")) {
    const strips = what === "remove_strips";
    const table = strips ? "clip_strips" : "wing_stacks";
    const { data, error } = await supabase.from(table).update({ active: false }).in("spot_id", ids).eq("active", true).select("id");
    if (error) fail(path, "Could not remove them.");
    // Whatever was still open on a removed one is closed with it.
    const places = (data ?? []).map((r) => `${strips ? "strip" : "stack"}:${r.id}`);
    if (places.length) await supabase.from("flags").update({ fixed_at: new Date().toISOString() }).in("place", places).is("fixed_at", null);
    await flash(`${places.length} removed.`);
    redirect(path);
  }
  const [kind, side] = what.split("_");
  if (!["strip", "stack"].includes(kind) || !["left", "right"].includes(side)) fail(path, "Choose what to add.");
  const { data, error } = await supabase.rpc("tag_bays", {
    p_spots: ids, ...(kind === "strip" ? { p_strip: side } : { p_stack: side }),
  });
  if (error) fail(path, "Could not add them.");
  await flash(`${data} added. Fill in the details from each bay.`);
  redirect(path);
}

export async function setAisleActive(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const { error } = await supabase.from("aisles").update({ active: form.get("active") === "true" }).eq("id", id);
  if (error) fail(`/setup/aisles/${id}`, "Could not change the aisle.");
  await flash(form.get("active") === "true" ? "Aisle reactivated." : "Aisle deactivated.");
  redirect("/setup/aisles");
}

export async function deleteAisle(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const { error } = await supabase.from("aisles").delete().eq("id", id);
  if (error) fail(`/setup/aisles/${id}`, "This aisle has walks, assignments or sales reviews, so it can only be deactivated.");
  await flash("Deleted.");
  redirect("/setup/aisles");
}

export async function addAssociate(form: FormData) {
  const supabase = await requireUser();
  const department = text(form, "department");
  let id = text(form, "existing");
  if (!id) {
    const name = text(form, "name");
    if (!name) fail("/setup/associates", "Enter a name.");
    if (isFormer(name)) fail("/setup/associates", `"${FORMER}" is kept for deleted associates.`);
    const { data, error } = await supabase.from("associates").insert({ name }).select("id").single();
    if (error) fail("/setup/associates", "Could not add the associate.");
    id = data.id;
  }
  const { error } = await supabase.from("department_associates").insert({ department_id: department, associate_id: id });
  if (error) fail("/setup/associates", "Could not add them to this department.");
  await flash("Associate added.");
  redirect("/setup/associates");
}

export async function renameAssociate(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  if (isFormer(text(form, "name"))) fail(`/setup/associates/${id}`, `"${FORMER}" is kept for deleted associates.`);
  const { error } = await supabase.from("associates").update({ name: text(form, "name") }).eq("id", id).neq("name", FORMER);
  if (error) fail(`/setup/associates/${id}`, "Could not save the name.");
  await flash("Name saved.");
  redirect(`/setup/associates/${id}`);
}

export async function assignAisle(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const { error } = await supabase.rpc("assign_aisle", {
    p_aisle: text(form, "aisle"), p_associate: id,
    p_role: text(form, "role") === "main" ? "main" : "support", p_on: today(),
  });
  if (error) fail(`/setup/associates/${id}`, "Could not assign that aisle.");
  await flash("Aisle assigned.");
  redirect(`/setup/associates/${id}`);
}

export async function endAssignment(form: FormData) {
  const supabase = await requireUser();
  const path = `/setup/associates/${text(form, "id")}`;
  const { error } = await supabase.from("assignments").update({ end_date: today() }).eq("id", text(form, "assignment"));
  if (error) fail(path, "Could not remove the assignment.");
  await flash("Assignment removed.");
  redirect(path);
}

export async function deactivateAssociate(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const takeovers: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (key.startsWith("takeover_")) takeovers[key.slice("takeover_".length)] = String(value);
  }
  const { error } = await supabase.rpc("deactivate_associate", { p_associate: id, p_takeovers: takeovers, p_on: today() });
  if (error) fail(`/setup/associates/${id}`, "Could not make them inactive.");
  await flash("Associate is now inactive.");
  redirect("/setup/associates");
}

export async function reactivateAssociate(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const { error } = await supabase.from("associates").update({ active: true }).eq("id", id).neq("name", FORMER);
  if (error) fail(`/setup/associates/${id}`, "Could not make them active.");
  await flash("Associate is now active.");
  redirect(`/setup/associates/${id}`);
}

/**
 * Erases an associate for good. With no history the record goes; otherwise their name is
 * overwritten and their aisles ended, so what they did stays on record without them.
 */
export async function deleteAssociate(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const path = `/setup/associates/${id}`;
  const { error } = await supabase.from("associates").delete().eq("id", id);
  if (error) {
    // 23503: assignments or weekly numbers still point at them.
    if (error.code !== "23503") fail(path, "Could not delete them.");
    const ended = await supabase.rpc("deactivate_associate", { p_associate: id, p_takeovers: {}, p_on: today() });
    if (ended.error) fail(path, "Could not delete them.");
    const renamed = await supabase.from("associates").update({ name: FORMER }).eq("id", id);
    if (renamed.error) fail(path, "Could not delete them. They are inactive for now.");
  }
  await flash("Associate deleted.");
  redirect("/setup/associates?tab=inactive");
}

/** Marks bays and caps as another department's (kept on the maps, left out of walks and audits), or as ours again. */
export async function setOtherDepartment(form: FormData) {
  const supabase = await requireUser();
  const path = `/setup/aisles/${text(form, "aisle")}`;
  const ids = form.getAll("spot").map(String);
  const other = text(form, "what") === "other";
  const name = text(form, "department_name").slice(0, 24);
  if (!ids.length) fail(path, "Pick at least one bay or cap.");
  if (other && !name) fail(path, "Type the department name or number.");
  if (other) {
    const [strips, stacks] = await Promise.all([
      supabase.from("clip_strips").select("id").in("spot_id", ids).eq("active", true).limit(1),
      supabase.from("wing_stacks").select("id").in("spot_id", ids).eq("active", true).limit(1),
    ]);
    if (strips.data?.length || stacks.data?.length) fail(path, "Some of these have a clip strip or wing stack. Remove those first.");
  }
  const { error } = await supabase.from("spots").update({ other_department: other ? name : "" }).in("id", ids);
  if (error) fail(path, "Could not save that.");
  // Whatever was still open on them is closed, since they are no longer ours.
  if (other) await supabase.from("flags").update({ fixed_at: new Date().toISOString() }).in("spot_id", ids).is("fixed_at", null);
  await flash(other ? `${ids.length} marked as ${name}.` : `${ids.length} marked as ours again.`);
  redirect(path);
}

/** Adds an associate's login, or gives it a new LDAP or temporary PIN. */
export async function saveLogin(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const path = `/setup/associates/${id}`;
  const ldap = text(form, "ldap").toLowerCase();
  const pin = text(form, "pin");
  if (!/^[a-z0-9._-]{2,32}$/.test(ldap)) fail(path, "Type their LDAP: letters and numbers.");
  if (!/^\d{4}$/.test(pin)) fail(path, "The temporary PIN must be 4 digits.");
  const { data, error } = await supabase.rpc("save_associate_login", { p_associate: id, p_ldap: ldap, p_pin: pin });
  if (error) fail(path, "Could not save the login.");
  if (data === "taken") fail(path, "Someone else already signs in with that LDAP.");
  await flash("Login saved. Give them the temporary PIN.");
  redirect(path);
}

async function changeLogin(form: FormData, name: "unlock_associate_login" | "remove_associate_login", saved: string) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const path = `/setup/associates/${id}`;
  const { error } = await supabase.rpc(name, { p_associate: id });
  if (error) fail(path, "Could not change the login.");
  await flash(saved);
  redirect(path);
}

export async function unlockLogin(form: FormData) {
  await changeLogin(form, "unlock_associate_login", "Unlocked. Their PIN is the same.");
}

export async function removeLogin(form: FormData) {
  await changeLogin(form, "remove_associate_login", "Login removed.");
}
