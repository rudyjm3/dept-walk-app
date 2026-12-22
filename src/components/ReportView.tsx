import { Fragment } from "react";
import { Tags } from "@/components/Tags";
import type { Block, ReportPage } from "@/lib/report";

/** One associate's report on screen, laid out like the PDF. */
export function ReportView({ page, colors }: { page: ReportPage; colors: boolean }) {
  return (
    <article className="card !gap-3">
      <div>
        <h2 className="!text-2xl leading-tight">{page.title}</h2>
        <p className="muted">{page.subtitle}</p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 border-y border-[#d9ddd6] py-2.5">
        {page.facts.map((f) => (
          <Fragment key={f.label}>
            <dt className="text-sm text-[#4f5b66]">{f.label}</dt>
            <dd className="text-lg font-bold leading-snug">{f.value}</dd>
          </Fragment>
        ))}
      </dl>
      {page.blocks.map((b, i) => (
        <div key={i} className="flex flex-col gap-2">
          {b.group && <h3 className="mt-3 border-b-2 border-[#0f5f52] pb-1 text-lg font-bold text-[#0f5f52]">{b.group}</h3>}
          <Section block={b} colors={colors} />
        </div>
      ))}
      <p className="muted border-t border-[#d9ddd6] pt-2">Sign-off: daily responsibilities, reviewed with, date</p>
    </article>
  );
}

function Section({ block: b, colors }: { block: Block; colors: boolean }) {
  return (
    <section className={`overflow-hidden rounded-lg border ${b.boxed ? "border-[#4f5b66]" : "border-[#d9ddd6]"} ${b.danger ? "text-[#b91c1c]" : ""}`}>
      <h4 className={`border-l-4 px-2.5 py-1.5 font-bold ${b.danger ? "border-[#b91c1c] bg-[#fbe8e8]" : "border-[#0f5f52] bg-[#e8ede6]"}`}>{b.heading}</h4>
      {!!b.stats?.length && (
        <dl className="grid grid-cols-2 divide-x divide-[#d9ddd6]">
          {b.stats.map((s) => (
            <div key={s.label} className="flex flex-col justify-between px-2.5 py-3">
              <dt className="text-sm font-bold">{s.label}</dt>
              <dd>
                <span className="block text-3xl font-bold leading-tight tabular-nums">{s.value}</span>
                <span className="text-sm text-[#4f5b66]">{s.place}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="divide-y divide-[#d9ddd6] px-2.5">
        {b.entries.map((e, i) => (
          <div key={i} className="flex gap-2 py-2 text-sm">
            {e.lead && <strong className="w-16 shrink-0 font-bold">{e.lead}:</strong>}
            <div className="flex min-w-0 flex-col gap-1.5">
              {e.rows.map((r, n) => (
                <div key={n}>
                  <p className={r.tags ? "flex flex-wrap items-center gap-1.5" : ""}>
                    {r.tags && <Tags tags={r.tags} plain={!colors} />}
                    {r.text && <span>{r.text}</span>}
                  </p>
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
