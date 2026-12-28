"use server";

import { fail, safePath, text } from "@/lib/form";
import { flash } from "@/lib/flash";
import { reopen } from "@/lib/item-work";
import { stay } from "@/lib/stay";
import { requireUser } from "@/lib/supabase/server";

/** Undo on a completed list, which redraws the page. */
export async function reopenItem(form: FormData) {
  const supabase = await requireUser();
  const back = safePath(text(form, "back"), "/open");
  const problem = await reopen(supabase, text(form, "id"));
  if (problem) fail(back, problem);
  await flash("Back on the open list.");
  await stay(back);
}
