import { describe, expect, it } from "vitest";
import { bayNeighbors } from "./bay-neighbors";

const spot = (id: string, kind: "bay" | "end_cap" | "side_cap", num: number, other_department = "") => ({ id, kind, num, other_department });
const aisle = [
  spot("sc", "side_cap", 1), spot("b3", "bay", 3), spot("ec2", "end_cap", 2), spot("b1", "bay", 1),
  spot("b2", "bay", 2), spot("ec1", "end_cap", 1),
];
const codes = (id: string, spots = aisle) => {
  const n = bayNeighbors("10", spots, id);
  return [n.prev?.code ?? null, n.next?.code ?? null];
};

describe("bayNeighbors", () => {
  it("goes between bays in order", () => expect(codes("b2")).toEqual(["10-001", "10-003"]));
  it("goes from the first bay back to the first end cap", () => expect(codes("b1")).toEqual(["10-EC1", "10-002"]));
  it("goes from the last bay on to the last end cap", () => expect(codes("b3")).toEqual(["10-002", "10-EC2"]));
  it("has nothing beyond the end caps", () => {
    expect(codes("ec1")).toEqual([null, "10-001"]);
    expect(codes("ec2")).toEqual(["10-003", null]);
  });
  it("skips another department's bays", () => {
    const shared = [spot("b1", "bay", 1, "Millwork"), spot("b2", "bay", 2), spot("b3", "bay", 3, "Millwork"), spot("b4", "bay", 4)];
    expect(codes("b2", shared)).toEqual([null, "10-004"]);
    expect(codes("b4", shared)).toEqual(["10-002", null]);
  });
  it("gives a side cap no neighbours", () => expect(codes("sc")).toEqual([null, null]));
  it("keeps the two end caps beside a walk-through in the order", () => {
    const four = [spot("ec1", "end_cap", 1), spot("ec2", "end_cap", 2), spot("ec3", "end_cap", 3), spot("ec4", "end_cap", 4),
      spot("b1", "bay", 1), spot("b2", "bay", 2), spot("b3", "bay", 3), spot("b4", "bay", 4)];
    const at = (id: string) => { const n = bayNeighbors("10", four, id, 2); return [n.prev?.code ?? null, n.next?.code ?? null]; };
    expect(at("b2")).toEqual(["10-001", "10-EC2"]);
    expect(at("ec2")).toEqual(["10-002", "10-EC3"]);
    expect(at("ec3")).toEqual(["10-EC2", "10-003"]);
    expect(at("b4")).toEqual(["10-003", "10-EC4"]);
    expect(at("b1")).toEqual(["10-EC1", "10-002"]);
  });
  it("keeps the other end caps in place when an outer one is another department's", () => {
    const four = [spot("ec1", "end_cap", 1, "Millwork"), spot("ec2", "end_cap", 2), spot("ec3", "end_cap", 3), spot("ec4", "end_cap", 4),
      spot("b1", "bay", 1), spot("b2", "bay", 2), spot("b3", "bay", 3), spot("b4", "bay", 4)];
    const at = (id: string) => { const n = bayNeighbors("10", four, id, 2); return [n.prev?.code ?? null, n.next?.code ?? null]; };
    expect(at("b1")).toEqual([null, "10-002"]);
    expect(at("b2")).toEqual(["10-001", "10-EC2"]);
    expect(at("ec3")).toEqual(["10-EC2", "10-003"]);
  });
});
