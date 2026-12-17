"use server";

import { redirect } from "next/navigation";
import { AUDIT_ISSUES, auditOrder, nextUnchecked } from "@/lib/audit";
import { loadAudit } from "@/lib/audit-data";
import { today, workWeek } from "@/lib/dates";
import { text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";

export async function markSpot(form: FormData) {
  const supabase = await requireUser();
  const aisle = text(form, "aisle");
  const spot = text(form, "spot");
  const what = text(form, "what"); // good, problem or clear
  const order = auditOrder(text(form, "order"));
  const o = order === "sides" ? "&order=sides" : "";
  const back = `/audit?aisle=${aisle}&spot=${spot}${o}`;
  const issues = what === "problem" ? AUDIT_ISSUES.filter((i) => form.getAll("issue").includes(i)) : [];
  if (what === "problem" && !issues.length) redirect(`${back}&error=Pick+what+is+wrong+first.`);
  const week = workWeek(today()).start;
  const { error } = await supabase.rpc("save_audit", {
    p_spot: spot, p_week: week, p_issues: what === "clear" ? null : issues,
    p_tag: what === "problem" ? text(form, "tag") : "", p_note: what === "problem" ? text(form, "note").replace(/\s+/g, " ") : "",
  });
  if (error) redirect(`${back}&error=That+did+not+save.+Try+again.`);
  await flash(what === "good" ? "Bay marked correct." : what === "problem" ? "Problem saved." : "Mark cleared.");
  if (what === "clear") redirect(back);
  const found = (await loadAudit(supabase, text(form, "department"), week)).find((a) => a.id === aisle);
  const next = found && nextUnchecked(found.spots, found.marks, spot, order);
  redirect(next ? `/audit?aisle=${aisle}&spot=${next}${o}` : `/audit?aisle=${aisle}${o}`);
}

/** Marks every bay of an aisle that has no mark this week as correct ("good"), or clears every mark ("clear"). */
export async function markAisle(form: FormData) {
  const supabase = await requireUser();
  const aisle = text(form, "aisle");
  const what = text(form, "what") === "clear" ? "clear" : "good";
  const o = auditOrder(text(form, "order")) === "sides" ? "&order=sides" : "";
  const back = `/audit?aisle=${aisle}${o}`;
  const week = workWeek(today()).start;
  const found = (await loadAudit(supabase, text(form, "department"), week)).find((a) => a.id === aisle);
  if (!found) redirect(`${back}&error=That+aisle+was+not+found.`);
  const spots = found.spots.filter((s) => (what === "good" ? !found.marks.has(s.id) : found.marks.has(s.id)));
  const results = await Promise.all(spots.map((s) =>
    supabase.rpc("save_audit", { p_spot: s.id, p_week: week, p_issues: what === "good" ? [] : null, p_tag: "", p_note: "" })));
  if (results.some((r) => r.error)) redirect(`${back}&error=Some+bays+did+not+save.+Try+again.`);
  await flash(what === "good" ? `${spots.length} bays marked correct.` : `${spots.length} marks cleared.`);
  redirect(back);
}
