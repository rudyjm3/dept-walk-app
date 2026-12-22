import Link from "next/link";
import type { Neighbor } from "@/lib/bay-neighbors";

const link = "inline-flex min-h-11 items-center gap-0.5 text-xl font-semibold text-[#0f5f52] underline underline-offset-4";
const none = "inline-flex min-h-11 items-center gap-0.5 text-xl font-semibold text-[#4f5b66]";

/** Plain links to the bay before and after this one, beside the bay's title. */
export function BayLinks({ prev, next }: { prev: Neighbor | null; next: Neighbor | null }) {
  return (
    <nav aria-label="Neighbouring bays" className="flex items-center gap-4">
      {prev
        ? <Link href={`/bays/${prev.id}`} className={link} aria-label={`Previous: ${prev.code}`}><span aria-hidden>‹</span> {prev.code}</Link>
        : <span className={none}><span aria-hidden>‹</span> Start</span>}
      {next
        ? <Link href={`/bays/${next.id}`} className={link} aria-label={`Next: ${next.code}`}>{next.code} <span aria-hidden>›</span></Link>
        : <span className={none}>End <span aria-hidden>›</span></span>}
    </nav>
  );
}
