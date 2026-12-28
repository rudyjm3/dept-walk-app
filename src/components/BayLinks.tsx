import { Link } from "@/components/Link";
import type { Neighbor } from "@/lib/bay-neighbors";

const link = "inline-flex min-h-11 items-center gap-0.5 text-lg font-semibold text-brand underline underline-offset-4";
const none = "inline-flex min-h-11 items-center gap-0.5 text-lg font-semibold text-[#c6d5e4]";

/** Plain links to the bay (or aisle) before and after this one, beside the page's title. */
export function BayLinks({ prev, next, base = "/bays", label = "Neighbouring bays" }: { prev: Neighbor | null; next: Neighbor | null; base?: string; label?: string }) {
  return (
    <nav aria-label={label} className="flex items-center gap-4">
      {prev
        ? <Link href={`${base}/${prev.id}`} className={link} aria-label={`Previous: ${prev.code}`}><span aria-hidden>‹</span> {prev.code}</Link>
        : <span className={none}><span aria-hidden>‹</span> Start</span>}
      {next
        ? <Link href={`${base}/${next.id}`} className={link} aria-label={`Next: ${next.code}`}>{next.code} <span aria-hidden>›</span></Link>
        : <span className={none}>End <span aria-hidden>›</span></span>}
    </nav>
  );
}
