import { getDepartments } from "@/lib/department";
import { countOpenItems } from "@/lib/open-items";
import { apiAccess } from "@/lib/supabase/api";

/** What the navigation bar shows: the open item count, whether there is a PIN to lock with, and whether sales numbers are on. */
export async function GET() {
  const access = await apiAccess();
  if (access.status !== 200) return Response.json({}, { status: access.status });
  const { supabase } = access;
  const [{ current }, { data: hasPin }] = await Promise.all([getDepartments(supabase), supabase.rpc("has_pin")]);
  const open = current ? await countOpenItems(supabase, current.id) : 0;
  return Response.json({ open, hasPin: !!hasPin, sales: current?.sales_on ?? true }, { headers: { "cache-control": "no-store" } });
}
