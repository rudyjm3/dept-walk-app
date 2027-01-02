import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Department = {
  id: string; number: string; name: string;
  /** Top and bottom numbers and the sales review are used here. */
  sales_on: boolean;
};
export const DEPARTMENT_COOKIE = "dept";

/** All departments, plus the one picked last time. */
export async function getDepartments(supabase: SupabaseClient) {
  const { data, error } = await supabase.from("departments").select("*").order("number");
  if (error) throw new Error(error.message);
  // On unless switched off, which also covers a database that does not have the column yet.
  const list = ((data ?? []) as Department[]).map((d) => ({ ...d, sales_on: d.sales_on !== false }));
  const saved = (await cookies()).get(DEPARTMENT_COOKIE)?.value;
  return { list, current: list.find((d) => d.id === saved) ?? list[0] ?? null };
}
