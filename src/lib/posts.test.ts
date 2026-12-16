import { describe, expect, it } from "vitest";
import { byPost } from "./posts";

type Item = { id: string; side: "left" | "right" };
const items: Record<number, Item[]> = {
  2: [{ id: "a", side: "left" }, { id: "b", side: "right" }, { id: "c", side: "right" }],
  4: [{ id: "d", side: "left" }],
};

describe("byPost", () => {
  const posts = byPost([2, 4], (bay) => items[bay] ?? [], (_, item) => item.side === "right");
  const ids = posts.map((p) => p.map((x) => x.item.id));

  it("puts each bay's items on the post they belong to", () => {
    expect(ids[0]).toEqual(["a"]);
    expect(ids[2]).toEqual([]);
  });

  it("lines up everything on a shared post, from both bays", () => {
    expect(ids[1]).toEqual(["b", "c", "d"]);
    expect(posts[1].map((x) => x.bay)).toEqual([2, 2, 4]);
  });
});
