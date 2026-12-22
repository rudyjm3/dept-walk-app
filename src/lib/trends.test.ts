import { describe, expect, it } from "vitest";
import { repeatIssues, type TrendWalk } from "./trends";

const walk = (status: string): TrendWalk => ({
  walked_on: "2026-12-15",
  aisles: { label: "12" },
  walk_checks: [{ check_key: "stock", status, walk_check_spots: [] }],
});

describe("repeatIssues", () => {
  it("counts blank answers as no problem and leaves N/A out", () => {
    const walks = [walk("needs_work"), walk("not_checked"), walk("ok"), walk("na")];
    const [stock] = repeatIssues(walks, { from: "2026-12-14", to: "2026-12-20" }, { from: "2026-12-07", to: "2026-12-13" });
    expect(stock).toMatchObject({ needs: 1, walks: 3, rate: 33, change: null });
  });
});
