import { Link } from "@/components/Link";

/** A step up from a sub-page. Home is on the navigation bar, so it gets no link here. */
export function Back({ href = "/", label = "Home" }: { href?: string; label?: string }) {
  if (href === "/") return null;
  return <Link href={href} className="inline-flex min-h-11 items-center self-start text-[15px] font-semibold text-brand">← {label}</Link>;
}
