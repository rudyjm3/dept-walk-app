"use server";

import { redirect } from "next/navigation";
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

export async function saveAisle(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const path = `/setup/aisles/${id}`;
  const label = text(form, "label");
  if (!AISLE.test(label)) fail(path, "The aisle number should look like 13 or 28/27.");
  const caps = (key: string) => form.getAll(key).map(Number).filter((n) => n >= 1 && n <= 4);
  const side = text(form, "walk_side") || null;
  const { error } = await supabase.rpc("save_aisle", {
    p_id: id, p_department: text(form, "department"), p_label: label, p_note: text(form, "note"),
    p_bay_count: Number(text(form, "bay_count")), p_layout: text(form, "layout"),
    p_walk_side: side, p_walk_after: side ? Number(text(form, "walk_after")) || null : null,
    p_clip: form.has("clip"), p_end_caps: caps("end_cap"), p_side_caps: caps("side_cap"),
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
  await flash("Aisle deleted.");
  redirect("/setup/aisles");
}

export async function addAssociate(form: FormData) {
  const supabase = await requireUser();
  const department = text(form, "department");
  let id = text(form, "existing");
  if (!id) {
    const name = text(form, "name");
    if (!name) fail("/setup/associates", "Enter a name.");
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
  const { error } = await supabase.from("associates").update({ name: text(form, "name") }).eq("id", id);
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
  if (error) fail(`/setup/associates/${id}`, "Could not deactivate them.");
  await flash("Associate deactivated.");
  redirect("/setup/associates");
}

export async function reactivateAssociate(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const { error } = await supabase.from("associates").update({ active: true }).eq("id", id);
  if (error) fail(`/setup/associates/${id}`, "Could not reactivate them.");
  await flash("Associate reactivated.");
  redirect(`/setup/associates/${id}`);
}

export async function deleteAssociate(form: FormData) {
  const supabase = await requireUser();
  const id = text(form, "id");
  const { error } = await supabase.from("associates").delete().eq("id", id);
  if (error) fail(`/setup/associates/${id}`, "They have assignment or stats history, so they can only be deactivated.");
  await flash("Associate deleted.");
  redirect("/setup/associates");
}
