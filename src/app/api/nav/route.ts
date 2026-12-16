import { getDepartments } from "@/lib/department";
import { loadOpenItems } from "@/lib/open-items";
import { apiAccess } from "@/lib/supabase/api";

/** What the navigation bar shows: the open item count, and whether there is a PIN to lock with. */
export async function GET() {
  const access = await apiAccess();
  if (access.status !== 200) return Response.json({}, { status: access.status });
  const { supabase } = access;
  const [{ current }, { data: hasPin }] = await Promise.all([getDepartments(supabase), supabase.rpc("has_pin")]);
  const open = current ? (await loadOpenItems(supabase, { department: current.id })).length : 0;
  return Response.json({ open, hasPin: !!hasPin }, { headers: { "cache-control": "no-store" } });
}
