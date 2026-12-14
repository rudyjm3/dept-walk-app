import { addDays, shortDate } from "./dates";
import type { OpenItem } from "./open-items";
import { periodLabel, type Kind, type Rank } from "./sales";
import { formatSku } from "./sku";

/** A report is a list of pages; the preview and the PDF draw the same blocks. */
export type Row = { text: string; note?: string };
/** Rows about one place. `lead` is its bay number, printed in bold down the left. */
export type Entry = { lead?: string; rows: Row[] };
/** `group` starts a new main section of the page, with its own title above the block. */
export type Block = { group?: string; heading: string; entries: Entry[]; danger?: boolean; boxed?: boolean };
export type ReportPage = { name: string; title: string; subtitle: string; blocks: Block[]; signOff: boolean };

type Figures = { sales: number | null; comp: number | null; units: number | null; unit_comp: number | null };
export type SalesData = {
  kind: Kind; period_start: string; data_as_of: string;
  bays: (Figures & { rank: Rank; position: number; code: string })[];
  skus: (Figures & { rank: Rank; position: number; code: string; sku: string; description: string })[];
};
export type ReportAisle = {
  id: string; label: string; main: string; support: string[];
  items: (OpenItem & { repeat: boolean })[];
  fixed: number; added: number;
  sales: SalesData | null;
};
export type NumberRow = { associate_id: string; assists: number | null; packdowns: number | null };

export function ordinal(n: number) {
  const tail = n % 100;
  const suffix = tail >= 11 && tail <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** "1st of 7", among those with a number entered. Ties share a place. */
export function rank(rows: NumberRow[], id: string, key: "assists" | "packdowns") {
  const mine = rows.find((r) => r.associate_id === id)?.[key];
  if (mine === null || mine === undefined) return null;
  const all = rows.flatMap((r) => (r[key] === null ? [] : [r[key]]));
  return { value: mine, place: `${ordinal(1 + all.filter((v) => v > mine).length)} of ${all.length}` };
}

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("en-US")}`;
const figures = (f: Figures) => [
  f.sales === null ? null : `sales ${money(f.sales)}`,
  f.comp === null ? null : `comp ${f.comp > 0 ? "+" : ""}${money(f.comp)}`,
  f.units === null ? null : `${f.units.toLocaleString("en-US")} units`,
  f.unit_comp === null ? null : `unit comp ${signed(f.unit_comp)}`,
].filter(Boolean).join(", ");

/** Rows gathered under their lead, keeping the order the leads first appear in. */
function byLead(rows: (Row & { lead: string })[]): Entry[] {
  const groups = new Map<string, Row[]>();
  for (const { lead, ...row } of rows) groups.set(lead, [...(groups.get(lead) ?? []), row]);
  return [...groups].map(([lead, list]) => ({ lead, rows: list }));
}

const itemRow = (i: OpenItem, mark = "") => ({ lead: i.where, text: `${mark}${i.what}`, ...(i.note && { note: i.note }) });
const plain = (...texts: string[]): Entry[] => texts.map((text) => ({ rows: [{ text }] }));

/** Open items bay by bay, in bay order, so the aisle can be worked from one end to the other. */
export function toFix(items: OpenItem[]) {
  // Numbered bays sort first, then caps, then notes not tied to a bay.
  return byLead(items.map((i) => itemRow(i))).sort((a, b) => a.lead!.localeCompare(b.lead!, "en-US", { numeric: true }));
}

/** Up to `limit` things to help with: safety, then repeats, then the oldest. */
export function helpFirst(items: (OpenItem & { repeat: boolean })[], limit: number) {
  // Items arrive oldest first, and sorting keeps that order within each group.
  const weight = (i: OpenItem & { repeat: boolean }) => (i.safety ? 0 : i.repeat ? 1 : 2);
  return [...items].sort((a, b) => weight(a) - weight(b)).slice(0, limit);
}

function mainBlocks(a: ReportAisle): Block[] {
  const safety = a.items.filter((i) => i.safety);
  const rest = a.items.filter((i) => !i.safety);
  const repeats = a.items.filter((i) => i.repeat).length;
  const blocks: Block[] = [];
  if (safety.length) blocks.push({ heading: "Safety", entries: toFix(safety), danger: true });
  blocks.push({ heading: "To fix", entries: rest.length ? toFix(rest) : plain("Nothing open.") });
  blocks.push({ heading: "Progress during the week", entries: plain(`${a.fixed} fixed, ${a.added} new, ${repeats} repeat still open`) });
  const s = a.sales;
  if (s) {
    const ranks: Rank[] = ["top", "bottom"];
    const sorted = <T extends { position: number; rank: Rank }>(rows: T[], r: Rank) => rows.filter((x) => x.rank === r).sort((x, y) => x.position - y.position);
    const name = (r: Rank) => (r === "top" ? "Top" : "Bottom");
    const entry = (lead: string, text: string, f: Figures): Entry => ({ lead, rows: [{ text, note: figures(f) }] });
    blocks.push({
      heading: `Sales, ${periodLabel(s.kind, s.period_start)} (as of ${shortDate(s.data_as_of)})`,
      entries: [
        ...ranks.flatMap((r) => sorted(s.bays, r).map((b) => entry(b.code, `${name(r)} bay`, b))),
        ...ranks.flatMap((r) => sorted(s.skus, r).map((k) => entry(k.code, `${name(r)} SKU ${formatSku(k.sku)} ${k.description}`, k))),
      ],
    });
  }
  blocks[0].group = `Aisle ${a.label}: your main aisle`;
  return blocks;
}

function helpBlock(a: ReportAisle, limit: number): Block {
  const first = helpFirst(a.items, limit);
  const left = a.items.length - first.length;
  return {
    heading: `Aisle ${a.label}`,
    boxed: true,
    entries: [
      ...plain(a.main ? `Main: ${a.main.replace(/\.$/, "")}. Partner up with them.` : "No main owner yet."),
      ...(first.length ? byLead(first.map((i) => itemRow(i, i.safety ? "SAFETY: " : ""))) : plain("Nothing open.")),
      ...(left > 0 ? plain(`${left} more open.`) : []),
    ],
  };
}

export function buildPage(input: {
  person: { id: string; name: string };
  department: string;
  week: string;
  aisles: ReportAisle[];
  mains: string[];
  supports: string[];
  numbers: NumberRow[];
}): ReportPage {
  const { person, week, numbers } = input;
  const pick = (ids: string[]) => input.aisles.filter((a) => ids.includes(a.id));
  const main = pick(input.mains);
  const support = pick(input.supports);
  const dates = `${shortDate(week)} to ${shortDate(addDays(week, 6))}`;

  const blocks: Block[] = main.flatMap(mainBlocks);
  const mine = [["Assists", rank(numbers, person.id, "assists")], ["SKUs packed down", rank(numbers, person.id, "packdowns")]] as const;
  blocks.push({
    group: "Your numbers",
    heading: dates,
    entries: plain(...(mine.some(([, r]) => r)
      ? mine.flatMap(([label, r]) => (r ? [`${label}: ${r.value} (${r.place} in the department)`] : []))
      : ["Nothing entered for that week."])),
  });
  const help = support.map((a) => helpBlock(a, support.length > 1 ? 2 : 3));
  if (help.length) help[0].group = "Also help with";
  blocks.push(...help);

  const owns = [
    main.length ? `Main: aisle ${main.map((a) => a.label).join(", ")}` : "",
    support.length ? `Support: aisle ${support.map((a) => a.label).join(", ")}` : "",
  ].filter(Boolean).join(" · ") || "No aisles assigned";
  const helpers = main.filter((a) => a.support.length).map((a) => `Support on ${a.label}: ${a.support.join(", ")}`);
  return {
    name: person.name,
    title: `${person.name}, department ${input.department}`,
    subtitle: [owns, ...helpers, dates].join(" · "),
    blocks,
    signOff: true,
  };
}
