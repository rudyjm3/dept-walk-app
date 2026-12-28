import { Link } from "@/components/Link";

/** Choices along the bottom edge of a page's navy header. */
export function Tabs({ label, tabs }: { label: string; tabs: { href: string; label: string; sub?: string; on: boolean }[] }) {
  return (
    <nav aria-label={label} className="tabs">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} scroll={false} aria-current={t.on ? "page" : undefined}
          className={`flex min-h-14 flex-1 flex-col items-center justify-center whitespace-nowrap border-b-[3px] px-3 text-center font-semibold leading-snug ${t.on ? "border-brand" : "border-transparent text-muted"}`}>
          {t.label}{t.sub && <span className="text-sm font-medium">{t.sub}</span>}
        </Link>
      ))}
    </nav>
  );
}
