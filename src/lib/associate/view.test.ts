import { describe, expect, it } from "vitest";
import { myAisles, type Data } from "./view";

const aisle = (id: string, label: string, role: "main" | "support") =>
  ({ id, label, role, department: { number: "25", name: "Hardware" }, main: "Sam Sample", supports: [] });

const flag = (id: string, aisleId: string, num: number, more: Partial<Data["flags"][number]> = {}): Data["flags"][number] => ({
  id, place: "shelf:s1:0", issues: ["Needs pack down"], note: "", created_at: new Date().toISOString(),
  fixed_at: null, fixed_by: null, fixed_by_associate: null, by_name: null,
  spots: { id: `spot-${num}`, kind: "bay", num, active: true, aisles: { id: aisleId, label: aisleId === "a" ? "13" : "9" } },
  ...more,
});

const data = (flags: Data["flags"]): Data => ({
  me: { id: "me", name: "Alex Test", ldap: "axt1234", temporary: false, own: false },
  aisles: [aisle("b", "9", "support"), aisle("a", "13", "main")],
  flags, strips: [], stacks: [], walks: [],
});

describe("myAisles", () => {
  it("puts the main aisle first, and lists safety first then bay order", () => {
    const [main, help] = myAisles(data([
      flag("1", "a", 9), flag("2", "a", 2), flag("3", "a", 12, { issues: ["Safety issue"] }), flag("4", "b", 1),
    ]));
    expect(main.label).toBe("13");
    expect(main.items.map((i) => i.key)).toEqual(["3", "2", "1"]);
    expect(help.items.map((i) => i.key)).toEqual(["4"]);
  });

  it("keeps done items in place, counted apart, and only your own can be undone", () => {
    const at = new Date().toISOString();
    const [main] = myAisles(data([
      flag("1", "a", 3, { fixed_at: at, fixed_by: "associate", fixed_by_associate: "me", by_name: "Alex Test" }),
      flag("2", "a", 5),
      flag("3", "a", 7, { fixed_at: at, fixed_by: "me" }),
    ]));
    expect([main.open, main.done]).toEqual([1, 2]);
    expect(main.items.map((i) => i.done && [i.done.by, i.done.mine])).toEqual([["Alex Test", true], undefined, ["your supervisor", false]]);
  });

  it("keeps the associate's name on an approved count, with no undo", () => {
    const change = { id: "c", sku: "1010123456", was: 10, became: 5, note: "", status: "ok" as const, back_to: null, back_note: "", created_at: new Date().toISOString() };
    const [main] = myAisles(data([flag("1", "a", 1, {
      issues: ["Out of stock"], fixed_at: new Date().toISOString(), fixed_by: "associate",
      fixed_by_associate: "me", by_name: "Alex Test", onhands_changes: [change],
    })]));
    expect(main.items[0].done).toMatchObject({ by: "Alex Test, approved by your supervisor", mine: false });
  });

  it("says when more of an out of stock item is due", () => {
    const [main] = myAisles(data([flag("1", "a", 1, { issues: ["Out of stock"], stock_no_due: true, stock_comment: "called it in" })]));
    expect(main.items[0].out).toBe(true);
    expect(main.items[0].note).toBe("No due date for more · “called it in”");
  });
});
