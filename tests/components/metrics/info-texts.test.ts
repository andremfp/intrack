import { describe, expect, it } from "vitest";

import { METRICS_INFO } from "@/components/metrics/info-texts";

const bullets = (text: string) =>
  text.split("\n").filter((line) => line.startsWith("• "));

describe("METRICS_INFO — bullet lists", () => {
  it.each([
    ["unitPatientField", METRICS_INFO.unitPatientField("Álcool")],
    ["unitHta", METRICS_INFO.unitHta("por complicação")],
    ["unitHtaBp", METRICS_INFO.unitHtaBp],
    ["unitHtaMedicationCount", METRICS_INFO.unitHtaMedicationCount],
    ["unitDm", METRICS_INFO.unitDm("por complicação")],
    ["unitDmHbA1c", METRICS_INFO.unitDmHbA1c],
    ["unitSm", METRICS_INFO.unitSm("por gravidez planeada")],
  ])("%s lists its rules as bullets", (_name, text) => {
    expect(bullets(text).length).toBeGreaterThanOrEqual(2);
  });

  it("explains the blood pressure classes one per bullet", () => {
    const lines = bullets(METRICS_INFO.unitHtaBp);
    expect(lines.some((l) => /controlada/i.test(l) && /≤ 120/.test(l))).toBe(true);
    expect(lines.some((l) => /≥ 140/.test(l))).toBe(true);
    expect(lines.some((l) => /elevada/i.test(l))).toBe(true);
  });

  it("lists the HbA1c classes one per bullet", () => {
    expect(bullets(METRICS_INFO.unitDmHbA1c).length).toBeGreaterThanOrEqual(3);
  });

  it("says HTA medication count leaves out patients on no medication", () => {
    expect(METRICS_INFO.unitHtaMedicationCount).toMatch(/sem medicação/i);
  });
});

describe("METRICS_INFO — consultation-level trimestre", () => {
  it("counts consultations of Saúde Materna, not patients", () => {
    expect(METRICS_INFO.unitSmConsultations("Trimestre")).toMatch(/consultas/i);
    expect(METRICS_INFO.unitSmConsultations("Trimestre")).not.toMatch(
      /Utentes \(NOC\)/
    );
  });
});
