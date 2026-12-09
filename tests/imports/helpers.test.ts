import { describe, expect, it } from "vitest";

import {
  excelSerialToDate,
  getFieldByKey,
  isRowEmpty,
  mapImportRowToConsultation,
  parseCsvLine,
  summarizeImportErrors,
} from "@/imports/helpers";
import { mapHeaderToKey } from "@/imports/mapping";
import { EXCEL_EPOCH, MS_PER_DAY } from "@/imports/constants";

// ---------------------------------------------------------------------------
// parseCsvLine
// ---------------------------------------------------------------------------

describe("parseCsvLine", () => {
  it("splits plain comma-separated values", () => {
    expect(parseCsvLine("a,b,c")).toEqual(["a", "b", "c"]);
  });

  it("trims whitespace from each token", () => {
    expect(parseCsvLine(" a , b , c ")).toEqual(["a", "b", "c"]);
  });

  it("treats a quoted field containing a comma as a single value", () => {
    expect(parseCsvLine('"hello, world",b')).toEqual(["hello, world", "b"]);
  });

  it("unescapes doubled double-quotes inside a quoted field", () => {
    expect(parseCsvLine('"say ""hi"""')).toEqual(['say "hi"']);
  });

  it("handles a field that is just two escaped quotes", () => {
    expect(parseCsvLine('""')).toEqual([""]);
  });

  it("produces an empty trailing token for a trailing comma", () => {
    expect(parseCsvLine("a,b,")).toEqual(["a", "b", ""]);
  });

  it("returns a single empty-string element for an empty input", () => {
    expect(parseCsvLine("")).toEqual([""]);
  });

  it("handles multiple quoted fields in one line", () => {
    expect(parseCsvLine('"one, two","three, four",five')).toEqual([
      "one, two",
      "three, four",
      "five",
    ]);
  });
});

// ---------------------------------------------------------------------------
// isRowEmpty
// ---------------------------------------------------------------------------

describe("isRowEmpty", () => {
  it("returns true when all values are empty strings", () => {
    expect(isRowEmpty({ a: "", b: "" })).toBe(true);
  });

  it("returns true when all values are null", () => {
    expect(isRowEmpty({ a: null, b: null })).toBe(true);
  });

  it("returns true when values are a mix of null and empty strings", () => {
    expect(isRowEmpty({ a: null, b: "" })).toBe(true);
  });

  it("returns true when string values are whitespace-only", () => {
    expect(isRowEmpty({ a: "   ", b: "\t" })).toBe(true);
  });

  it("returns false when at least one value is non-empty", () => {
    expect(isRowEmpty({ a: "", b: "data" })).toBe(false);
  });

  it("returns false for a number value (non-string non-null)", () => {
    expect(isRowEmpty({ a: 0 })).toBe(false);
  });

  it("returns true for an empty row object", () => {
    expect(isRowEmpty({})).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// excelSerialToDate
// ---------------------------------------------------------------------------

describe("excelSerialToDate", () => {
  it("returns a Date instance", () => {
    expect(excelSerialToDate(1)).toBeInstanceOf(Date);
  });

  it("matches the expected date for a known serial using the same formula", () => {
    const serial = 45658; // a modern plausible serial
    const expected = new Date(EXCEL_EPOCH.getTime() + serial * MS_PER_DAY);
    const result = excelSerialToDate(serial);
    expect(result.getTime()).toBe(expected.getTime());
  });

  it("produces a later date for a higher serial", () => {
    const earlier = excelSerialToDate(100);
    const later = excelSerialToDate(200);
    expect(later.getTime()).toBeGreaterThan(earlier.getTime());
  });
});

// ---------------------------------------------------------------------------
// getFieldByKey
// ---------------------------------------------------------------------------

describe("getFieldByKey", () => {
  it("returns a field definition for a common field key", () => {
    const field = getFieldByKey("date");
    expect(field).toBeDefined();
    expect(field!.key).toBe("date");
  });

  it("returns a field definition for an MGF-specific field key", () => {
    const field = getFieldByKey("internship");
    expect(field).toBeDefined();
    expect(field!.key).toBe("internship");
  });

  it("returns undefined for an unknown key", () => {
    expect(getFieldByKey("nonexistent_field")).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// mapImportRowToConsultation — Planeamento Familiar citologia fields
// ---------------------------------------------------------------------------

describe("mapImportRowToConsultation — citologia", () => {
  const map = (row: Record<string, string>) =>
    mapImportRowToConsultation(row, Object.keys(row), "user", "spec", "MGF", 1)
      .details as Record<string, unknown>;

  it.each([
    ["Realização Citologia", "cytology_done"],
    ["Realizacao Citologia", "cytology_done"],
    ["Citologia Actualizada", "cytology_up_to_date"],
    ["Citologia Atualizada", "cytology_up_to_date"],
  ])("maps the %s header to %s", (header, key) => {
    expect(mapHeaderToKey(header)).toBe(key);
  });

  it.each([
    ["Sim", true],
    ["Não", false],
  ])("Realização Citologia %s → %s", (raw, expected) => {
    expect(map({ "Realização Citologia": raw }).cytology_done).toBe(expected);
  });

  it.each([
    ["Sim", "sim"],
    ["Não", "nao"],
    ["N/A", "N/A"],
    ["Não Aplicável", "N/A"],
  ])("Citologia Actualizada %s → %s", (raw, expected) => {
    expect(map({ "Citologia Actualizada": raw }).cytology_up_to_date).toBe(
      expected,
    );
  });

  it("leaves both unset for empty cells", () => {
    const details = map({ "Realização Citologia": "", "Citologia Actualizada": "" });
    expect(details.cytology_done).toBeUndefined();
    expect(details.cytology_up_to_date).toBeUndefined();
  });
});

describe("mapImportRowToConsultation — screening fields", () => {
  const map = (row: Record<string, string>) =>
    mapImportRowToConsultation(row, Object.keys(row), "user", "spec", "MGF", 1)
      .details as Record<string, unknown>;

  it.each([
    ["Rastreio Cancro Cólon e Recto", "colorectal_screening"],
    ["Rastreio Cancro Colon e Recto", "colorectal_screening"],
    ["Rastreio Cancro da Mama", "breast_screening"],
  ])("maps the %s header to %s", (header, key) => {
    expect(mapHeaderToKey(header)).toBe(key);
  });

  it.each([
    ["Sim", "sim"],
    ["Não", "nao"],
    ["N/A", "N/A"],
    ["Não Aplicável", "N/A"],
  ])("Rastreio %s → %s", (raw, expected) => {
    expect(map({ "Rastreio Cancro da Mama": raw }).breast_screening).toBe(expected);
    expect(map({ "Rastreio Cancro Cólon e Recto": raw }).colorectal_screening).toBe(
      expected,
    );
  });

  it("leaves both unset for empty cells", () => {
    const details = map({
      "Rastreio Cancro da Mama": "",
      "Rastreio Cancro Cólon e Recto": "",
    });
    expect(details.breast_screening).toBeUndefined();
    expect(details.colorectal_screening).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// mapImportRowToConsultation — MGF number fields beyond process_number/age
// ---------------------------------------------------------------------------

describe("mapImportRowToConsultation — IMC", () => {
  const map = (value: string | number) =>
    mapImportRowToConsultation({ IMC: value }, ["IMC"], "user", "spec", "MGF", 1);

  it("maps the IMC header to the imc field", () => {
    expect(mapHeaderToKey("IMC")).toBe("imc");
  });

  it.each([
    [24.5, 24.5],
    ["24.5", 24.5],
    [30, 30],
  ])("stores %j as the number %s in details", (raw, expected) => {
    expect((map(raw).details as Record<string, unknown>).imc).toBe(expected);
  });

  it("leaves imc unset for an empty cell", () => {
    expect((map("").details as Record<string, unknown>).imc).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// mapImportRowToConsultation — SM surveillance selects
// ---------------------------------------------------------------------------

describe("mapImportRowToConsultation — SM surveillance selects", () => {
  const history = (row: Record<string, string>) => {
    const details = mapImportRowToConsultation(
      row,
      Object.keys(row),
      "user",
      "spec",
      "MGF",
      1,
    ).details as { sm?: { history?: Record<string, unknown> } };
    return details.sm?.history ?? {};
  };

  it.each([
    ["Sim", "sim"],
    ["Não", "nao"],
    ["nao", "nao"],
    ["Desconhecido", "desconhecido"],
  ])("maps Gravidez Planeada %s to %s", (raw, expected) => {
    expect(history({ "SM - Gravidez Planeada": raw }).gravidez_planeada).toBe(
      expected,
    );
  });

  it("maps Consulta Pré-Concepcional by label", () => {
    expect(
      history({ "SM - Consulta Pré-Concepcional": "Desconhecido" })
        .consulta_pre_concepcional,
    ).toBe("desconhecido");
  });

  it("ignores 'Desconhecido' for Gravidez de Alto Risco (Sim/Não only)", () => {
    expect(
      history({ "SM - Gravidez de Alto Risco": "Desconhecido" }).alto_risco,
    ).toBeUndefined();
    expect(
      history({ "SM - Gravidez de Alto Risco": "Sim" }).alto_risco,
    ).toBe("sim");
  });
});

// ---------------------------------------------------------------------------
// mapImportRowToConsultation — Idosos ≥ 65 fields
// ---------------------------------------------------------------------------

describe("mapImportRowToConsultation — Idosos ≥ 65", () => {
  const map = (row: Record<string, string>) =>
    mapImportRowToConsultation(row, Object.keys(row), "user", "spec", "MGF", 1)
      .details as Record<string, unknown>;

  it.each([
    ["Grau Dependência Funcional", "Dependência Moderada", "functional_dependency", "dep_moderada"],
    ["Contexto Habitacional", "Vive com Familiares", "housing_context", "familiares"],
    ["Cuidador", "Necessita, mas não tem", "caregiver", "necessita_sem"],
    ["Polimedicação", "Polimedicação (≥ 5 fármacos)", "polypharmacy", "polimedicacao"],
    ["Polimedicação", "Não", "polypharmacy", "nao"],
  ])("%s: %s → %s=%s", (header, raw, key, expected) => {
    expect(map({ [header]: raw })[key]).toBe(expected);
  });

  it("also accepts the stored option value and unaccented headers", () => {
    expect(map({ "Grau Dependencia Funcional": "autonomo" }).functional_dependency).toBe(
      "autonomo",
    );
  });

  it("maps Vulnerabilidade Social labels to option values", () => {
    expect(
      map({ "Vulnerabilidade Social": "Isolamento; Insuficiência de Apoio" })
        .social_vulnerability,
    ).toEqual(["isolamento", "insuf_apoio"]);
  });

  it("keeps an unrecognised Vulnerabilidade Social item as typed so validation can flag it", () => {
    expect(
      map({ "Vulnerabilidade Social": "Isolamento; Banana" }).social_vulnerability,
    ).toEqual(["isolamento", "Banana"]);
  });

  it("leaves all five unset for empty cells", () => {
    const details = map({
      "Grau Dependência Funcional": "",
      "Contexto Habitacional": "",
      "Vulnerabilidade Social": "",
      Cuidador: "",
      Polimedicação: "",
    });
    for (const key of [
      "functional_dependency",
      "housing_context",
      "social_vulnerability",
      "caregiver",
      "polypharmacy",
    ]) {
      expect(details[key]).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------------------
// mapImportRowToConsultation — type-specific multi-selects (HTA / DM / SA history)
// ---------------------------------------------------------------------------

describe("mapImportRowToConsultation — type-specific multi-selects", () => {
  const map = (row: Record<string, string>) =>
    mapImportRowToConsultation(row, Object.keys(row), "user", "spec", "MGF", 1)
      .details as Record<string, Record<string, Record<string, unknown>>>;

  it("maps HTA Medicamentos labels to option values", () => {
    expect(
      map({ "HTA - Medicamentos": "IECA; Diuréticos de Ansa" }).hta.history
        .medicamentos,
    ).toEqual(["ieca", "diur_ansa"]);
  });

  it("maps DM Complicações labels, accented or not", () => {
    expect(
      map({ "DM - Complicacoes": "Microvasculares; Macrovasculares" }).dm
        .history.complicacoes,
    ).toEqual(["microvasculares", "macrovascular"]);
  });

  it("accepts values already stored as option values", () => {
    expect(
      map({ "HTA - Medicamentos": "ieca" }).hta.history.medicamentos,
    ).toEqual(["ieca"]);
  });

  it("drops items that match no option, like type-specific selects do", () => {
    expect(
      map({ "HTA - Medicamentos": "IECA; Banana" }).hta.history
        .medicamentos,
    ).toEqual(["ieca"]);
  });
});

// ---------------------------------------------------------------------------
// summarizeImportErrors
// ---------------------------------------------------------------------------

describe("summarizeImportErrors", () => {
  it("returns undefined when there are no errors", () => {
    expect(summarizeImportErrors([])).toBeUndefined();
  });

  it("lists each distinct reason once", () => {
    const errors = [
      { index: 0, error: "Limite" },
      { index: 1, error: "Limite" },
      { index: 2, error: "Duplicada" },
    ];
    expect(summarizeImportErrors(errors)).toBe("Limite Duplicada");
  });

  it("caps the number of reasons shown", () => {
    const errors = ["a", "b", "c", "d"].map((error, index) => ({
      index,
      error,
    }));
    expect(summarizeImportErrors(errors)).toBe("a b c");
  });
});
