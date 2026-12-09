import { describe, expect, it } from "vitest";

import type { Tables } from "@/schema";
import {
  calculateHtaMetrics,
  classifyBloodPressure,
} from "@/lib/api/consultation-metrics-hta";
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

// One row per source of HTA history: type hta, type sa, type dm (prefixed keys).
const htaRow = (block: Record<string, unknown>, o = {}) =>
  makeRow({ details: { hta: { history: block } }, ...o });
const saRow = (block: Record<string, unknown>, o = {}) =>
  makeRow({ details: { sa: { hta_history: block } }, ...o });
const dmRow = (block: Record<string, unknown>, o = {}) =>
  makeRow({ details: { dm: { hta_history: block } }, ...o });

describe("classifyBloodPressure", () => {
  it.each([
    [120, 70, "controlled"],
    [110, 60, "controlled"],
    [121, 70, "elevated"],
    [120, 71, "elevated"],
    [139, 89, "elevated"],
    [140, 80, "uncontrolled"],
    [130, 90, "uncontrolled"],
    [150, 60, "uncontrolled"],
  ])("PAS %s / PAD %s is %s", (pas, pad, expected) => {
    expect(classifyBloodPressure(pas, pad)).toBe(expected);
  });

  it("uses only PAS when PAD is missing", () => {
    expect(classifyBloodPressure(120, undefined)).toBe("controlled");
    expect(classifyBloodPressure(130, undefined)).toBe("elevated");
    expect(classifyBloodPressure(140, undefined)).toBe("uncontrolled");
  });

  it("uses only PAD when PAS is missing", () => {
    expect(classifyBloodPressure(undefined, 70)).toBe("controlled");
    expect(classifyBloodPressure(undefined, 80)).toBe("elevated");
    expect(classifyBloodPressure(undefined, 90)).toBe("uncontrolled");
  });

  it("returns null when neither value is usable", () => {
    expect(classifyBloodPressure(undefined, undefined)).toBeNull();
    expect(classifyBloodPressure(0, NaN)).toBeNull();
  });
});

describe("calculateHtaMetrics — eligibility", () => {
  it("returns empty groups without HTA history", () => {
    const m = calculateHtaMetrics([makeRow(), makeRow({ details: { imc: 20 } })]);
    expect(m).toEqual({
      byHtaMedication: [],
      byHtaMedicationCount: [],
      byHtaComplication: [],
      byHtaBpControl: [],
    });
  });

  it("reads the HTA history of types hta, sa and dm (prefixed keys)", () => {
    const m = calculateHtaMetrics([
      htaRow({ medicamentos: ["ieca"] }),
      saRow({ medicamentos: ["ieca"] }),
      dmRow({ hta_medicamentos: ["ieca"] }),
    ]);
    expect(m.byHtaMedication).toEqual([{ medication: "ieca", count: 3 }]);
  });

  it("ignores an empty history block (no HTA data)", () => {
    expect(calculateHtaMetrics([htaRow({})]).byHtaMedicationCount).toEqual([]);
  });

  it("ignores a dm row without HTA history", () => {
    const m = calculateHtaMetrics([
      makeRow({ details: { dm: { history: { x: 1 } } } }),
    ]);
    expect(m.byHtaMedicationCount).toEqual([]);
  });
});

describe("calculateHtaMetrics — medications", () => {
  it("counts each medication per patient, highest first", () => {
    const m = calculateHtaMetrics([
      htaRow({ medicamentos: ["ara", "ieca"] }),
      htaRow({ medicamentos: ["ara"] }),
      htaRow({ medicamentos: ["ara", "beta_bloq"] }),
      htaRow({ medicamentos: ["ieca"] }),
    ]);
    expect(m.byHtaMedication).toEqual([
      { medication: "ara", count: 3 },
      { medication: "ieca", count: 2 },
      { medication: "beta_bloq", count: 1 },
    ]);
  });

  it("breaks medication ties in option order", () => {
    const m = calculateHtaMetrics([
      htaRow({ medicamentos: ["ara", "ieca"] }),
    ]);
    expect(m.byHtaMedication.map((e) => e.medication)).toEqual(["ieca", "ara"]);
  });

  it("buckets the number of medications as 1, 2, 3, 4+ and leaves out patients on none", () => {
    const m = calculateHtaMetrics([
      htaRow({ medicamentos: [] }),
      htaRow({ ultima_pas: 130 }), // no selection on an eligible row = 0
      htaRow({ medicamentos: ["ieca"] }),
      htaRow({ medicamentos: ["ieca", "ara"] }),
      htaRow({ medicamentos: ["ieca", "ara", "beta_bloq"] }),
      htaRow({ medicamentos: ["ieca", "ara", "beta_bloq", "outros"] }),
      htaRow({
        medicamentos: ["ieca", "ara", "beta_bloq", "outros", "diur_ansa"],
      }),
    ]);
    expect(m.byHtaMedicationCount).toEqual([
      { bucket: "1", count: 1 },
      { bucket: "2", count: 1 },
      { bucket: "3", count: 1 },
      { bucket: "4+", count: 2 },
    ]);
  });

  it("skips empty buckets", () => {
    const m = calculateHtaMetrics([htaRow({ medicamentos: ["ieca", "ara"] })]);
    expect(m.byHtaMedicationCount).toEqual([{ bucket: "2", count: 1 }]);
  });

  it("ignores unknown medication values and non-array values", () => {
    const m = calculateHtaMetrics([
      htaRow({ medicamentos: ["ieca", "inexistente", 3, null] }),
      htaRow({ medicamentos: "ieca" }),
    ]);
    expect(m.byHtaMedication).toEqual([{ medication: "ieca", count: 1 }]);
    expect(m.byHtaMedicationCount).toEqual([{ bucket: "1", count: 1 }]);
  });
});

describe("calculateHtaMetrics — complications", () => {
  it("counts each complication per patient, highest first", () => {
    const m = calculateHtaMetrics([
      htaRow({ complicacoes: ["microvasculares", "macrovascular"] }),
      htaRow({ complicacoes: ["macrovascular"] }),
      htaRow({ complicacoes: [] }),
    ]);
    expect(m.byHtaComplication).toEqual([
      { complication: "macrovascular", count: 2 },
      { complication: "microvasculares", count: 1 },
    ]);
  });
});

describe("calculateHtaMetrics — blood pressure control", () => {
  it("buckets patients as controlled, elevated, uncontrolled", () => {
    const m = calculateHtaMetrics([
      htaRow({ ultima_pas: 118, ultima_pad: 68 }),
      htaRow({ ultima_pas: 130, ultima_pad: 80 }),
      htaRow({ ultima_pas: 150, ultima_pad: 85 }),
      htaRow({ ultima_pas: 110, ultima_pad: 95 }),
    ]);
    expect(m.byHtaBpControl).toEqual([
      { control: "controlled", count: 1 },
      { control: "elevated", count: 1 },
      { control: "uncontrolled", count: 2 },
    ]);
  });

  it("leaves out patients without any blood pressure value", () => {
    const m = calculateHtaMetrics([htaRow({ medicamentos: ["ieca"] })]);
    expect(m.byHtaBpControl).toEqual([]);
  });

  it("reads dm rows through the prefixed keys", () => {
    const m = calculateHtaMetrics([
      dmRow({ hta_ultima_pas: 145, hta_ultima_pad: 80 }),
    ]);
    expect(m.byHtaBpControl).toEqual([{ control: "uncontrolled", count: 1 }]);
  });
});

describe("calculateHtaMetrics — latest consultation per NOC", () => {
  it("counts a NOC once, using its latest HTA consultation", () => {
    const m = calculateHtaMetrics([
      htaRow({ medicamentos: ["ieca"], ultima_pas: 160 }, {
        process_number: 9,
        date: "2024-01-01",
      }),
      htaRow({ medicamentos: ["ara", "beta_bloq"], ultima_pas: 115, ultima_pad: 65 }, {
        process_number: 9,
        date: "2024-05-01",
      }),
    ]);
    expect(m.byHtaMedication).toEqual([
      { medication: "beta_bloq", count: 1 },
      { medication: "ara", count: 1 },
    ]);
    expect(m.byHtaMedicationCount).toEqual([{ bucket: "2", count: 1 }]);
    expect(m.byHtaBpControl).toEqual([{ control: "controlled", count: 1 }]);
  });

  it("skips a later consultation that carries no HTA history", () => {
    const m = calculateHtaMetrics([
      htaRow({ medicamentos: ["ieca"] }, { process_number: 9, date: "2024-01-01" }),
      makeRow({ process_number: 9, date: "2024-06-01", details: { imc: 22 } }),
    ]);
    expect(m.byHtaMedication).toEqual([{ medication: "ieca", count: 1 }]);
  });

  it("does not fall back to older rows when the latest has no BP", () => {
    const m = calculateHtaMetrics([
      htaRow({ ultima_pas: 160 }, { process_number: 9, date: "2024-01-01" }),
      htaRow({ medicamentos: ["ieca"] }, { process_number: 9, date: "2024-06-01" }),
    ]);
    expect(m.byHtaBpControl).toEqual([]);
  });
});

describe("calculateMetrics composes the HTA metrics", () => {
  it("exposes the HTA fields on the result", () => {
    const m = calculateMetrics([htaRow({ medicamentos: ["ieca"], ultima_pas: 118, ultima_pad: 68 })]);
    expect(m.byHtaMedication).toEqual([{ medication: "ieca", count: 1 }]);
    expect(m.byHtaBpControl).toEqual([{ control: "controlled", count: 1 }]);
  });
});
