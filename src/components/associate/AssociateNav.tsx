"use client";

import { usePathname } from "next/navigation";
import { Link } from "@/components/Link";

const TABS = [["Home", "/my"], ["My list", "/my/list"], ["Map", "/my/map"], ["Top/Bottom", "/my/sales"], ["Numbers", "/my/numbers"]];

export function AssociateNav() {
  const path = usePathname();
  if (path === "/my/pin") return null;
  return (
    <nav aria-label="Main" className="sticky bottom-0 z-40 mt-auto grid grid-cols-5 border-t border-line bg-white text-center text-[14px] font-semibold print:hidden">
      {TABS.map(([label, href]) => {
        const on = href === "/my" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined}
            className={`border-t-[3px] py-4 ${on ? "border-brand text-brand" : "border-transparent text-muted"}`}>{label}</Link>
        );
      })}
    </nav>
  );
}
