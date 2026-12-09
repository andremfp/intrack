import { describe, expect, it } from "vitest";
import { generateSeedConsultations } from "../../supabase/seed-consultations.ts";
import {
  GESTATIONAL_AGE_PATTERN,
  MGF_CONSULTATION_TYPE_SECTIONS,
  MGF_FIELDS,
} from "@/constants";
import { MGF_ICPC2_CODES } from "@/icpc2-codes";
import { evaluateFieldRule } from "@/components/forms/consultation/helpers";
import { MGF_REPORT_CONFIGS } from "@/reports/mgf/mgf-reports";
import type { ConsultationMGF } from "@/lib/api/consultations";

const TODAY = "2026-12-07";
const params = { userId: "user-1", specialtyId: "spec-1", today: TODAY };
const rows = generateSeedConsultations(params);

type Detail = Record<string, unknown>;
const detailsOf = (row: (typeof rows)[number]) => row.details as Detail;
// Column values and details live side by side in the consultations_mgf view.
const flat = (row: (typeof rows)[number]) =>
  ({ ...row, ...detailsOf(row) }) as Record<string, unknown>;

const icpcCodes = new Set(MGF_ICPC2_CODES.map((o) => o.code));

// ---------------------------------------------------------------------------
// Shape and determinism
// ---------------------------------------------------------------------------

describe("generateSeedConsultations — shape", () => {
  it("is deterministic for the same input", () => {
    expect(generateSeedConsultations(params)).toEqual(rows);
  });

  it("covers every specialty year (1–4) with unit consultations", () => {
    for (const year of [1, 2, 3, 4]) {
      expect(
        rows.filter((r) => r.specialty_year === year && r.location === "unidade")
          .length
      ).toBeGreaterThan(0);
    }
  });

  it("stamps every row with the given user and specialty", () => {
    expect(rows.every((r) => r.user_id === "user-1")).toBe(true);
    expect(rows.every((r) => r.specialty_id === "spec-1")).toBe(true);
  });

  it("never creates a consultation after today", () => {
    expect(rows.every((r) => r.date <= TODAY)).toBe(true);
  });

  it("uses unique (date, process_number) pairs with 3–9 digit processes", () => {
    const keys = new Set(rows.map((r) => `${r.date}|${r.process_number}`));
    expect(keys.size).toBe(rows.length);
    expect(
      rows.every((r) => String(r.process_number).length >= 3 && String(r.process_number).length <= 9)
    ).toBe(true);
  });

  it("keeps process numbers clear of the e2e specs' 1xxxxx/2xxxxx ranges", () => {
    expect(rows.every((r) => r.process_number >= 300000)).toBe(true);
  });

  it("stays under the 1000-row metrics query cap", () => {
    expect(rows.length).toBeLessThan(1000);
  });
});

// ---------------------------------------------------------------------------
// Repeat patients — several consultations for the same NOC
// ---------------------------------------------------------------------------

describe("generateSeedConsultations — repeat NOCs", () => {
  const byNoc = new Map<number, typeof rows>();
  for (const row of rows) {
    byNoc.set(row.process_number, [...(byNoc.get(row.process_number) ?? []), row]);
  }
  const repeated = [...byNoc.values()].filter((group) => group.length > 1);
  const typeOf = (r: (typeof rows)[number]) => detailsOf(r).type;

  it("gives some NOCs several consultations, mostly for chronic types", () => {
    expect(repeated.length).toBeGreaterThan(20);
    const chronic = repeated.filter((g) => ["HTA", "DM", "SM"].includes(String(typeOf(g[0]))));
    expect(chronic.length).toBeGreaterThan(5);
  });

  it("never repeats a NOC on the same date", () => {
    for (const group of repeated) {
      expect(new Set(group.map((r) => r.date)).size).toBe(group.length);
    }
  });

  it("keeps the patient consistent: sex, year, type, location, age never drops", () => {
    for (const group of repeated) {
      const ordered = [...group].sort((a, b) => a.date.localeCompare(b.date));
      for (const [i, row] of ordered.entries()) {
        expect(row.sex).toBe(ordered[0].sex);
        expect(row.specialty_year).toBe(ordered[0].specialty_year);
        expect(row.location).toBe("unidade");
        expect(typeOf(row)).toBe(typeOf(ordered[0]));
        if (i > 0) expect(row.age).toBeGreaterThanOrEqual(ordered[i - 1].age);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// HTA / Diabetes / Saúde Materna blocks
// ---------------------------------------------------------------------------

describe("generateSeedConsultations — type-specific blocks", () => {
  type Block = Record<string, unknown>;
  const block = (r: (typeof rows)[number], type: string, section: string) =>
    ((detailsOf(r)[type] as Block | undefined)?.[section] ?? undefined) as
      | Block
      | undefined;
  const allowed = (type: string, section: string, key: string) =>
    new Set(
      MGF_CONSULTATION_TYPE_SECTIONS[type]
        .find((s) => s.key === section)!
        .fields.find((f) => f.key === key)!
        .options!.map((o) => o.value)
    );
  const ofType = (type: string) => rows.filter((r) => detailsOf(r).type === type);

  it("fills hta.history on HTA rows", () => {
    expect(ofType("HTA").length).toBeGreaterThan(0);
    for (const row of ofType("HTA")) expect(block(row, "hta", "history")).toBeDefined();
  });

  it("fills dm.history and dm.dm_exams on DM rows, hta_ prefixed keys in dm.hta_history", () => {
    const dm = ofType("DM");
    expect(dm.length).toBeGreaterThan(0);
    for (const row of dm) {
      expect(block(row, "dm", "history")).toBeDefined();
      expect(block(row, "dm", "dm_exams")).toBeDefined();
    }
    const withHta = dm.filter((r) => block(r, "dm", "hta_history"));
    expect(withHta.length).toBeGreaterThan(0);
    expect(withHta.length).toBeLessThan(dm.length);
    for (const row of withHta) {
      const keys = Object.keys(block(row, "dm", "hta_history")!);
      expect(keys.every((k) => k.startsWith("hta_"))).toBe(true);
    }
  });

  it("adds hta_history to some SA rows only", () => {
    const sa = ofType("SA");
    expect(sa.filter((r) => block(r, "sa", "hta_history")).length).toBeGreaterThan(0);
    expect(sa.filter((r) => !block(r, "sa", "hta_history")).length).toBeGreaterThan(0);
    const others = rows.filter((r) => detailsOf(r).type !== "SA");
    expect(others.filter((r) => detailsOf(r).sa !== undefined)).toEqual([]);
  });

  it("only uses allowed multi-select options and plausible numbers", () => {
    for (const row of rows) {
      const hta = [
        block(row, "hta", "history"),
        block(row, "sa", "hta_history"),
      ].find(Boolean);
      if (hta) {
        for (const m of hta.medicamentos as string[])
          expect(allowed("hta", "history", "medicamentos").has(m)).toBe(true);
        for (const c of (hta.complicacoes as string[]) ?? [])
          expect(allowed("hta", "history", "complicacoes").has(c)).toBe(true);
        for (const k of ["ultima_pas", "ultima_pad"]) {
          const v = hta[k];
          if (v !== undefined) {
            expect(Number.isInteger(v)).toBe(true);
            expect(v as number).toBeGreaterThan(0);
            expect(v as number).toBeLessThanOrEqual(230);
          }
        }
      }
      const dm = block(row, "dm", "history");
      if (dm) {
        for (const m of dm.medicamentos as string[])
          expect(allowed("dm", "history", "medicamentos").has(m)).toBe(true);
        for (const c of (dm.complicacoes as string[]) ?? [])
          expect(allowed("dm", "history", "complicacoes").has(c)).toBe(true);
      }
      const hba1c = block(row, "dm", "dm_exams")?.hba1c;
      if (hba1c !== undefined) {
        expect(hba1c as number).toBeGreaterThan(3);
        expect(hba1c as number).toBeLessThan(20);
      }
    }
  });

  it("leaves some blood pressures and HbA1c empty so the gaps are visible", () => {
    const hta = ofType("HTA").map((r) => block(r, "hta", "history")!);
    expect(hta.some((b) => b.ultima_pas === undefined)).toBe(true);
    expect(hta.some((b) => b.ultima_pas !== undefined)).toBe(true);
    const exams = ofType("DM").map((r) => block(r, "dm", "dm_exams")!);
    expect(exams.some((b) => b.hba1c === undefined)).toBe(true);
    expect(exams.some((b) => b.hba1c !== undefined)).toBe(true);
  });

  it("fills sm.history on SM rows with valid values", () => {
    const sm = ofType("SM");
    expect(sm.length).toBeGreaterThan(0);
    for (const row of sm) {
      const h = block(row, "sm", "history")!;
      expect(allowed("sm", "history", "trimestre").has(h.trimestre as string)).toBe(true);
      for (const k of ["gravidez_planeada", "consulta_pre_concepcional", "alto_risco"]) {
        if (h[k] !== undefined) expect(allowed("sm", "history", k).has(h[k] as string)).toBe(true);
      }
      for (const k of ["semanas", "ig_primeira_consulta"]) {
        if (h[k] !== undefined) expect(GESTATIONAL_AGE_PATTERN.test(h[k] as string)).toBe(true);
      }
      const n = h.n_consultas_vigilancia as number | undefined;
      if (n !== undefined) {
        expect(Number.isInteger(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(50);
      }
    }
  });

  it("advances the pregnancy over repeat SM visits", () => {
    const order = ["1t", "2t", "3t", "pos"];
    const bySm = new Map<number, typeof rows>();
    for (const r of ofType("SM")) bySm.set(r.process_number, [...(bySm.get(r.process_number) ?? []), r]);
    const repeated = [...bySm.values()].filter((g) => g.length > 1);
    expect(repeated.length).toBeGreaterThan(0);
    for (const group of repeated) {
      const ordered = [...group].sort((a, b) => a.date.localeCompare(b.date));
      const idx = ordered.map((r) => order.indexOf(block(r, "sm", "history")!.trimestre as string));
      expect(idx).toEqual([...idx].sort((a, b) => a - b));
      const visits = ordered.map((r) => block(r, "sm", "history")!.n_consultas_vigilancia as number);
      expect(visits).toEqual([...visits].sort((a, b) => a - b));
    }
  });
});

// ---------------------------------------------------------------------------
// Field values — one group per validator
// ---------------------------------------------------------------------------

describe("generateSeedConsultations — select field values", () => {
  const selectFields = MGF_FIELDS.filter(
    (f) =>
      (f.type === "select" || f.type === "combobox") &&
      f.options &&
      f.options.length > 0
  );

  it.each(selectFields.map((f) => [f.key, f] as const))(
    "%s only uses allowed options",
    (_key, field) => {
      const allowed = new Set(field.options!.map((o) => o.value));
      for (const row of rows) {
        const value = flat(row)[field.key];
        if (value === undefined || value === null) continue;
        expect(allowed.has(value as string)).toBe(true);
      }
    }
  );

  it("uses every location the reports rely on", () => {
    const locations = new Set(rows.map((r) => r.location));
    expect(locations).toContain("unidade");
    expect(locations).toContain("urgência");
    expect(locations).toContain("complementar");
  });
});

describe("generateSeedConsultations — Idosos ≥ 65", () => {
  const KEYS = [
    "functional_dependency",
    "housing_context",
    "social_vulnerability",
    "caregiver",
    "polypharmacy",
  ];
  const isElderly = (r: (typeof rows)[number]) =>
    r.location === "unidade" && r.age_unit === "years" && r.age >= 65;
  const has = (r: (typeof rows)[number]) =>
    KEYS.some((k) => flat(r)[k] !== undefined);

  it("fills the card on some elderly unit rows", () => {
    expect(rows.filter((r) => isElderly(r) && has(r)).length).toBeGreaterThan(0);
    expect(rows.filter((r) => isElderly(r) && !has(r)).length).toBeGreaterThan(0);
  });

  it("never fills it for other patients or locations", () => {
    expect(rows.filter((r) => !isElderly(r) && has(r))).toEqual([]);
  });

  it("only uses allowed option values, including the multi-select", () => {
    for (const key of KEYS) {
      const allowed = new Set(
        MGF_FIELDS.find((f) => f.key === key)!.options!.map((o) => o.value)
      );
      for (const row of rows) {
        const value = flat(row)[key];
        if (value === undefined) continue;
        const items = Array.isArray(value) ? value : [value];
        expect(items.length).toBeGreaterThan(0);
        for (const item of items) expect(allowed.has(item as string)).toBe(true);
      }
    }
  });
});

describe("generateSeedConsultations — cancer screening", () => {
  const KEYS = ["colorectal_screening", "breast_screening"];
  const inRange = (r: (typeof rows)[number]) =>
    r.age_unit === "years" && r.age >= 40 && r.age <= 76;
  const has = (r: (typeof rows)[number]) =>
    KEYS.some((k) => flat(r)[k] !== undefined);

  it("fills the fields on some in-range rows and never outside 40-76 years", () => {
    expect(rows.filter((r) => inRange(r) && has(r)).length).toBeGreaterThan(0);
    expect(rows.filter((r) => !inRange(r) && has(r))).toEqual([]);
  });

  it("only uses allowed option values", () => {
    for (const key of KEYS) {
      const allowed = new Set(
        MGF_FIELDS.find((f) => f.key === key)!.options!.map((o) => o.value)
      );
      for (const row of rows) {
        const value = flat(row)[key];
        if (value !== undefined) expect(allowed.has(value as string)).toBe(true);
      }
    }
  });
});

describe("generateSeedConsultations — conditional fields", () => {
  it("fills required fields and omits hidden ones, per the field rules", () => {
    for (const row of rows) {
      const values = flat(row);
      const ctx = {
        location: row.location,
        sex: row.sex,
        type: values.type as string | undefined,
        own_list: values.own_list as boolean | undefined,
        age: row.age,
        age_unit: row.age_unit,
      };
      for (const field of MGF_FIELDS) {
        const value = values[field.key];
        const present = value !== undefined && value !== null;
        if (evaluateFieldRule(field.requiredWhen, ctx, false)) {
          expect(present, `${field.key} required`).toBe(true);
        }
        if (!evaluateFieldRule(field.visibleWhen, ctx, true)) {
          expect(present, `${field.key} hidden`).toBe(false);
        }
      }
    }
  });
});

describe("generateSeedConsultations — ICPC-2 code fields", () => {
  it.each(["problems", "diagnosis", "new_diagnosis"])(
    "%s only holds known ICPC-2 codes",
    (key) => {
      for (const row of rows) {
        const value = detailsOf(row)[key];
        if (value === undefined || value === null) continue;
        expect(Array.isArray(value)).toBe(true);
        for (const code of value as string[]) {
          expect(icpcCodes.has(code)).toBe(true);
        }
      }
    }
  );

  it("referrence entries use known specialties and ICPC-2 motives", () => {
    const allowed = new Set(
      MGF_FIELDS.find((f) => f.key === "referrence")!.options!.map(
        (o) => o.value
      )
    );
    for (const row of rows) {
      const value = detailsOf(row).referrence;
      if (value === undefined || value === null) continue;
      for (const entry of value as Array<Record<string, string[]>>) {
        const [specialty, motives] = Object.entries(entry)[0];
        expect(allowed.has(specialty)).toBe(true);
        motives.forEach((m) => expect(icpcCodes.has(m)).toBe(true));
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Reports — the seed must give every report something to show
// ---------------------------------------------------------------------------

describe("generateSeedConsultations — report coverage", () => {
  const recordsForYears = (years: number[]) =>
    rows
      .filter((r) => years.includes(r.specialty_year))
      .map((r) => flat(r) as unknown as ConsultationMGF);
  const build = (key: string, years: number[]) =>
    MGF_REPORT_CONFIGS.find((c) => c.reportKey === key)!.buildReport(
      recordsForYears(years)
    );

  it("year 1: sample weeks, unit summary and urgency selections", () => {
    const report = build("year1", [1]);
    expect(report.sampleWeeks).toHaveLength(4);
    expect(report.summary.totalConsultations).toBeGreaterThan(0);
    expect(report.urgencySelection?.some((s) => s.totalConsultations > 0)).toBe(true);
  });

  it("years 2–3: both halves, urgency and complementary internships", () => {
    const report = build("years2_3", [2, 3]);
    expect(report.firstHalfWeeks?.length).toBeGreaterThan(0);
    expect(report.secondHalfWeeks?.length).toBeGreaterThan(0);
    expect(report.urgencySelection?.some((s) => s.totalConsultations > 0)).toBe(true);
    expect(report.internshipsSamples?.some((s) => s.weeks.length > 0)).toBe(true);
    expect(report.topProblems?.length).toBeGreaterThan(0);
  });

  it("year 4: total-autonomy unit consultations", () => {
    expect(build("year4", [4]).summary.totalConsultations).toBeGreaterThan(0);
  });
});
