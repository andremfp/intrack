import { describe, expect, it } from "vitest";

import type { ConsultationMGF } from "@/lib/api/consultations";
import type { ConsultationMGFOverrides } from "../../factories/consultation";
import {
  calculateMetrics,
  getEmptyMetrics,
} from "@/lib/api/consultation-metrics";

// ---------------------------------------------------------------------------
// Local factory — null-filled rows; overrides may be null to exercise
// defensive handling even where the generated view types are non-null
// ---------------------------------------------------------------------------
// Each row gets its own NOC by default so rows are never merged by the
// latest-per-NOC dedupe unless a test pins a shared process_number.
let nextProcessNumber = 1;

function makeMGFConsultation(
  overrides: ConsultationMGFOverrides = {}
): ConsultationMGF {
  return {
    id: crypto.randomUUID(),
    user_id: "u1",
    date: "2024-01-01",
    process_number: nextProcessNumber++,
    sex: null,
    age: null,
    age_unit: null,
    age_years: null,
    type: null,
    presential: null,
    location: null,
    autonomy: null,
    smoker: null,
    vaccination_plan: null,
    alcohol: null,
    drugs: null,
    family_type: null,
    school_level: null,
    professional_situation: null,
    favorite: null,
    details: null,
    specialty_year: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  } as ConsultationMGF;
}

// ---------------------------------------------------------------------------
// getEmptyMetrics
// ---------------------------------------------------------------------------
describe("getEmptyMetrics", () => {
  it("returns zero totals", () => {
    const m = getEmptyMetrics();
    expect(m.totalConsultations).toBe(0);
    expect(m.totalPatients).toBe(0);
    expect(m.averageAge).toBe(0);
  });

  it("returns empty arrays for every breakdown field", () => {
    const m = getEmptyMetrics();
    expect(m.bySex).toEqual([]);
    expect(m.byAgeRange).toEqual([]);
    expect(m.byType).toEqual([]);
    expect(m.byPresential).toEqual([]);
    expect(m.phoneConsultations).toBe(0);
    expect(m.byLocation).toEqual([]);
    expect(m.byAutonomy).toEqual([]);
    expect(m.byOwnList).toEqual([]);
    expect(m.bySmoker).toEqual([]);
    expect(m.byVaccinationPlan).toEqual([]);
    expect(m.byAlcohol).toEqual([]);
    expect(m.byDrugs).toEqual([]);
    expect(m.byFunctionalDependency).toEqual([]);
    expect(m.byHousingContext).toEqual([]);
    expect(m.bySocialVulnerability).toEqual([]);
    expect(m.byCaregiver).toEqual([]);
    expect(m.byPolypharmacy).toEqual([]);
    expect(m.byFamilyType).toEqual([]);
    expect(m.bySchoolLevel).toEqual([]);
    expect(m.byProfessionalSituation).toEqual([]);
    expect(m.byContraceptive).toEqual([]);
    expect(m.byNewContraceptive).toEqual([]);
    expect(m.byDiagnosis).toEqual([]);
    expect(m.byProblems).toEqual([]);
    expect(m.byNewDiagnosis).toEqual([]);
    expect(m.byReferral).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — empty input
// ---------------------------------------------------------------------------
describe("calculateMetrics — empty input", () => {
  it("returns the same shape as getEmptyMetrics for an empty array", () => {
    const m = calculateMetrics([]);
    expect(m.totalConsultations).toBe(0);
    expect(m.averageAge).toBe(0);
    expect(m.bySex).toEqual([]);
    expect(m.byAgeRange).toEqual([]);
    expect(m.byReferral).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — totalConsultations
// ---------------------------------------------------------------------------
describe("calculateMetrics — totalConsultations", () => {
  it("counts all consultations regardless of field values", () => {
    const m = calculateMetrics([
      makeMGFConsultation(),
      makeMGFConsultation(),
      makeMGFConsultation(),
    ]);
    expect(m.totalConsultations).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — age averaging
// ---------------------------------------------------------------------------
describe("calculateMetrics — age averaging", () => {
  it("computes average for years unit", () => {
    const m = calculateMetrics([makeMGFConsultation({ age: 30, age_unit: "years" })]);
    expect(m.averageAge).toBe(30);
  });

  it("converts months to years for averaging (24 months → 2 years)", () => {
    const m = calculateMetrics([makeMGFConsultation({ age: 24, age_unit: "months" })]);
    expect(m.averageAge).toBe(2);
  });

  it("converts weeks to years for averaging (52.1429 weeks/year)", () => {
    const m = calculateMetrics([makeMGFConsultation({ age: 104, age_unit: "weeks" })]);
    expect(m.averageAge).toBeCloseTo(104 / 52.1429, 2);
  });

  it("converts days to years for averaging (365.25 days/year)", () => {
    const m = calculateMetrics([makeMGFConsultation({ age: 730, age_unit: "days" })]);
    expect(m.averageAge).toBeCloseTo(730 / 365.25, 2);
  });

  it("excludes records with null age from the average", () => {
    const m = calculateMetrics([makeMGFConsultation({ age: null, age_unit: "years" })]);
    expect(m.averageAge).toBe(0);
  });

  it("excludes records with null age_unit from the average", () => {
    const m = calculateMetrics([makeMGFConsultation({ age: 30, age_unit: null })]);
    expect(m.averageAge).toBe(0);
  });

  it("averages across multiple records ignoring those with null age", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ age: 30, age_unit: "years" }),
      makeMGFConsultation({ age: null, age_unit: "years" }),
      makeMGFConsultation({ age: 10, age_unit: "years" }),
    ]);
    // Only the 30-year and 10-year records count → (30+10)/2 = 20
    expect(m.averageAge).toBe(20);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — age range buckets
// ---------------------------------------------------------------------------
describe("calculateMetrics — byAgeRange", () => {
  it.each([
    [0, "0-17"],
    [17, "0-17"],
    [18, "18-44"],
    [44, "18-44"],
    [45, "45-64"],
    [64, "45-64"],
    [65, "65+"],
    [100, "65+"],
  ])("age %i years falls into bucket %s", (age, expectedRange) => {
    const m = calculateMetrics([makeMGFConsultation({ age, age_unit: "years" })]);
    expect(m.byAgeRange).toContainEqual({ range: expectedRange, count: 1 });
  });

  it("omits buckets with zero count from byAgeRange", () => {
    const m = calculateMetrics([makeMGFConsultation({ age: 30, age_unit: "years" })]);
    const ranges = m.byAgeRange.map((b) => b.range);
    expect(ranges).not.toContain("0-17");
    expect(ranges).not.toContain("45-64");
    expect(ranges).not.toContain("65+");
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — bySex
// ---------------------------------------------------------------------------
describe("calculateMetrics — bySex", () => {
  it("counts by sex value", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ sex: "f" }),
      makeMGFConsultation({ sex: "f" }),
      makeMGFConsultation({ sex: "m" }),
    ]);
    expect(m.bySex).toContainEqual({ sex: "f", count: 2 });
    expect(m.bySex).toContainEqual({ sex: "m", count: 1 });
  });

  it("skips records with null sex", () => {
    const m = calculateMetrics([makeMGFConsultation({ sex: null })]);
    expect(m.bySex).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — byType (with label lookup)
// ---------------------------------------------------------------------------
describe("calculateMetrics — byType", () => {
  it("resolves known type values to their Portuguese labels", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ type: "SA" }),
      makeMGFConsultation({ type: "AM" }),
    ]);
    const sa = m.byType.find((t) => t.type === "SA");
    const am = m.byType.find((t) => t.type === "AM");
    expect(sa?.label).toBe("Saúde Adulto");
    expect(am?.label).toBe("Acto Médico");
  });

  it("sorts byType descending by count", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ type: "SA" }),
      makeMGFConsultation({ type: "SA" }),
      makeMGFConsultation({ type: "AM" }),
    ]);
    expect(m.byType[0].type).toBe("SA");
    expect(m.byType[0].count).toBe(2);
    expect(m.byType[1].type).toBe("AM");
    expect(m.byType[1].count).toBe(1);
  });

  it("skips records with null type", () => {
    const m = calculateMetrics([makeMGFConsultation({ type: null })]);
    expect(m.byType).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — byPresential (bool → string key)
// ---------------------------------------------------------------------------
describe("calculateMetrics — byPresential", () => {
  it("maps true to key 'true'", () => {
    const m = calculateMetrics([makeMGFConsultation({ presential: true })]);
    expect(m.byPresential).toContainEqual({ presential: "true", count: 1 });
  });

  it("maps false to key 'false'", () => {
    const m = calculateMetrics([makeMGFConsultation({ presential: false })]);
    expect(m.byPresential).toContainEqual({ presential: "false", count: 1 });
  });

  it("skips null presential", () => {
    const m = calculateMetrics([makeMGFConsultation({ presential: null })]);
    expect(m.byPresential).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — phoneConsultations (non-presential, excluding AM)
// ---------------------------------------------------------------------------
describe("calculateMetrics — phoneConsultations", () => {
  it("counts non-presential consultations that are not AM", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ presential: false, type: "SA" }),
      makeMGFConsultation({ presential: false, type: "DA" }),
    ]);
    expect(m.phoneConsultations).toBe(2);
  });

  it("excludes non-presential AM from phone consultations but not from byPresential", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ presential: false, type: "AM" }),
      makeMGFConsultation({ presential: false, type: "SA" }),
    ]);
    expect(m.phoneConsultations).toBe(1);
    expect(m.byPresential).toContainEqual({ presential: "false", count: 2 });
  });

  it("excludes presential consultations", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ presential: true, type: "SA" }),
    ]);
    expect(m.phoneConsultations).toBe(0);
  });

  it("excludes consultations with null presential", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ presential: null, type: "SA" }),
    ]);
    expect(m.phoneConsultations).toBe(0);
  });

  it("counts non-presential consultations without a type", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ presential: false, type: null }),
    ]);
    expect(m.phoneConsultations).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — byLocation
// ---------------------------------------------------------------------------
describe("calculateMetrics — byLocation", () => {
  it("counts by location string", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ location: "CS" }),
      makeMGFConsultation({ location: "CS" }),
      makeMGFConsultation({ location: "domicílio" }),
    ]);
    expect(m.byLocation).toContainEqual({ location: "CS", count: 2 });
    expect(m.byLocation).toContainEqual({ location: "domicílio", count: 1 });
  });

  it("skips null location", () => {
    const m = calculateMetrics([makeMGFConsultation({ location: null })]);
    expect(m.byLocation).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — byAutonomy
// ---------------------------------------------------------------------------
describe("calculateMetrics — byAutonomy", () => {
  it("counts by autonomy string", () => {
    const m = calculateMetrics([makeMGFConsultation({ autonomy: "total" })]);
    expect(m.byAutonomy).toContainEqual({ autonomy: "total", count: 1 });
  });

  it("skips null autonomy", () => {
    const m = calculateMetrics([makeMGFConsultation({ autonomy: null })]);
    expect(m.byAutonomy).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — bySmoker
// ---------------------------------------------------------------------------
describe("calculateMetrics — bySmoker", () => {
  it("counts by smoker value", () => {
    const m = calculateMetrics([makeMGFConsultation({ smoker: "sim" })]);
    expect(m.bySmoker).toContainEqual({ smoker: "sim", count: 1 });
  });

  it("skips null smoker", () => {
    const m = calculateMetrics([makeMGFConsultation({ smoker: null })]);
    expect(m.bySmoker).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — byVaccinationPlan / byAlcohol / byDrugs (boolean)
// ---------------------------------------------------------------------------
describe("calculateMetrics — boolean fields (vaccinationPlan, alcohol, drugs)", () => {
  it("maps vaccination_plan true → 'true' key", () => {
    const m = calculateMetrics([makeMGFConsultation({ vaccination_plan: true })]);
    expect(m.byVaccinationPlan).toContainEqual({ vaccinationPlan: "true", count: 1 });
  });

  it("maps vaccination_plan false → 'false' key", () => {
    const m = calculateMetrics([makeMGFConsultation({ vaccination_plan: false })]);
    expect(m.byVaccinationPlan).toContainEqual({ vaccinationPlan: "false", count: 1 });
  });

  it("skips null vaccination_plan", () => {
    const m = calculateMetrics([makeMGFConsultation({ vaccination_plan: null })]);
    expect(m.byVaccinationPlan).toEqual([]);
  });

  it("maps alcohol true → 'true' key", () => {
    const m = calculateMetrics([makeMGFConsultation({ alcohol: true })]);
    expect(m.byAlcohol).toContainEqual({ alcohol: "true", count: 1 });
  });

  it("maps drugs false → 'false' key", () => {
    const m = calculateMetrics([makeMGFConsultation({ drugs: false })]);
    expect(m.byDrugs).toContainEqual({ drugs: "false", count: 1 });
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — byFamilyType, bySchoolLevel, byProfessionalSituation
// ---------------------------------------------------------------------------
describe("calculateMetrics — demographic string fields", () => {
  it("counts family_type", () => {
    const m = calculateMetrics([makeMGFConsultation({ family_type: "nuclear" })]);
    expect(m.byFamilyType).toContainEqual({ familyType: "nuclear", count: 1 });
  });

  it("counts school_level", () => {
    const m = calculateMetrics([makeMGFConsultation({ school_level: "university" })]);
    expect(m.bySchoolLevel).toContainEqual({ schoolLevel: "university", count: 1 });
  });

  it("counts professional_situation", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ professional_situation: "employed" }),
    ]);
    expect(m.byProfessionalSituation).toContainEqual({
      professionalSituation: "employed",
      count: 1,
    });
  });

  it("skips null values", () => {
    const m = calculateMetrics([makeMGFConsultation()]);
    expect(m.byFamilyType).toEqual([]);
    expect(m.bySchoolLevel).toEqual([]);
    expect(m.byProfessionalSituation).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — JSONB details: own_list
// ---------------------------------------------------------------------------
describe("calculateMetrics — byOwnList (details.own_list)", () => {
  it("maps truthy own_list to 'true' key", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { own_list: true } }),
    ]);
    expect(m.byOwnList).toContainEqual({ ownList: "true", count: 1 });
  });

  it("maps falsy own_list to 'false' key", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { own_list: false } }),
    ]);
    expect(m.byOwnList).toContainEqual({ ownList: "false", count: 1 });
  });

  it("skips when details is null", () => {
    const m = calculateMetrics([makeMGFConsultation({ details: null })]);
    expect(m.byOwnList).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — JSONB details: contraceptive
// ---------------------------------------------------------------------------
describe("calculateMetrics — byContraceptive (details.contraceptive)", () => {
  it("counts string contraceptive values", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { contraceptive: "pill" } }),
      makeMGFConsultation({ details: { contraceptive: "pill" } }),
      makeMGFConsultation({ details: { contraceptive: "diu" } }),
    ]);
    expect(m.byContraceptive).toContainEqual({ contraceptive: "pill", count: 2 });
    expect(m.byContraceptive).toContainEqual({ contraceptive: "diu", count: 1 });
  });

  it("sorts byContraceptive descending by count", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { contraceptive: "pill" } }),
      makeMGFConsultation({ details: { contraceptive: "pill" } }),
      makeMGFConsultation({ details: { contraceptive: "diu" } }),
    ]);
    expect(m.byContraceptive[0].contraceptive).toBe("pill");
    expect(m.byContraceptive[1].contraceptive).toBe("diu");
  });

  it("skips non-string contraceptive values", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { contraceptive: 42 } }),
    ]);
    expect(m.byContraceptive).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — JSONB details: new_contraceptive
// ---------------------------------------------------------------------------
describe("calculateMetrics — byNewContraceptive (details.new_contraceptive)", () => {
  it("uses the string value as key when new_contraceptive is a string", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { new_contraceptive: "diu" } }),
    ]);
    expect(m.byNewContraceptive).toContainEqual({ newContraceptive: "diu", count: 1 });
  });

  it("uses 'Sim' as key when new_contraceptive is a non-string truthy value", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { new_contraceptive: true } }),
    ]);
    expect(m.byNewContraceptive).toContainEqual({ newContraceptive: "Sim", count: 1 });
  });

  it("skips falsy new_contraceptive", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { new_contraceptive: false } }),
    ]);
    expect(m.byNewContraceptive).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — JSONB details: diagnosis / problems / new_diagnosis
// ---------------------------------------------------------------------------
describe("calculateMetrics — code arrays (diagnosis, problems, new_diagnosis)", () => {
  it("counts each code in the diagnosis array", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { diagnosis: ["A01", "B02"] } }),
      makeMGFConsultation({ details: { diagnosis: ["A01"] } }),
    ]);
    expect(m.byDiagnosis).toContainEqual({ code: "A01", count: 2 });
    expect(m.byDiagnosis).toContainEqual({ code: "B02", count: 1 });
  });

  it("trims whitespace from diagnosis codes", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { diagnosis: [" A01 "] } }),
    ]);
    expect(m.byDiagnosis).toContainEqual({ code: "A01", count: 1 });
  });

  it("sorts byDiagnosis descending by count", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { diagnosis: ["A01", "B02"] } }),
      makeMGFConsultation({ details: { diagnosis: ["A01"] } }),
    ]);
    expect(m.byDiagnosis[0].code).toBe("A01");
  });

  it("handles null diagnosis gracefully (no entries added)", () => {
    const m = calculateMetrics([makeMGFConsultation({ details: { diagnosis: null } })]);
    expect(m.byDiagnosis).toEqual([]);
  });

  it("counts problems array codes", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { problems: ["P01"] } }),
    ]);
    expect(m.byProblems).toContainEqual({ code: "P01", count: 1 });
  });

  it("counts new_diagnosis array codes", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { new_diagnosis: ["N01"] } }),
    ]);
    expect(m.byNewDiagnosis).toContainEqual({ code: "N01", count: 1 });
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — JSONB details: referral with motives (ReferrenceEntry[] format)
// ---------------------------------------------------------------------------
describe("calculateMetrics — byReferral (details.referrence)", () => {
  it("counts each referrence type from the referrence array", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { referrence: [{ urgencia: [] }] } }),
      makeMGFConsultation({ details: { referrence: [{ urgencia: [] }] } }),
      makeMGFConsultation({ details: { referrence: [{ ivg: [] }] } }),
    ]);
    const urgencia = m.byReferral.find((r) => r.referral === "urgencia");
    const ivg = m.byReferral.find((r) => r.referral === "ivg");
    expect(urgencia?.count).toBe(2);
    expect(ivg?.count).toBe(1);
  });

  it("includes a label from the referrence field options", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { referrence: [{ urgencia: [] }] } }),
    ]);
    const entry = m.byReferral.find((r) => r.referral === "urgencia");
    expect(entry?.label).toBe("Serviço de Urgência");
  });

  it("tracks motives from paired entry value per referral type", () => {
    // Each { specialty: string[] } entry pairs a specialty with its ICPC-2 motives.
    const m = calculateMetrics([
      makeMGFConsultation({
        details: { referrence: [{ urgencia: ["A01"] }, { ivg: ["B02"] }] },
      }),
    ]);
    const urgencia = m.byReferral.find((r) => r.referral === "urgencia");
    const ivg = m.byReferral.find((r) => r.referral === "ivg");
    expect(urgencia?.motives).toContainEqual({ code: "A01", count: 1 });
    expect(ivg?.motives).toContainEqual({ code: "B02", count: 1 });
  });

  it("tracks multiple motives per referral entry", () => {
    const m = calculateMetrics([
      makeMGFConsultation({
        details: { referrence: [{ urgencia: ["A01", "B02"] }] },
      }),
    ]);
    const urgencia = m.byReferral.find((r) => r.referral === "urgencia");
    expect(urgencia?.motives).toContainEqual({ code: "A01", count: 1 });
    expect(urgencia?.motives).toContainEqual({ code: "B02", count: 1 });
  });

  it("aggregates motives across multiple consultations with same referral", () => {
    const m = calculateMetrics([
      makeMGFConsultation({
        details: { referrence: [{ urgencia: ["A01"] }] },
      }),
      makeMGFConsultation({
        details: { referrence: [{ urgencia: ["A01"] }] },
      }),
    ]);
    const entry = m.byReferral.find((r) => r.referral === "urgencia");
    expect(entry?.motives).toContainEqual({ code: "A01", count: 2 });
  });

  it("sorts byReferral descending by count", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { referrence: [{ urgencia: [] }] } }),
      makeMGFConsultation({ details: { referrence: [{ urgencia: [] }] } }),
      makeMGFConsultation({ details: { referrence: [{ ivg: [] }] } }),
    ]);
    expect(m.byReferral[0].referral).toBe("urgencia");
    expect(m.byReferral[1].referral).toBe("ivg");
  });

  it("returns empty motives array when referrence entry has no motives", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { referrence: [{ urgencia: [] }] } }),
    ]);
    const entry = m.byReferral.find((r) => r.referral === "urgencia");
    expect(entry?.motives).toEqual([]);
  });

  it("skips non-object values in the referrence array", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { referrence: [null, "not-an-object", { urgencia: [] }] } }),
    ]);
    // Only the object entry is counted; null and plain string are filtered
    expect(m.byReferral).toHaveLength(1);
    expect(m.byReferral[0].referral).toBe("urgencia");
  });

  it("handles null referrence gracefully", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { referrence: null } }),
    ]);
    expect(m.byReferral).toEqual([]);
  });

  it("empty motives array produces no motive entries in metrics", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { referrence: [{ urgencia: [] }] } }),
    ]);
    const entry = m.byReferral.find((r) => r.referral === "urgencia");
    // Empty array must not produce any motive counts
    expect(entry?.motives).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — JSONB details: citologia
// ---------------------------------------------------------------------------
describe("calculateMetrics — byCytologyDone (details.cytology_done)", () => {
  it("counts true/false under 'true'/'false' keys", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { cytology_done: true } }),
      makeMGFConsultation({ details: { cytology_done: true } }),
      makeMGFConsultation({ details: { cytology_done: false } }),
    ]);
    expect(m.byCytologyDone).toContainEqual({ cytologyDone: "true", count: 2 });
    expect(m.byCytologyDone).toContainEqual({ cytologyDone: "false", count: 1 });
  });

  it("skips unset and null values", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: {} }),
      makeMGFConsultation({ details: { cytology_done: null } }),
      makeMGFConsultation({ details: null }),
    ]);
    expect(m.byCytologyDone).toEqual([]);
  });
});

describe("calculateMetrics — byCytologyUpToDate (details.cytology_up_to_date)", () => {
  it("counts the option values", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { cytology_up_to_date: "sim" } }),
      makeMGFConsultation({ details: { cytology_up_to_date: "sim" } }),
      makeMGFConsultation({ details: { cytology_up_to_date: "N/A" } }),
    ]);
    expect(m.byCytologyUpToDate).toContainEqual({ cytologyUpToDate: "sim", count: 2 });
    expect(m.byCytologyUpToDate).toContainEqual({ cytologyUpToDate: "N/A", count: 1 });
  });

  it("skips unset and non-string values", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: {} }),
      makeMGFConsultation({ details: { cytology_up_to_date: 42 } }),
    ]);
    expect(m.byCytologyUpToDate).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — JSONB details: Idosos ≥ 65
// ---------------------------------------------------------------------------
describe.each([
  ["byFunctionalDependency", "functionalDependency", "functional_dependency", "dep_ligeira", "autonomo"],
  ["byHousingContext", "housingContext", "housing_context", "sozinho", "conjuge"],
  ["byCaregiver", "caregiver", "caregiver", "informal", "formal"],
  ["byPolypharmacy", "polypharmacy", "polypharmacy", "nao", "polimedicacao"],
] as const)("calculateMetrics — %s (details.%s)", (metric, prop, detail, a, b) => {
  const run = (rows: Array<Record<string, unknown> | null>) =>
    calculateMetrics(
      rows.map((details) =>
        makeMGFConsultation({ details: details as ConsultationMGFOverrides["details"] })
      )
    ) as unknown as Record<
      string,
      Array<Record<string, unknown>>
    >;

  it("counts the option values, most frequent first", () => {
    const m = run([{ [detail]: b }, { [detail]: a }, { [detail]: a }]);
    expect(m[metric]).toEqual([
      { [prop]: a, count: 2 },
      { [prop]: b, count: 1 },
    ]);
  });

  it("skips unset, null and non-string values", () => {
    const m = run([{}, null, { [detail]: null }, { [detail]: 42 }]);
    expect(m[metric]).toEqual([]);
  });
});

describe("calculateMetrics — bySocialVulnerability (details.social_vulnerability)", () => {
  it("counts each selected option once per consultation", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: { social_vulnerability: ["isolamento", "insuf_apoio"] } }),
      makeMGFConsultation({ details: { social_vulnerability: ["isolamento"] } }),
    ]);
    expect(m.bySocialVulnerability).toEqual([
      { socialVulnerability: "isolamento", count: 2 },
      { socialVulnerability: "insuf_apoio", count: 1 },
    ]);
  });

  it("skips unset, empty and non-array values", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ details: {} }),
      makeMGFConsultation({ details: { social_vulnerability: [] } }),
      makeMGFConsultation({ details: { social_vulnerability: "isolamento" } }),
    ]);
    expect(m.bySocialVulnerability).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Latest-per-NOC dedupe: patient-level metrics count each NOC once (latest
// consultation); consultation-level metrics keep counting the whole history.
// ---------------------------------------------------------------------------
describe("calculateMetrics — latest consultation per NOC", () => {
  const visit = (
    date: string,
    overrides: ConsultationMGFOverrides = {}
  ): ConsultationMGF =>
    makeMGFConsultation({ process_number: 100, date, ...overrides });

  it("keeps history metrics counting every consultation of a NOC", () => {
    const m = calculateMetrics([
      visit("2024-01-01", { sex: "f", type: "SA", presential: true }),
      visit("2024-02-01", { sex: "f", type: "SA", presential: true }),
      visit("2024-03-01", { sex: "f", type: "AM", presential: false }),
    ]);
    expect(m.totalConsultations).toBe(3);
    expect(m.byPresential).toContainEqual({ presential: "true", count: 2 });
    expect(m.byPresential).toContainEqual({ presential: "false", count: 1 });
  });

  it("counts sex, age ranges and average age once per NOC, using the latest visit", () => {
    const m = calculateMetrics([
      visit("2024-01-01", { sex: "m", age: 17, age_unit: "years" }),
      visit("2024-02-01", { sex: "f", age: 18, age_unit: "years" }),
      visit("2024-03-01", { sex: "f", age: 20, age_unit: "years" }),
    ]);
    expect(m.totalConsultations).toBe(3);
    expect(m.totalPatients).toBe(1);
    expect(m.bySex).toEqual([{ sex: "f", count: 1 }]);
    expect(m.byAgeRange).toEqual([{ range: "18-44", count: 1 }]);
    expect(m.averageAge).toBe(20);
  });

  it("never merges rows without a NOC and sums sex slices to totalPatients", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ process_number: null, sex: "f" }),
      makeMGFConsultation({ process_number: null, sex: "m" }),
      visit("2024-01-01", { sex: "f" }),
      visit("2024-02-01", { sex: "f" }),
    ]);
    expect(m.totalPatients).toBe(3);
    expect(m.bySex.reduce((sum, s) => sum + s.count, 0)).toBe(3);
  });

  it("keeps diagnosis, problems and referrals over the whole history", () => {
    const m = calculateMetrics([
      visit("2024-01-01", { details: { diagnosis: ["K86"] } }),
      visit("2024-02-01", { details: { diagnosis: ["K86"] } }),
    ]);
    expect(m.byDiagnosis).toEqual([{ code: "K86", count: 2 }]);
  });

  it("counts a NOC once on a deduped column metric, using its latest value", () => {
    const m = calculateMetrics([
      visit("2024-01-01", { smoker: "sim" }),
      visit("2024-06-01", { smoker: "nao" }),
      visit("2024-03-01", { smoker: "sim" }),
    ]);
    expect(m.bySmoker).toEqual([{ smoker: "nao", count: 1 }]);
  });

  it("dedupes the boolean and demographic column metrics", () => {
    const m = calculateMetrics([
      visit("2024-01-01", {
        vaccination_plan: false,
        alcohol: true,
        drugs: true,
        family_type: "nuclear",
        school_level: "basico",
        professional_situation: "desempregado",
      }),
      visit("2024-02-01", {
        vaccination_plan: true,
        alcohol: false,
        drugs: false,
        family_type: "monoparental",
        school_level: "superior",
        professional_situation: "empregado",
      }),
    ]);
    expect(m.byVaccinationPlan).toEqual([
      { vaccinationPlan: "true", count: 1 },
    ]);
    expect(m.byAlcohol).toEqual([{ alcohol: "false", count: 1 }]);
    expect(m.byDrugs).toEqual([{ drugs: "false", count: 1 }]);
    expect(m.byFamilyType).toEqual([{ familyType: "monoparental", count: 1 }]);
    expect(m.bySchoolLevel).toEqual([{ schoolLevel: "superior", count: 1 }]);
    expect(m.byProfessionalSituation).toEqual([
      { professionalSituation: "empregado", count: 1 },
    ]);
  });

  it("dedupes planeamento familiar metrics", () => {
    const m = calculateMetrics([
      visit("2024-01-01", {
        details: {
          contraceptive: "coc",
          new_contraceptive: "diu",
          cytology_done: false,
          cytology_up_to_date: "nao",
        },
      }),
      visit("2024-02-01", {
        details: {
          contraceptive: "diu",
          new_contraceptive: "implante",
          cytology_done: true,
          cytology_up_to_date: "sim",
        },
      }),
    ]);
    expect(m.byContraceptive).toEqual([{ contraceptive: "diu", count: 1 }]);
    expect(m.byNewContraceptive).toEqual([
      { newContraceptive: "implante", count: 1 },
    ]);
    expect(m.byCytologyDone).toEqual([{ cytologyDone: "true", count: 1 }]);
    expect(m.byCytologyUpToDate).toEqual([
      { cytologyUpToDate: "sim", count: 1 },
    ]);
  });

  it("dedupes the Idosos ≥ 65 metrics", () => {
    const m = calculateMetrics([
      visit("2024-01-01", {
        details: {
          functional_dependency: "grave",
          housing_context: "sozinho",
          caregiver: "nao",
          polypharmacy: "nao",
          social_vulnerability: ["isolamento"],
        },
      }),
      visit("2024-02-01", {
        details: {
          functional_dependency: "ligeira",
          housing_context: "familia",
          caregiver: "sim",
          polypharmacy: "sim",
          social_vulnerability: ["pobreza"],
        },
      }),
    ]);
    expect(m.byFunctionalDependency).toEqual([
      { functionalDependency: "ligeira", count: 1 },
    ]);
    expect(m.byHousingContext).toEqual([{ housingContext: "familia", count: 1 }]);
    expect(m.byCaregiver).toEqual([{ caregiver: "sim", count: 1 }]);
    expect(m.byPolypharmacy).toEqual([{ polypharmacy: "sim", count: 1 }]);
    expect(m.bySocialVulnerability).toEqual([
      { socialVulnerability: "pobreza", count: 1 },
    ]);
  });

  it("leaves a NOC out of a metric when its latest consultation has no value", () => {
    const m = calculateMetrics([
      visit("2024-01-01", { smoker: "sim" }),
      visit("2024-02-01", { smoker: null }),
    ]);
    expect(m.bySmoker).toEqual([]);
  });

  it("counts different NOCs separately", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ process_number: 1, smoker: "sim" }),
      makeMGFConsultation({ process_number: 2, smoker: "sim" }),
      makeMGFConsultation({ process_number: 2, smoker: "sim", date: "2023-01-01" }),
    ]);
    expect(m.bySmoker).toEqual([{ smoker: "sim", count: 2 }]);
  });
});

// ---------------------------------------------------------------------------
// calculateMetrics — História clínica: IMC (WHO buckets) and cancer screenings
// ---------------------------------------------------------------------------
describe("calculateMetrics — byImc (details.imc)", () => {
  const run = (values: unknown[]) =>
    calculateMetrics(
      values.map((imc) => makeMGFConsultation({ details: { imc } as ConsultationMGFOverrides["details"] }))
    ).byImc;

  it.each([
    [18.4, "under"],
    [18.5, "normal"],
    [24.9, "normal"],
    [25, "over"],
    [29.9, "over"],
    [30, "obese"],
    [42.3, "obese"],
  ])("buckets %s as %s", (value, bucket) => {
    expect(run([value])).toEqual([{ imc: bucket, count: 1 }]);
  });

  it("lists buckets in WHO order, skipping empty ones", () => {
    expect(run([31, 22, 22, 17])).toEqual([
      { imc: "under", count: 1 },
      { imc: "normal", count: 2 },
      { imc: "obese", count: 1 },
    ]);
  });

  it("leaves out missing, null, non-numeric and non-positive values", () => {
    expect(run([undefined, null, "abc", NaN, 0, -3])).toEqual([]);
  });

  it("counts a NOC once, using its latest consultation", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ process_number: 7, date: "2024-01-01", details: { imc: 33 } }),
      makeMGFConsultation({ process_number: 7, date: "2024-03-01", details: { imc: 24 } }),
    ]);
    expect(m.byImc).toEqual([{ imc: "normal", count: 1 }]);
  });

  it("leaves a NOC out when its latest consultation has no IMC", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ process_number: 7, date: "2024-01-01", details: { imc: 33 } }),
      makeMGFConsultation({ process_number: 7, date: "2024-03-01", details: {} }),
    ]);
    expect(m.byImc).toEqual([]);
  });
});

describe.each([
  ["byColorectalScreening", "colorectalScreening", "colorectal_screening"],
  ["byBreastScreening", "breastScreening", "breast_screening"],
] as const)("calculateMetrics — %s (details.%s)", (metric, prop, detail) => {
  const run = (values: unknown[]) =>
    calculateMetrics(
      values.map((v) => makeMGFConsultation({ details: { [detail]: v } as ConsultationMGFOverrides["details"] }))
    ) as unknown as Record<string, Array<Record<string, unknown>>>;

  it("counts sim / nao / N/A in that order, skipping empty ones", () => {
    expect(run(["N/A", "nao", "sim", "sim"])[metric]).toEqual([
      { [prop]: "sim", count: 2 },
      { [prop]: "nao", count: 1 },
      { [prop]: "N/A", count: 1 },
    ]);
  });

  it("does not count rows without the field or with unknown values", () => {
    expect(run([undefined, null, "", "talvez", 1])[metric]).toEqual([]);
  });

  it("counts a NOC once, using its latest consultation", () => {
    const m = calculateMetrics([
      makeMGFConsultation({ process_number: 9, date: "2024-01-01", details: { [detail]: "nao" } }),
      makeMGFConsultation({ process_number: 9, date: "2024-04-01", details: { [detail]: "sim" } }),
    ]) as unknown as Record<string, Array<Record<string, unknown>>>;
    expect(m[metric]).toEqual([{ [prop]: "sim", count: 1 }]);
  });
});

describe("getEmptyMetrics — História clínica", () => {
  it("starts the IMC and screening metrics empty", () => {
    const m = getEmptyMetrics();
    expect(m.byImc).toEqual([]);
    expect(m.byColorectalScreening).toEqual([]);
    expect(m.byBreastScreening).toEqual([]);
  });
});
