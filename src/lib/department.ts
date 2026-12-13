import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Department = { id: string; number: string; name: string };
export const DEPARTMENT_COOKIE = "dept";

/** All departments, plus the one picked last time. */
export async function getDepartments(supabase: SupabaseClient) {
  const { data, error } = await supabase.from("departments").select("id, number, name").order("number");
  if (error) throw new Error(error.message);
  const list = (data ?? []) as Department[];
  const saved = (await cookies()).get(DEPARTMENT_COOKIE)?.value;
  return { list, current: list.find((d) => d.id === saved) ?? list[0] ?? null };
}
