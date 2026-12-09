import { describe, expect, it } from "vitest";

import type { Tables } from "@/schema";
import {
  calculateSmMetrics,
  classifyGestationalAge,
  classifySurveillance,
} from "@/lib/api/consultation-metrics-sm";
import { calculateMetrics } from "@/lib/api/consultation-metrics";

type Row = Tables<"consultations_mgf">;

let nextNoc = 1;

/** Null-filled row; each row gets its own NOC unless a test pins one. */
function makeRow(overrides: Partial<Record<keyof Row, unknown>> = {}): Row {
  return {
    id: crypto.randomUUID(),
    user_id: "u1",
    date: "2024-01-01",
    process_number: nextNoc++,
    details: null,
    created_at: "2024-01-01T00:00:00Z",
    ...overrides,
  } as unknown as Row;
}

const smHistory = (block: Record<string, unknown>, o = {}) =>
  makeRow({ details: { sm: { history: block } }, ...o });

describe("classifyGestationalAge", () => {
  it.each([
    ["8+3", "le12"],
    ["12+0", "le12"],
    ["12+6", "le12"],
    ["13+0", "ge13"],
    ["13+4", "ge13"],
    ["42+6", "ge13"],
  ])("IG %s is %s", (value, expected) => {
    expect(classifyGestationalAge(value)).toBe(expected);
  });

  it.each([undefined, null, "", "12", "12+7", "0+3", "43+0", "abc", "12+6 ", 12])(
    "returns null for %s",
    (value) => {
      expect(classifyGestationalAge(value)).toBeNull();
    }
  );
});

describe("classifySurveillance", () => {
  it.each([
    [0, "0"],
    [1, "1-3"],
    [3, "1-3"],
    [4, "4-5"],
    [5, "4-5"],
    [6, "6+"],
    [12, "6+"],
  ])("%s visits is bucket %s", (value, expected) => {
    expect(classifySurveillance(value)).toBe(expected);
  });

  it("returns null for missing or unusable values", () => {
    expect(classifySurveillance(undefined)).toBeNull();
    expect(classifySurveillance(null)).toBeNull();
    expect(classifySurveillance(-1)).toBeNull();
    expect(classifySurveillance(2.5)).toBeNull();
    expect(classifySurveillance(NaN)).toBeNull();
    expect(classifySurveillance("3")).toBeNull();
  });
});

describe("calculateSmMetrics", () => {
  it("returns empty lists without SM data", () => {
    const m = calculateSmMetrics([makeRow(), makeRow({ details: { sm: {} } })]);
    expect(m.bySmGestationalAge).toEqual([]);
    expect(m.bySmSurveillance).toEqual([]);
    expect(m.bySmTrimester).toEqual([]);
    expect(m.bySmPlannedPregnancy).toEqual([]);
    expect(m.bySmPreconceptionConsult).toEqual([]);
    expect(m.bySmHighRisk).toEqual([]);
  });

  it("buckets IG at the first consultation", () => {
    const m = calculateSmMetrics([
      smHistory({ ig_primeira_consulta: "8+3" }),
      smHistory({ ig_primeira_consulta: "12+6" }),
      smHistory({ ig_primeira_consulta: "13+0" }),
      smHistory({ ig_primeira_consulta: "garbage" }),
      smHistory({ trimestre: "1t" }),
    ]);
    expect(m.bySmGestationalAge).toEqual([
      { bucket: "le12", count: 2 },
      { bucket: "ge13", count: 1 },
    ]);
  });

  it("buckets surveillance visits with an explicit 0 bucket", () => {
    const m = calculateSmMetrics([
      smHistory({ n_consultas_vigilancia: 0 }),
      smHistory({ n_consultas_vigilancia: 2 }),
      smHistory({ n_consultas_vigilancia: 3 }),
      smHistory({ n_consultas_vigilancia: 4 }),
      smHistory({ n_consultas_vigilancia: 9 }),
    ]);
    expect(m.bySmSurveillance).toEqual([
      { bucket: "0", count: 1 },
      { bucket: "1-3", count: 2 },
      { bucket: "4-5", count: 1 },
      { bucket: "6+", count: 1 },
    ]);
  });

  it("counts trimestre, planned pregnancy, pre-conception and high risk", () => {
    const m = calculateSmMetrics([
      smHistory({
        trimestre: "1t",
        gravidez_planeada: "sim",
        consulta_pre_concepcional: "nao",
        alto_risco: "sim",
      }),
      smHistory({
        trimestre: "pos",
        gravidez_planeada: "desconhecido",
        consulta_pre_concepcional: "nao",
        alto_risco: "nao",
      }),
      smHistory({ trimestre: "1t", gravidez_planeada: "sim" }),
    ]);
    expect(m.bySmTrimester).toEqual([
      { trimester: "1t", count: 2 },
      { trimester: "pos", count: 1 },
    ]);
    expect(m.bySmPlannedPregnancy).toEqual([
      { value: "sim", count: 2 },
      { value: "desconhecido", count: 1 },
    ]);
    expect(m.bySmPreconceptionConsult).toEqual([{ value: "nao", count: 2 }]);
    expect(m.bySmHighRisk).toEqual([
      { value: "sim", count: 1 },
      { value: "nao", count: 1 },
    ]);
  });

  it("ignores unknown option values", () => {
    const m = calculateSmMetrics([
      smHistory({ trimestre: "9t", alto_risco: "talvez" }),
    ]);
    expect(m.bySmTrimester).toEqual([]);
    expect(m.bySmHighRisk).toEqual([]);
  });

  it("counts each NOC once, using its latest consultation with SM data", () => {
    const m = calculateSmMetrics([
      smHistory({ trimestre: "1t", alto_risco: "nao" }, { process_number: 7, date: "2024-01-01" }),
      smHistory({ trimestre: "3t", alto_risco: "sim" }, { process_number: 7, date: "2024-03-01" }),
      // Later row without SM data does not displace the SM one.
      makeRow({ process_number: 7, date: "2024-04-01" }),
    ]);
    expect(m.bySmHighRisk).toEqual([{ value: "sim", count: 1 }]);
  });

  it("counts trimestre per consultation, not per NOC", () => {
    const m = calculateSmMetrics([
      smHistory({ trimestre: "1t" }, { process_number: 7, date: "2024-01-01" }),
      smHistory({ trimestre: "2t" }, { process_number: 7, date: "2024-03-01" }),
      smHistory({ trimestre: "2t" }, { process_number: 7, date: "2024-04-01" }),
      // A later row without SM data is not an SM consultation.
      makeRow({ process_number: 7, date: "2024-05-01" }),
    ]);
    expect(m.bySmTrimester).toEqual([
      { trimester: "1t", count: 1 },
      { trimester: "2t", count: 2 },
    ]);
  });

  it("leaves a NOC out of a metric whose value the latest row lacks", () => {
    const m = calculateSmMetrics([
      smHistory({ alto_risco: "sim", trimestre: "1t" }, { process_number: 7, date: "2024-01-01" }),
      smHistory({ trimestre: "2t" }, { process_number: 7, date: "2024-02-01" }),
    ]);
    expect(m.bySmHighRisk).toEqual([]);
  });

  it("is composed into calculateMetrics", () => {
    const m = calculateMetrics([smHistory({ trimestre: "2t" })]);
    expect(m.bySmTrimester).toEqual([{ trimester: "2t", count: 1 }]);
  });
});
