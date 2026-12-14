import type { Block, ReportPage } from "@/lib/report";

/** One associate's report on screen, laid out like the PDF. */
export function ReportView({ page }: { page: ReportPage }) {
  return (
    <article className="card !gap-3">
      <div>
        <h2 className="!text-xl">{page.title}</h2>
        <p className="muted">{page.subtitle}</p>
      </div>
      {page.blocks.map((b, i) => (
        <div key={i} className="flex flex-col gap-2">
          {b.group && <h3 className="mt-3 border-b-2 border-[#0f5f52] pb-1 text-lg font-bold text-[#0f5f52]">{b.group}</h3>}
          <Section block={b} />
        </div>
      ))}
      <p className="muted border-t border-[#d9ddd6] pt-2">Sign-off: daily responsibilities, reviewed with, date</p>
    </article>
  );
}

function Section({ block: b }: { block: Block }) {
  return (
    <section className={`overflow-hidden rounded-lg border ${b.boxed ? "border-[#4f5b66]" : "border-[#d9ddd6]"} ${b.danger ? "text-[#b91c1c]" : ""}`}>
      <h4 className={`border-l-4 px-2.5 py-1.5 font-bold ${b.danger ? "border-[#b91c1c] bg-[#fbe8e8]" : "border-[#0f5f52] bg-[#e8ede6]"}`}>{b.heading}</h4>
      <div className="divide-y divide-[#d9ddd6] px-2.5">
        {b.entries.map((e, i) => (
          <div key={i} className="flex gap-2 py-2 text-sm">
            {e.lead && <strong className="w-16 shrink-0 font-bold">{e.lead}:</strong>}
            <div className="flex min-w-0 flex-col gap-1.5">
              {e.rows.map((r, n) => (
                <div key={n}>
                  <p>{r.text}</p>
                  {r.note && <p className={b.danger ? "" : "text-[#4f5b66]"}>{r.note}</p>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
