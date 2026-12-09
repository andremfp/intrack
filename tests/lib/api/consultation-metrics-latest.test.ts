import { describe, expect, it } from "vitest";

import { latestPerNoc } from "@/lib/api/consultation-metrics-latest";

type Row = {
  id: string;
  process_number: number | null;
  date: string | null;
  created_at: string | null;
};

const row = (
  id: string,
  process_number: number | null,
  date: string | null,
  created_at: string | null = "2024-01-01T00:00:00Z"
): Row => ({ id, process_number, date, created_at });

describe("latestPerNoc", () => {
  it("returns an empty array for empty input", () => {
    expect(latestPerNoc([])).toEqual([]);
  });

  it("keeps a single consultation per NOC untouched", () => {
    const rows = [row("a", 1, "2024-01-01"), row("b", 2, "2024-01-02")];
    expect(latestPerNoc(rows)).toEqual(rows);
  });

  it("keeps only the consultation with the greatest date per NOC", () => {
    const result = latestPerNoc([
      row("old", 1, "2024-01-01"),
      row("new", 1, "2024-03-01"),
      row("mid", 1, "2024-02-01"),
    ]);
    expect(result.map((r) => r.id)).toEqual(["new"]);
  });

  it("does not depend on the input order", () => {
    const result = latestPerNoc([
      row("new", 1, "2024-03-01"),
      row("old", 1, "2024-01-01"),
    ]);
    expect(result.map((r) => r.id)).toEqual(["new"]);
  });

  it("dedupes each NOC independently", () => {
    const result = latestPerNoc([
      row("a1", 1, "2024-01-01"),
      row("a2", 1, "2024-02-01"),
      row("b1", 2, "2024-05-01"),
      row("b2", 2, "2024-04-01"),
    ]);
    expect(result.map((r) => r.id).sort()).toEqual(["a2", "b1"]);
  });

  it("breaks date ties with the latest created_at", () => {
    const result = latestPerNoc([
      row("first", 1, "2024-01-01", "2024-01-01T08:00:00Z"),
      row("second", 1, "2024-01-01", "2024-01-01T09:00:00Z"),
    ]);
    expect(result.map((r) => r.id)).toEqual(["second"]);
  });

  it("treats a null date as older than any real date", () => {
    const result = latestPerNoc([
      row("undated", 1, null),
      row("dated", 1, "2020-01-01"),
    ]);
    expect(result.map((r) => r.id)).toEqual(["dated"]);
  });

  it("never groups rows without a NOC", () => {
    const result = latestPerNoc([
      row("x", null, "2024-01-01"),
      row("y", null, "2024-02-01"),
    ]);
    expect(result.map((r) => r.id)).toEqual(["x", "y"]);
  });

  it("ignores ineligible rows when picking the latest", () => {
    const rows = [
      { ...row("with-data", 1, "2024-01-01"), hasData: true },
      { ...row("without-data", 1, "2024-06-01"), hasData: false },
    ];
    const result = latestPerNoc(rows, (r) => r.hasData);
    expect(result.map((r) => r.id)).toEqual(["with-data"]);
  });

  it("drops a NOC entirely when none of its rows is eligible", () => {
    const rows = [{ ...row("a", 1, "2024-01-01"), hasData: false }];
    expect(latestPerNoc(rows, (r) => r.hasData)).toEqual([]);
  });

  it("does not mutate the input", () => {
    const rows = [row("a", 1, "2024-01-01"), row("b", 1, "2024-02-01")];
    const copy = [...rows];
    latestPerNoc(rows);
    expect(rows).toEqual(copy);
  });
});
