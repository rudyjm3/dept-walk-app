import { addDays, today, workWeek } from "@/lib/dates";
import { getDepartments } from "@/lib/department";
import { renderReport } from "@/lib/report-pdf";
import { loadReport } from "@/lib/report-data";
import { requireUser } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const supabase = await requireUser();
  const { current } = await getDepartments(supabase);
  const query = new URL(request.url).searchParams;
  const raw = query.get("week") ?? "";
  const week = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? workWeek(raw).start : addDays(workWeek(today()).start, -7);
  const pages = current ? await loadReport(supabase, current, week, query.get("who") ?? "all", query.get("bays") === "1") : [];
  if (!pages.length) return new Response("No associate to report on.", { status: 404 });
  // Only plain characters in the file name.
  const name = (pages.length === 1 ? pages[0].name : `Department ${current!.number}`).replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Report";
  return new Response(Buffer.from(await renderReport(pages, query.get("colors") === "1")), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="report.pdf"; filename*=UTF-8''${encodeURIComponent(`${name} ${week}.pdf`)}`,
      "Cache-Control": "no-store",
    },
  });
}
