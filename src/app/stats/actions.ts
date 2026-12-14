"use server";

import { redirect } from "next/navigation";
import { workWeek } from "@/lib/dates";
import { text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";

export async function saveStats(form: FormData) {
  const supabase = await requireUser();
  const picked = text(form, "week");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(picked)) redirect("/stats?error=Pick+a+week.");
  const week = workWeek(picked).start;
  const count = (key: string) => {
    const raw = text(form, key).replaceAll(",", "");
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 100000) redirect(`/stats?week=${week}&error=Use+whole+numbers+only.`);
    return n;
  };
  const totals = { scanned: count("scanned"), claimed: count("claimed"), completed: count("completed"), expired: count("expired") };
  const rows = form.getAll("associate").map((id) => ({
    associate: String(id), assists: count(`assists_${id}`), packdowns: count(`packdowns_${id}`),
  }));
  const { error } = await supabase.rpc("save_week", {
    p_department: text(form, "department"), p_week: week, p_totals: totals, p_rows: rows,
  });
  if (error) redirect(`/stats?week=${week}&error=The+stats+did+not+save.+Try+again.`);
  await flash("Stats saved.");
  redirect(`/stats?week=${week}&saved=1`);
}
