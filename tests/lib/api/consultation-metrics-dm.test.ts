import { describe, expect, it } from "vitest";

import type { Tables } from "@/schema";
import {
  calculateDmMetrics,
  classifyHbA1c,
} from "@/lib/api/consultation-metrics-dm";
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

const dmHistory = (block: Record<string, unknown>, o = {}) =>
  makeRow({ details: { dm: { history: block } }, ...o });
const dmExams = (hba1c: unknown, o = {}) =>
  makeRow({ details: { dm: { dm_exams: { hba1c } } }, ...o });

describe("classifyHbA1c", () => {
  it.each([
    [5.9, "le65"],
    [6.5, "le65"],
    [6.6, "le8"],
    [8, "le8"],
    [8.1, "gt8"],
    [11, "gt8"],
  ])("HbA1c %s is %s", (value, expected) => {
    expect(classifyHbA1c(value)).toBe(expected);
  });

  it("returns null for missing or unusable values", () => {
    expect(classifyHbA1c(undefined)).toBeNull();
    expect(classifyHbA1c(0)).toBeNull();
    expect(classifyHbA1c(-1)).toBeNull();
    expect(classifyHbA1c(NaN)).toBeNull();
    expect(classifyHbA1c("7")).toBeNull();
  });
});

describe("calculateDmMetrics — eligibility", () => {
  it("returns empty groups without DM data", () => {
    const m = calculateDmMetrics([makeRow(), makeRow({ details: { imc: 20 } })]);
    expect(m).toEqual({
      byDmHbA1c: [],
      byDmMedication: [],
      byDmMedicationCount: [],
      byDmComplication: [],
    });
  });

  it("ignores empty DM blocks", () => {
    const m = calculateDmMetrics([
      dmHistory({}),
      makeRow({ details: { dm: { dm_exams: {}, history: {} } } }),
    ]);
    expect(m.byDmMedicationCount).toEqual([]);
  });

  it("ignores a dm row that only carries HTA history", () => {
    const m = calculateDmMetrics([
      makeRow({
        details: { dm: { hta_history: { hta_medicamentos: ["ieca"] } } },
      }),
    ]);
    expect(m.byDmMedication).toEqual([]);
    expect(m.byDmMedicationCount).toEqual([]);
  });

  it("does not read the HTA medications of a dm row", () => {
    const m = calculateDmMetrics([
      makeRow({
        details: {
          dm: {
            history: { medicamentos: ["insulina"] },
            hta_history: { hta_medicamentos: ["ieca", "ara"] },
          },
        },
      }),
    ]);
    expect(m.byDmMedication).toEqual([{ medication: "insulina", count: 1 }]);
    expect(m.byDmMedicationCount).toEqual([{ bucket: "1", count: 1 }]);
  });
});

describe("calculateDmMetrics — HbA1c", () => {
  it("buckets patients at ≤6.5, >6.5 to ≤8 and >8", () => {
    const m = calculateDmMetrics([
      dmExams(6.5),
      dmExams(6.6),
      dmExams(8),
      dmExams(9.2),
      dmExams(7),
    ]);
    expect(m.byDmHbA1c).toEqual([
      { bucket: "le65", count: 1 },
      { bucket: "le8", count: 3 },
      { bucket: "gt8", count: 1 },
    ]);
  });

  it("leaves out patients without a usable HbA1c", () => {
    const m = calculateDmMetrics([
      dmHistory({ medicamentos: ["insulina"] }),
      dmExams(null),
      dmExams(0),
    ]);
    expect(m.byDmHbA1c).toEqual([]);
  });
});

describe("calculateDmMetrics — medications", () => {
  it("counts each medication per patient, highest first", () => {
    const m = calculateDmMetrics([
      dmHistory({ medicamentos: ["insulina", "biaguan"] }),
      dmHistory({ medicamentos: ["insulina"] }),
      dmHistory({ medicamentos: ["insulina", "sulfoni"] }),
      dmHistory({ medicamentos: ["sulfoni"] }),
    ]);
    expect(m.byDmMedication).toEqual([
      { medication: "insulina", count: 3 },
      { medication: "sulfoni", count: 2 },
      { medication: "biaguan", count: 1 },
    ]);
  });

  it("breaks medication ties in option order", () => {
    const m = calculateDmMetrics([
      dmHistory({ medicamentos: ["insulina", "biaguan"] }),
    ]);
    expect(m.byDmMedication.map((e) => e.medication)).toEqual([
      "biaguan",
      "insulina",
    ]);
  });

  it("buckets the number of medications as 0, 1, 2, 3, 4+ (0 included)", () => {
    const m = calculateDmMetrics([
      dmHistory({ medicamentos: [] }),
      dmExams(7), // no selection on an eligible row = 0
      dmHistory({ medicamentos: ["biaguan"] }),
      dmHistory({ medicamentos: ["biaguan", "sulfoni"] }),
      dmHistory({ medicamentos: ["biaguan", "sulfoni", "inib_dpp4"] }),
      dmHistory({
        medicamentos: ["biaguan", "sulfoni", "inib_dpp4", "insulina"],
      }),
      dmHistory({
        medicamentos: [
          "biaguan",
          "sulfoni",
          "inib_dpp4",
          "insulina",
          "inib_sglt2",
        ],
      }),
    ]);
    expect(m.byDmMedicationCount).toEqual([
      { bucket: "0", count: 2 },
      { bucket: "1", count: 1 },
      { bucket: "2", count: 1 },
      { bucket: "3", count: 1 },
      { bucket: "4+", count: 2 },
    ]);
  });

  it("ignores unknown values and non-array values", () => {
    const m = calculateDmMetrics([
      dmHistory({ medicamentos: ["biaguan", "inexistente", 3, null] }),
      dmHistory({ medicamentos: "biaguan" }),
    ]);
    expect(m.byDmMedication).toEqual([{ medication: "biaguan", count: 1 }]);
    expect(m.byDmMedicationCount).toEqual([
      { bucket: "0", count: 1 },
      { bucket: "1", count: 1 },
    ]);
  });
});

describe("calculateDmMetrics — complications", () => {
  it("counts each complication per patient, highest first", () => {
    const m = calculateDmMetrics([
      dmHistory({ complicacoes: ["microvasculares", "macrovascular"] }),
      dmHistory({ complicacoes: ["macrovascular"] }),
      dmHistory({ complicacoes: [] }),
    ]);
    expect(m.byDmComplication).toEqual([
      { complication: "macrovascular", count: 2 },
      { complication: "microvasculares", count: 1 },
    ]);
  });
});

describe("calculateDmMetrics — latest consultation per NOC", () => {
  it("counts a NOC once, using its latest DM consultation", () => {
    const m = calculateDmMetrics([
      makeRow({
        process_number: 9,
        date: "2024-01-01",
        details: {
          dm: {
            dm_exams: { hba1c: 9.5 },
            history: { medicamentos: ["biaguan"], complicacoes: ["macrovascular"] },
          },
        },
      }),
      makeRow({
        process_number: 9,
        date: "2024-05-01",
        details: {
          dm: {
            dm_exams: { hba1c: 6.4 },
            history: { medicamentos: ["insulina", "biaguan"] },
          },
        },
      }),
    ]);
    expect(m.byDmHbA1c).toEqual([{ bucket: "le65", count: 1 }]);
    expect(m.byDmMedicationCount).toEqual([{ bucket: "2", count: 1 }]);
    expect(m.byDmComplication).toEqual([]);
  });

  it("skips a later consultation that carries no DM data", () => {
    const m = calculateDmMetrics([
      dmHistory({ medicamentos: ["biaguan"] }, { process_number: 9 }),
      makeRow({ process_number: 9, date: "2024-06-01", details: { imc: 22 } }),
    ]);
    expect(m.byDmMedication).toEqual([{ medication: "biaguan", count: 1 }]);
  });

  it("does not fall back to older rows when the latest has no HbA1c", () => {
    const m = calculateDmMetrics([
      dmExams(9, { process_number: 9, date: "2024-01-01" }),
      dmHistory(
        { medicamentos: ["biaguan"] },
        { process_number: 9, date: "2024-06-01" }
      ),
    ]);
    expect(m.byDmHbA1c).toEqual([]);
  });
});

describe("calculateMetrics composes the DM metrics", () => {
  it("exposes the DM fields on the result", () => {
    const m = calculateMetrics([
      makeRow({
        details: {
          dm: { dm_exams: { hba1c: 7 }, history: { medicamentos: ["insulina"] } },
        },
      }),
    ]);
    expect(m.byDmHbA1c).toEqual([{ bucket: "le8", count: 1 }]);
    expect(m.byDmMedication).toEqual([{ medication: "insulina", count: 1 }]);
  });
});
