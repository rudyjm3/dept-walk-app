import { aisleName } from "./desk";
import { byPlace } from "./bay-order";
import { addDays, shortDate } from "./dates";
import type { OpenItem } from "./open-items";
import { periodLabel, type Kind, type Rank } from "./sales";
import { formatSku } from "./sku";

/** A report is a list of pages; the preview and the PDF draw the same blocks. */
export type Row = { tags?: string[]; text: string; note?: string };
/** Rows about one place. `lead` is its bay number, printed in bold down the left. */
export type Entry = { lead?: string; rows: Row[] };
/** A number shown large, such as aisle assists, with where it ranks. */
export type Stat = { label: string; value: string; place: string };
/** `group` starts a new main section of the page, with its own title above the block. An empty heading is left out. */
export type Block = { group?: string; heading: string; entries: Entry[]; stats?: Stat[]; danger?: boolean; boxed?: boolean };
export type ReportPage = { name: string; title: string; subtitle: string;
  /** Which aisles are theirs and who helps, as a label and its value. */
  facts: { label: string; value: string }[]; blocks: Block[]; signOff: boolean };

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

const itemRow = (i: OpenItem) => ({ lead: i.where, tags: i.carried ? [i.carried, ...i.tags] : i.tags, text: i.place, ...(i.note && { note: i.note }) });
const plain = (...texts: string[]): Entry[] => texts.map((text) => ({ rows: [{ text }] }));

/** Open items bay by bay, lowest bay first, so the aisle can be worked from one end to the other. */
function toFixByBay(items: OpenItem[]) {
  return byLead(items.map(itemRow)).sort((a, b) => byPlace(a.lead!, b.lead!));
}

/** One entry per kind of problem, with every bay it was found in and their notes. */
function toFixByIssue(items: OpenItem[]): Entry[] {
  const groups = new Map<string, OpenItem[]>();
  for (const i of items) groups.set(i.what, [...(groups.get(i.what) ?? []), i]);
  return [...groups.values()].map((list) => {
    const places = [...new Set([...list].sort((a, b) => byPlace(a.where, b.where)).map((i) => (i.carried ? `${i.where} (${i.carried.replace("Open since", "since")})` : i.where)))].join(", ");
    // With several bays on the line, each note says which one it is about.
    const notes = list.filter((i) => i.note).sort((a, b) => byPlace(a.where, b.where))
      .map((i) => (list.length > 1 ? `${i.where}: ${i.note}` : i.note)).join("; ");
    const { tags, place } = list[0];
    return { rows: [{ tags, text: [place, places].filter(Boolean).join(": "), ...(notes && { note: notes }) }] };
  });
}

export const toFix = (items: OpenItem[], byBay: boolean) => (byBay ? toFixByBay(items) : toFixByIssue(items));

/** Up to `limit` things to help with: safety, then repeats, then the oldest. */
export function helpFirst(items: (OpenItem & { repeat: boolean })[], limit: number) {
  // Items arrive oldest first, and sorting keeps that order within each group.
  const weight = (i: OpenItem & { repeat: boolean }) => (i.safety ? 0 : i.repeat ? 1 : 2);
  return [...items].sort((a, b) => weight(a) - weight(b)).slice(0, limit);
}

function progress(a: ReportAisle) {
  const carried = a.items.filter((i) => i.carried).length;
  const repeats = a.items.filter((i) => i.repeat).length;
  return `${a.fixed} fixed, ${a.added} new, ${repeats} repeat still open${carried ? `, ${carried} still open from earlier weeks` : ""}`;
}

function mainBlocks(a: ReportAisle, byBay: boolean): Block[] {
  const safety = a.items.filter((i) => i.safety);
  const rest = a.items.filter((i) => !i.safety);
  const blocks: Block[] = [];
  if (safety.length) blocks.push({ heading: "Safety", entries: toFix(safety, byBay), danger: true });
  blocks.push({ heading: "To fix", entries: rest.length ? toFix(rest, byBay) : plain("Nothing open.") });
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
  blocks[0].group = `${aisleName(a.label)}: your main aisle`;
  return blocks;
}

function helpEntries(items: OpenItem[], byBay: boolean) {
  const entries = byLead(items.map(itemRow));
  return byBay ? entries.sort((a, b) => byPlace(a.lead!, b.lead!)) : entries;
}

function helpBlock(a: ReportAisle, limit: number, byBay: boolean): Block {
  const first = helpFirst(a.items, limit);
  const left = a.items.length - first.length;
  return {
    heading: aisleName(a.label),
    boxed: true,
    entries: [
      ...plain(a.main ? `Main: ${a.main.replace(/\.$/, "")}. Partner up with them.` : "No main owner yet."),
      ...(first.length ? helpEntries(first, byBay) : plain("Nothing open.")),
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
  /** Items bay by bay rather than by kind of problem. */
  byBay?: boolean;
}): ReportPage {
  const { person, week, numbers, byBay = false } = input;
  const pick = (ids: string[]) => input.aisles.filter((a) => ids.includes(a.id));
  const main = pick(input.mains);
  const support = pick(input.supports);
  const dates = `${shortDate(week)} to ${shortDate(addDays(week, 6))}`;
  // Numbers are for the week before the walk week.
  const numbersDates = `${shortDate(addDays(week, -7))} to ${shortDate(addDays(week, -1))}`;

  const mine = [["Aisle assist", rank(numbers, person.id, "assists")], ["SKU pack down logged", rank(numbers, person.id, "packdowns")]] as const;
  const blocks: Block[] = [{
    group: `Last week, ${numbersDates}`,
    heading: "",
    entries: mine.some(([, r]) => r) ? [] : plain("Nothing entered for last week."),
    stats: mine.flatMap(([label, r]) => (r ? [{ label, value: r.value.toLocaleString("en-US"), place: `${r.place} in the department` }] : [])),
  }];
  // With several main aisles, each line says which one it is about.
  if (main.length) blocks.push({
    group: "Progress during the week",
    heading: "",
    entries: plain(...main.map((a) => (main.length > 1 ? `${aisleName(a.label)}: ${progress(a)}` : progress(a)))),
  });
  blocks.push(...main.flatMap((a) => mainBlocks(a, byBay)));
  const help = support.map((a) => helpBlock(a, support.length > 1 ? 2 : 3, byBay));
  if (help.length) help[0].group = "Also help with";
  blocks.push(...help);

  const labels = (list: ReportAisle[]) => list.map((a) => a.label).join(", ");
  // One line per helper, with the aisles they help on.
  const helpers = new Map<string, string[]>();
  for (const a of main) for (const name of a.support) helpers.set(name, [...(helpers.get(name) ?? []), a.label]);
  const facts = [
    ...(main.length ? [{ label: main.length > 1 ? "Main aisles" : "Main aisle", value: labels(main) }] : []),
    ...(support.length ? [{ label: support.length > 1 ? "Support aisles" : "Support aisle", value: labels(support) }] : []),
    ...(helpers.size ? [{ label: "Your support", value: [...helpers].map(([name, on]) => (main.length > 1 ? `${name} (${on.join(", ")})` : name)).join(", ") }] : []),
  ];
  return {
    name: person.name,
    title: person.name,
    subtitle: `Department ${input.department} · ${dates}`,
    facts: facts.length ? facts : [{ label: "Aisles", value: "None assigned" }],
    blocks,
    signOff: true,
  };
}
