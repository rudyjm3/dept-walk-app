import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { noStock } from "./item-work";

type Row = Record<string, unknown>;

/** Just enough of the database for noStock: tables in memory, filtered by column or embedded column. */
function fake(tables: Record<string, Row[]>) {
  const at = (row: Row, path: string) => path.split(".").reduce<unknown>((v, k) => (v as Row)?.[k], row);
  const embed = (table: string, row: Row) => {
    if (table !== "walk_check_spots") return row;
    const check = tables.walk_checks.find((c) => c.id === row.walk_check_id)!;
    return { ...row, walk_checks: { ...check, walks: tables.walks.find((w) => w.id === check.walk_id) } };
  };
  let ids = 0;
  const from = (table: string) => {
    const tests: ((r: Row) => boolean)[] = [];
    let act: "select" | "update" | "delete" | "insert" = "select", value: Row = {}, one = false;
    const run = () => {
      const rows = (tables[table] ??= []);
      if (act === "insert") {
        const made = { id: `new${++ids}`, note: "", note_open: false, ...value };
        rows.push(made);
        return { data: made, error: null };
      }
      const hit = rows.filter((r) => tests.every((t) => t(embed(table, r))));
      if (act === "update") hit.forEach((r) => Object.assign(r, value));
      if (act === "delete") tables[table] = rows.filter((r) => !hit.includes(r));
      const data = hit.map((r) => embed(table, r));
      return { data: one ? (data[0] ?? null) : data, error: null };
    };
    const q = {
      select: () => q, order: () => q, limit: () => q,
      // A jsonb column is compared with its JSON text, as the real database does.
      eq: (k: string, v: unknown) => (tests.push((r) => { const got = at(r, k); return (Array.isArray(got) ? JSON.stringify(got) : got) === v; }), q),
      is: (k: string) => (tests.push((r) => at(r, k) == null), q),
      not: (k: string) => (tests.push((r) => at(r, k) != null), q),
      maybeSingle: () => ((one = true), q), single: () => q,
      update: (v: Row) => ((act = "update"), (value = v), q),
      insert: (v: Row) => ((act = "insert"), (value = v), q),
      delete: () => ((act = "delete"), q),
      upsert: (v: Row) => {
        const rows = tables[table];
        if (!rows.some((r) => r.walk_check_id === v.walk_check_id && r.spot_id === v.spot_id)) rows.push(v);
        return Promise.resolve({ error: null });
      },
      then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
    };
    return q;
  };
  return { client: { from } as unknown as SupabaseClient, tables };
}

const item = (id: string, place: string, fixed_at: string | null = null): Row =>
  ({ id, spot_id: "s", place, issues: ["Needs pack down"], sku: "", skus: [], fixed_at });
const walks = [{ id: "old", created_at: "2026-12-01T12:00:00Z" }, { id: "new", created_at: "2026-12-15T12:00:00Z" }];
const marked = (key: string, issues: string[]) => ({
  walks,
  walk_checks: walks.map((w) => ({ id: `c-${w.id}`, walk_id: w.id, check_key: key, status: "needs_work", note: "", note_open: false })),
  walk_check_spots: walks.map((w) => ({ walk_check_id: `c-${w.id}`, spot_id: "s", issues, carried: false })),
});

describe("noStock", () => {
  it("takes the open item's walk marks with it to Out of stock", async () => {
    const db = fake({ ...marked("needs_filling", []), flags: [item("done", "walk:needs_filling", "2026-12-08T12:00:00Z"), item("open", "walk:needs_filling")] });
    expect(await noStock(db.client, "open", "1008373179")).toHaveProperty("at");
    expect(db.tables.flags[1]).toMatchObject({ place: "walk:out_of_stock", issues: ["Out of stock"], sku: "1008373179" });
    const out = db.tables.walk_checks.find((c) => c.walk_id === "new" && c.check_key === "out_of_stock")!;
    expect(out.status).toBe("needs_work");
    expect(db.tables.walk_check_spots.map((m) => m.walk_check_id)).toEqual(["c-old", out.id]);
    expect(db.tables.walk_checks.find((c) => c.id === "c-new")?.status).toBe("ok");
  });
  it("leaves a finished clip strip item's marks as they were", async () => {
    const db = fake({ ...marked("clip_strips", ["Needs pack down"]), flags: [item("done", "walk:clip_strips", "2026-12-08T12:00:00Z"), item("open", "walk:clip_strips")] });
    await noStock(db.client, "open", "");
    expect(db.tables.walk_check_spots.map((m) => m.issues)).toEqual([["Needs pack down"], ["Out of stock"]]);
  });
  it("keeps the pack down while another found SKU still waits for it", async () => {
    const flag = { ...item("open", "shelf:s1:0"), issues: ["Needs pack down"] };
    const db = fake({ flags: [flag], onhands_changes: [{ flag_id: "open", sku: "1008373179", pack_down: true }, { flag_id: "open", sku: "123456", pack_down: true }] });
    await noStock(db.client, "open", "1008373179");
    expect(db.tables.flags[0].issues).toEqual(["Needs pack down", "Out of stock"]);
  });
});
