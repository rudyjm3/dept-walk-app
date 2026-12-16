import Link from "next/link";

/** A step up from a sub-page. Home is on the navigation bar, so it gets no link here. */
export function Back({ href = "/", label = "Home" }: { href?: string; label?: string }) {
  if (href === "/") return null;
  return <Link href={href} className="text-sm font-semibold text-[#0f5f52]">← {label}</Link>;
}
