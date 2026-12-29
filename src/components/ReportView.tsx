import { Fragment } from "react";
import { Tags } from "@/components/Tags";
import { progressText, type Block, type ReportPage } from "@/lib/report";

/** One associate's report on screen, laid out like the PDF. */
export function ReportView({ page, colors }: { page: ReportPage; colors: boolean }) {
  return (
    <article className="card !gap-3">
      <div>
        <h2 className="!text-2xl leading-tight">{page.title}</h2>
        <p className="muted">{page.subtitle}</p>
      </div>
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 border-y border-line py-2.5">
        {page.facts.map((f) => (
          <Fragment key={f.label}>
            <dt className="text-sm text-muted">{f.label}</dt>
            <dd className="text-lg font-bold leading-snug">{f.value}</dd>
          </Fragment>
        ))}
      </dl>
      {page.blocks.map((b, i) => (
        <div key={i} className="flex flex-col gap-2">
          {b.group && <h3 className="mt-3 border-b-2 border-brand pb-1 text-lg font-bold text-brand">{b.group}</h3>}
          <Section block={b} colors={colors} />
        </div>
      ))}
      <p className="muted border-t border-line pt-2">Sign-off: daily responsibilities, reviewed with, date</p>
    </article>
  );
}

function Section({ block: b, colors }: { block: Block; colors: boolean }) {
  if (b.stats?.length) {
    return (
      <dl className="grid grid-cols-2 gap-3">
        {b.stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse justify-end rounded bg-ground p-3.5">
            <dt className="mt-1 text-[15px] font-bold leading-tight">{s.label}<span className="mt-0.5 block text-sm font-normal text-muted">{s.place}</span></dt>
            <dd className="font-display text-5xl font-bold leading-none tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
    );
  }
  if (b.progress) {
    return (
      <div className="flex flex-col gap-3">
        {b.progress.map((p, i) => (
          <div key={i} className="flex flex-col gap-2.5 rounded bg-ground p-3.5">
            {p.label && <h4 className="font-bold leading-none">{p.label}</h4>}
            <p className="font-display text-[28px] font-bold leading-none tabular-nums">{progressText(p)}</p>
            {p.total > 0 && (
              // A part for each item while they are wide enough to tell apart, then one plain bar.
              <span aria-hidden className={`flex h-2.5 ${p.total > 20 ? "bg-edge" : "gap-[3px]"}`}>
                {p.total > 20 ? <span className="bg-ink" style={{ width: `${(100 * p.done) / p.total}%` }} />
                  : Array.from({ length: p.total }, (_, n) => <span key={n} className={`flex-1 ${n < p.done ? "bg-ink" : "bg-edge"}`} />)}
              </span>
            )}
            <p className="text-[15px] leading-snug">{p.note}</p>
          </div>
        ))}
      </div>
    );
  }
  return (
    <section className={`overflow-hidden rounded-lg border ${b.boxed ? "border-muted" : "border-line"} ${b.danger ? "text-danger" : ""}`}>
      {b.heading && <h4 className={`border-l-4 px-2.5 py-1.5 font-bold ${b.danger ? "border-danger bg-danger-soft" : "border-brand bg-ground"}`}>{b.heading}</h4>}
      <div className="divide-y divide-line px-2.5">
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
                  {r.note && <p className={b.danger ? "" : "text-muted"}>{r.note}</p>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
