import { describe, expect, it } from "vitest";

import {
  getBooleanLabel,
  getMetricsImplicitFilters,
  getSexLabel,
  mapEnabledFieldsToDataFields,
} from "@/components/metrics/helpers";
import {
  CONSULTATIONS_ENABLED_FIELDS,
  METRICS_CONSULTATIONS_ENABLED_FIELDS,
  METRICS_GENERAL_ENABLED_FIELDS,
} from "@/constants";

// ---------------------------------------------------------------------------
// getSexLabel
// ---------------------------------------------------------------------------

describe("getSexLabel", () => {
  it('maps "m" to "Masculino"', () => {
    expect(getSexLabel("m")).toBe("Masculino");
  });

  it('maps "f" to "Feminino"', () => {
    expect(getSexLabel("f")).toBe("Feminino");
  });

  it('maps "other" to "Outro"', () => {
    expect(getSexLabel("other")).toBe("Outro");
  });

  it("passes through an unknown value unchanged", () => {
    expect(getSexLabel("unknown")).toBe("unknown");
  });
});

// ---------------------------------------------------------------------------
// mapEnabledFieldsToDataFields
// ---------------------------------------------------------------------------

describe("mapEnabledFieldsToDataFields", () => {
  it('maps "ageRange" to ["ageMin", "ageMax"]', () => {
    expect(mapEnabledFieldsToDataFields(["ageRange"])).toEqual([
      "ageMin",
      "ageMax",
    ]);
  });

  it('maps "dateRange" to ["dateFrom", "dateTo"]', () => {
    expect(mapEnabledFieldsToDataFields(["dateRange"])).toEqual([
      "dateFrom",
      "dateTo",
    ]);
  });

  it("maps each single-key field to itself", () => {
    const singleFields = [
      "year",
      "location",
      "internship",
      "sex",
      "autonomy",
      "processNumber",
      "type",
      "presential",
      "smoker",
      "contraceptive",
      "new_contraceptive",
      "cytology_done",
      "cytology_up_to_date",
      "family_type",
      "school_level",
      "profession",
      "vaccination_plan",
      "trimestre",
      "gravidez_planeada",
      "consulta_pre_concepcional",
      "alto_risco",
      "functional_dependency",
      "housing_context",
      "social_vulnerability",
      "caregiver",
      "polypharmacy",
    ] as const;

    for (const field of singleFields) {
      expect(mapEnabledFieldsToDataFields([field])).toEqual([field]);
    }
  });

  it("produces no output for unknown fields", () => {
    expect(mapEnabledFieldsToDataFields(["unknownField"])).toEqual([]);
  });

  it("handles a mix of known and unknown fields", () => {
    expect(
      mapEnabledFieldsToDataFields(["ageRange", "unknownField", "sex"])
    ).toEqual(["ageMin", "ageMax", "sex"]);
  });

  it("returns an empty array for an empty input", () => {
    expect(mapEnabledFieldsToDataFields([])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Geral / Unidade tabs are scoped to the specialty's main location
// ---------------------------------------------------------------------------

describe("getMetricsImplicitFilters", () => {
  it("scopes MGF metrics to the unit location", () => {
    expect(getMetricsImplicitFilters("mgf")).toEqual({ location: "unidade" });
  });

  it("returns no filters without a specialty", () => {
    expect(getMetricsImplicitFilters(undefined)).toEqual({});
  });
});

describe("Idosos ≥ 65 filters are enabled in the table and the Unidade metrics tab", () => {
  const ELDERLY = [
    "functional_dependency",
    "housing_context",
    "social_vulnerability",
    "caregiver",
    "polypharmacy",
  ];

  it.each([
    ["table", CONSULTATIONS_ENABLED_FIELDS],
    ["Unidade metrics", METRICS_CONSULTATIONS_ENABLED_FIELDS],
  ])("%s", (_name, fields) => {
    for (const key of ELDERLY) expect(fields).toContain(key);
  });
});

describe("metrics tab filter fields", () => {
  it.each([
    ["Geral", METRICS_GENERAL_ENABLED_FIELDS],
    ["Unidade", METRICS_CONSULTATIONS_ENABLED_FIELDS],
  ])("%s does not expose location or internship filters", (_name, fields) => {
    expect(fields).not.toContain("location");
    expect(fields).not.toContain("internship");
  });
});

// ---------------------------------------------------------------------------
// getBooleanLabel
// ---------------------------------------------------------------------------

describe("getBooleanLabel", () => {
  // Boolean metrics are keyed "true"/"false" by the metrics API.
  it('maps "true" to "Sim"', () => {
    expect(getBooleanLabel("true")).toBe("Sim");
  });

  it('maps "false" to "Não"', () => {
    expect(getBooleanLabel("false")).toBe("Não");
  });
});
