"use client";

import { Link } from "@/components/Link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { lockNow } from "@/app/actions";
import { SAVED_EVENT } from "@/components/Toast";

const ICONS = {
  home: "M3 11l9-8 9 8M5 10v10h14V10",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  open: "M12 3l10 18H2zM12 10v5M12 18h.01",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
};

const WALK = [
  ["Start aisle walk", "/walk"],
  ["Bear tag audit", "/audit"],
  ["Sales review", "/sales"],
  ["Quarterly review", "/quarter"],
  ["Enter weekly stats", "/stats"],
];

const MENU = [
  { title: "Reports and stats", links: [
    ["Associate stats", "/stats"],
    ["Associate report", "/report"],
    ["Department results", "/results"],
  ] },
  { title: "Settings", links: [
    ["Associates and aisle assignments", "/setup/associates"],
    ["Aisles and bays", "/setup/aisles"],
    ["Wing stack and clip strip types", "/setup/wing-types"],
    ["Departments", "/setup"],
    ["Sales numbers", "/setup/sales"],
    ["Sign-in and PIN", "/settings"],
  ] },
];

/** Screens used before signing in or without signal have no navigation. */
const HIDDEN = ["/login", "/unlock", "/offline", "/setup/associates/qr"];
/** Walking an aisle has its own buttons along the bottom. */
const WALKING = /^\/walk\/[^/]+$|^\/walks\/[^/]+\/edit$/;

const within = (path: string, roots: string[]) => roots.some((r) => path === r || path.startsWith(`${r}/`));

function Icon({ name, size = 24 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

function Links({ links, onPick }: { links: string[][]; onPick: (href: string) => void }) {
  return (
    <ul className="flex-none overflow-hidden rounded-xl bg-white">
      {links.map(([label, href]) => (
        <li key={href} className="border-b border-line last:border-b-0">
          <Link href={href} onClick={() => onPick(href)} className="flex min-h-[54px] items-center justify-between gap-2 px-3.5 text-[17px] font-semibold">
            {label}<span aria-hidden className="text-muted">›</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function NavBar() {
  const path = usePathname();
  // Associates have their own navigation under /my.
  const hidden = HIDDEN.includes(path) || within(path, ["/my"]) || WALKING.test(path);
  // Tied to the page it was opened on, so going back or forward closes it.
  const [panel, setPanel] = useState<{ name: "walk" | "menu"; path: string } | null>(null);
  // Dropped once the next page arrives, so it does not reopen on a later visit to this one.
  if (panel && panel.path !== path) setPanel(null);
  const shown = panel?.path === path ? panel.name : null;
  const [info, setInfo] = useState({ open: 0, hasPin: false, sales: true });

  useEffect(() => {
    if (hidden) return;
    // Only the newest reply counts, so a slow earlier one cannot put an old count back.
    let latest = 0;
    const load = () => {
      const mine = ++latest;
      fetch("/api/nav")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => { if (data && mine === latest) setInfo(data); })
        .catch(() => {});
    };
    load();
    // Saving or switching department on the same screen can change the count.
    window.addEventListener(SAVED_EVENT, load);
    return () => { latest++; window.removeEventListener(SAVED_EVENT, load); };
  }, [path, hidden]);

  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPanel(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown]);

  if (hidden) return null;

  const close = () => setPanel(null);
  // Moving to another page closes the panel by itself once that page is ready.
  const pick = (href: string) => { if (href === path) close(); };
  const toggle = (name: "walk" | "menu") => setPanel(shown === name ? null : { name, path });
  const tone = (active: boolean) => (active ? "border-brand text-brand" : "border-transparent text-muted");
  const tab = "press relative flex min-h-[70px] cursor-pointer flex-col items-center justify-center gap-0.5 border-t-[3px] text-[13px] font-semibold";
  const item = (label: string, href: string, icon: keyof typeof ICONS, active: boolean, badge = 0) => (
    <Link href={href} onClick={() => pick(href)} aria-current={!shown && active ? "page" : undefined} className={`${tab} ${tone(!shown && active)}`}>
      <Icon name={icon} />{label}
      {badge > 0 && (
        <span className="absolute left-1/2 top-1 ml-1.5 min-w-5 rounded-full bg-danger px-1 text-center text-xs font-bold leading-5 text-white">{badge}</span>
      )}
    </Link>
  );
  const closeButton = (label: string) => (
    <button type="button" aria-label={label} onClick={close} className="flex size-11 cursor-pointer items-center justify-center">
      <Icon name="close" />
    </button>
  );

  return (
    <>
      {/* Keeps the end of each page clear of the bar. */}
      <div aria-hidden className="h-28" />
      {shown === "walk" && (
        <div className="fixed inset-0 z-30 flex flex-col justify-end bg-ink/50" onClick={close}>
          <div role="dialog" aria-label="Walk and check" onClick={(e) => e.stopPropagation()}
            className="mx-auto flex max-h-full w-full max-w-xl flex-col gap-2 overflow-y-auto rounded-t-2xl bg-ground px-4 pb-28 pt-3">
            <div className="flex items-center justify-between">
              <h2 className="!text-lg">Walk and check</h2>
              {closeButton("Close")}
            </div>
            <Links links={WALK.filter(([, href]) => info.sales || href !== "/sales")} onPick={pick} />
          </div>
        </div>
      )}
      {shown === "menu" && (
        <div role="dialog" aria-label="Menu" className="fixed inset-0 z-40 overflow-y-auto bg-ground">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 pb-6">
            <div className="band !flex-row items-center justify-between">
              <h2 className="!text-[32px]">Menu</h2>
              {closeButton("Close menu")}
            </div>
            {MENU.map((group) => (
              <section key={group.title} className="flex flex-col gap-1.5 pt-2">
                <h3 className="font-display text-[22px] font-bold">{group.title}</h3>
                <Links links={group.links} onPick={pick} />
              </section>
            ))}
            {info.hasPin && <form action={lockNow}><button className="btn-light mt-2 w-full">Lock app</button></form>}
          </div>
        </div>
      )}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {item("Home", "/", "home", path === "/")}
          {item("Map", "/map", "map", within(path, ["/map", "/aisles", "/bays", "/fixtures"]))}
          <button type="button" aria-expanded={shown === "walk"} onClick={() => toggle("walk")} className={`${tab} turn !justify-end border-transparent pb-2.5 !font-bold text-brand`}>
            <span className="absolute -top-7 flex size-[66px] items-center justify-center rounded-full border-4 border-white bg-brand text-white">
              <Icon name="plus" size={30} />
            </span>
            Walk
          </button>
          {item("Open items", "/open", "open", path === "/open", info.open)}
          <button type="button" aria-expanded={shown === "menu"} onClick={() => toggle("menu")} className={`${tab} ${tone(shown === "menu")}`}>
            <Icon name="menu" />Menu
          </button>
        </div>
      </nav>
    </>
  );
}
