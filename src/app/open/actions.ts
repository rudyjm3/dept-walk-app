"use server";

import { redirect } from "next/navigation";
import { safePath, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/supabase/server";

export async function finishItem(form: FormData) {
  const supabase = await requireUser();
  const back = safePath(text(form, "back"), "/open");
  const { error } = await supabase.from("flags")
    .update({ fixed_at: new Date().toISOString(), fixed_by: text(form, "by") === "associate" ? "associate" : "me" })
    .eq("id", text(form, "id"));
  if (!error) await flash("Marked done.");
  redirect(error ? `${back}?error=${encodeURIComponent("Could not mark it done.")}` : back);
}
