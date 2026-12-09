import { describe, expect, it } from "vitest";

import { byCountDesc } from "@/lib/api/consultation-metrics-order";

describe("byCountDesc", () => {
  it("orders highest first and keeps option order on ties", () => {
    const counts = new Map([
      ["a", 1],
      ["b", 3],
      ["c", 1],
    ]);
    expect(byCountDesc(["a", "b", "c"], counts)).toEqual([
      { key: "b", count: 3 },
      { key: "a", count: 1 },
      { key: "c", count: 1 },
    ]);
  });

  it("skips values with no count", () => {
    expect(byCountDesc(["a", "b"], new Map([["b", 2]]))).toEqual([
      { key: "b", count: 2 },
    ]);
  });
});
