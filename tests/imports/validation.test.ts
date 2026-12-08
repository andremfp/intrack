import { describe, expect, it } from "vitest";

import { validateImportRow } from "@/imports/helpers";
import { MGF_FIELDS } from "@/constants";
import type { ConsultationInsert } from "@/lib/api/consultations";
import type { ImportRow, ValidationError } from "@/imports/types";

// ---------------------------------------------------------------------------
// validateImportRow
//
// Validation is one validator per field-type / concern, so the tests mirror
// that: one describe per validator. Everything is driven through the public
// validateImportRow on a *post-mapping* consultation — top-level fields (date,
// process_number, location, autonomy, sex, age, age_unit, specialty_year) sit
// on the object; specialty fields live under `details` as their parsed values
// (option values, arrays, booleans). rawRow + headers exercise the
// "raw value provided but failed to parse" branches.
// ---------------------------------------------------------------------------

function validate(
  consultation: Record<string, unknown>,
  rawRow?: ImportRow,
  headers?: string[],
): ValidationError[] {
  return validateImportRow(
    consultation as Partial<ConsultationInsert>,
    0,
    MGF_FIELDS,
    rawRow,
    headers,
  );
}

// True if any error targets `field` (optionally matching a message pattern).
function has(errors: ValidationError[], field: string, re?: RegExp): boolean {
  return errors.some((e) => e.field === field && (!re || re.test(e.message)));
}

describe("validateImportRow — required fields", () => {
  it("flags a missing always-required field (Local)", () => {
    expect(has(validate({ details: {} }), "location", /obrigatório/)).toBe(true);
  });

  it("does not flag a required field that is present", () => {
    expect(has(validate({ location: "unidade", details: {} }), "location")).toBe(
      false,
    );
  });

  it("requires Tipologia only when Local is Unidade de Saúde", () => {
    expect(
      has(validate({ location: "unidade", details: {} }), "type", /obrigatório/),
    ).toBe(true);
    expect(has(validate({ location: "urgência", details: {} }), "type")).toBe(
      false,
    );
  });

  it("requires Estágio only when Local is not Unidade de Saúde", () => {
    expect(
      has(
        validate({ location: "urgência", details: {} }),
        "internship",
        /obrigatório/,
      ),
    ).toBe(true);
    expect(
      has(validate({ location: "unidade", details: {} }), "internship"),
    ).toBe(false);
  });
});

describe("validateImportRow — visibility constraints", () => {
  it("flags a value on a field not visible in this context (Tipologia on Urgência)", () => {
    expect(
      has(
        validate({ location: "urgência", details: { type: "SA" } }),
        "type",
        /não permitido/,
      ),
    ).toBe(true);
  });

  it("allows the same field when it is visible (Tipologia on Unidade)", () => {
    expect(
      has(
        validate({ location: "unidade", details: { type: "SA" } }),
        "type",
        /não permitido/,
      ),
    ).toBe(false);
  });

  it("flags Estágio when Local is Unidade de Saúde", () => {
    expect(
      has(
        validate({ location: "unidade", details: { internship: "cardio" } }),
        "internship",
        /não permitido/,
      ),
    ).toBe(true);
  });
});

describe("validateImportRow — numeric constraints", () => {
  it("accepts age at the 0 and 150 boundaries", () => {
    expect(has(validate({ age: 0, details: {} }), "age")).toBe(false);
    expect(has(validate({ age: 150, details: {} }), "age")).toBe(false);
  });

  it("flags age above 150", () => {
    expect(has(validate({ age: 151, details: {} }), "age", /entre 0 e 150/)).toBe(
      true,
    );
  });

  it("flags a negative age", () => {
    expect(has(validate({ age: -1, details: {} }), "age")).toBe(true);
  });

  it("accepts a 9-digit process number", () => {
    expect(
      has(validate({ process_number: 123456789, details: {} }), "process_number"),
    ).toBe(false);
  });

  it("flags a process number with more than 9 digits", () => {
    expect(
      has(
        validate({ process_number: 1234567890, details: {} }),
        "process_number",
        /9 dígitos/,
      ),
    ).toBe(true);
  });

  it("flags a negative process number", () => {
    expect(
      has(
        validate({ process_number: -1, details: {} }),
        "process_number",
        /não negativo/,
      ),
    ).toBe(true);
  });

  it("flags a specialty year below 1", () => {
    expect(
      has(validate({ specialty_year: 0, details: {} }), "specialty_year", />= 1/),
    ).toBe(true);
  });
});

describe("validateImportRow — date", () => {
  it("accepts a valid ISO date", () => {
    expect(has(validate({ date: "2024-01-15", details: {} }), "date")).toBe(
      false,
    );
  });

  it("flags an unparseable date", () => {
    expect(
      has(
        validate({ date: "not-a-date", details: {} }),
        "date",
        /Formato de data inválido/,
      ),
    ).toBe(true);
  });
});

describe("validateImportRow — select / combobox fields", () => {
  it("accepts a valid option value (Autonomia)", () => {
    expect(
      has(
        validate({ location: "unidade", autonomy: "total", details: {} }),
        "autonomy",
        /Valor inválido/,
      ),
    ).toBe(false);
  });

  it("flags an invalid option value (Autonomia)", () => {
    expect(
      has(
        validate({ location: "unidade", autonomy: "bogus", details: {} }),
        "autonomy",
        /Valor inválido/,
      ),
    ).toBe(true);
  });

  it("flags a raw value that failed to parse to a valid option", () => {
    expect(
      has(
        validate({ location: "unidade", details: {} }, { Autonomia: "Inexistente" }, [
          "Autonomia",
        ]),
        "autonomy",
        /Valor inválido/,
      ),
    ).toBe(true);
  });
});

describe("validateImportRow — code-search fields (profession)", () => {
  // profession is optional and single-selection. Its default is [] (the
  // code-search default), so an empty value must validate; only genuinely
  // multiple values are an error.
  it("does not flag an empty profession as multiple selection", () => {
    expect(
      has(
        validate({ location: "unidade", details: { profession: [] } }),
        "profession",
      ),
    ).toBe(false);
  });

  it("accepts a single profession value", () => {
    expect(
      has(
        validate({ location: "unidade", details: { profession: "2611.1" } }),
        "profession",
      ),
    ).toBe(false);
  });

  it("flags a profession with more than one value", () => {
    expect(
      has(
        validate({
          location: "unidade",
          details: { profession: ["2611.1", "2655.0"] },
        }),
        "profession",
        /múltipla seleção/,
      ),
    ).toBe(true);
  });
});

describe("validateImportRow — text fields (length)", () => {
  it("flags a text field exceeding 20 characters (Outra Lista)", () => {
    expect(
      has(
        validate({
          location: "unidade",
          details: { own_list: false, other_list: "x".repeat(25) },
        }),
        "other_list",
        /não pode exceder 20/,
      ),
    ).toBe(true);
  });

  it("accepts a text field within 20 characters", () => {
    expect(
      has(
        validate({
          location: "unidade",
          details: { own_list: false, other_list: "Lista Dr. Silva" },
        }),
        "other_list",
      ),
    ).toBe(false);
  });
});

describe("validateImportRow — text-list fields (item length)", () => {
  it("flags a text-list item exceeding 100 characters (Doenças Crónicas)", () => {
    expect(
      has(
        validate({
          location: "unidade",
          details: { chronic_diseases: ["x".repeat(150)] },
        }),
        "chronic_diseases",
        /não pode exceder 100/,
      ),
    ).toBe(true);
  });

  it("accepts text-list items within 100 characters", () => {
    expect(
      has(
        validate({
          location: "unidade",
          details: { chronic_diseases: ["Diabetes", "Hipertensão"] },
        }),
        "chronic_diseases",
      ),
    ).toBe(false);
  });
});

describe("validateImportRow — boolean fields", () => {
  it("flags a raw boolean value that could not be parsed (Presencial)", () => {
    expect(
      has(
        validate({ location: "unidade", details: { presential: null } }, { Presencial: "Talvez" }, [
          "Presencial",
        ]),
        "presential",
        /Use "Sim"/,
      ),
    ).toBe(true);
  });

  it("does not flag a valid boolean", () => {
    expect(
      has(
        validate({ location: "unidade", details: { presential: true } }, { Presencial: "Sim" }, [
          "Presencial",
        ]),
        "presential",
        /Use "Sim"/,
      ),
    ).toBe(false);
  });
});

describe("validateImportRow — number range fields (min/max/integer)", () => {
  // The HTA history card is shared by HTA, SA and DM; DM prefixes keys with "hta_".
  const cases = [
    { type: "HTA", section: "history", pas: "ultima_pas", pad: "ultima_pad" },
    { type: "SA", section: "hta_history", pas: "ultima_pas", pad: "ultima_pad" },
    {
      type: "DM",
      section: "hta_history",
      pas: "hta_ultima_pas",
      pad: "hta_ultima_pad",
    },
  ];

  function row(type: string, section: string, key: string, value: unknown) {
    return {
      location: "unidade",
      details: {
        type,
        [type.toLowerCase()]: { [section]: { [key]: value } },
      },
    };
  }

  describe.each(cases)("$type row", ({ type, section, pas, pad }) => {
    it.each([0, 120, 230])("accepts %s", (value) => {
      expect(has(validate(row(type, section, pas, value)), pas)).toBe(false);
      expect(has(validate(row(type, section, pad, value)), pad)).toBe(false);
    });

    it.each([-1, 231, 120.5])("flags %s", (value) => {
      expect(
        has(validate(row(type, section, pas, value)), pas, /inteiro entre 0 e 230/),
      ).toBe(true);
      expect(has(validate(row(type, section, pad, value)), pad)).toBe(true);
    });

    it("does not flag an empty value — the field is optional", () => {
      expect(has(validate(row(type, section, pas, null)), pas)).toBe(false);
      expect(has(validate(row(type, section, pas, undefined)), pas)).toBe(false);
    });
  });

  it("skips the check when the row is of another consultation type", () => {
    const other = row("PF", "history", "ultima_pas", 999);
    expect(has(validate(other), "ultima_pas")).toBe(false);
  });
});

describe("validateImportRow — IMC (0–50, max 1 decimal)", () => {
  const imcRow = (value: unknown) => ({
    location: "unidade",
    details: { imc: value },
  });

  it.each([0, 24, 24.5, 50])("accepts %s", (value) => {
    expect(has(validate(imcRow(value)), "imc")).toBe(false);
  });

  it.each([24.55, 51, -1])("flags %s", (value) => {
    expect(has(validate(imcRow(value)), "imc", /1 casa decimal entre 0 e 50/)).toBe(
      true,
    );
  });

  it("does not flag an empty value — the field is optional", () => {
    expect(has(validate(imcRow(null)), "imc")).toBe(false);
  });
});

describe("validateImportRow — fixed-format fields (pattern)", () => {
  // Type-specific values live nested under details[type][section][field].
  function smRow(semanas: unknown) {
    return {
      location: "unidade",
      sex: "f",
      details: {
        type: "SM",
        sm: { history: { trimestre: "1t", semanas } },
      },
    };
  }

  it.each(["1+0", "30+5", "42+6"])("accepts a valid Semanas value (%s)", (value) => {
    expect(has(validate(smRow(value)), "semanas")).toBe(false);
  });

  it.each(["0+0", "43+0", "30+7", "30x5", "30"])(
    "flags an invalid Semanas value (%s)",
    (value) => {
      expect(has(validate(smRow(value)), "semanas", /formato/i)).toBe(true);
    },
  );

  it("does not flag an empty Semanas value — the field is optional", () => {
    expect(has(validate(smRow(null)), "semanas")).toBe(false);
    expect(has(validate(smRow("")), "semanas")).toBe(false);
  });

  it("skips the check when the Saúde Materna section is hidden (sex = m)", () => {
    const row = { ...smRow("30x5"), sex: "m" };
    expect(has(validate(row), "semanas")).toBe(false);
  });

  it("skips the check when the row is of another consultation type", () => {
    const row = {
      location: "unidade",
      sex: "f",
      details: { type: "SA", sm: { history: { semanas: "30x5" } } },
    };
    expect(has(validate(row), "semanas")).toBe(false);
  });
});

describe("validateImportRow — SM surveillance fields", () => {
  function smField(key: string, value: unknown) {
    return {
      location: "unidade",
      sex: "f",
      details: { type: "SM", sm: { history: { trimestre: "1t", [key]: value } } },
    };
  }

  it.each(["1+0", "8+3", "42+6"])("accepts IG na 1ª Consulta %s", (value) => {
    expect(has(validate(smField("ig_primeira_consulta", value)), "ig_primeira_consulta")).toBe(false);
  });

  it.each(["0+0", "43+0", "8x3", "08+3"])("flags IG na 1ª Consulta %s", (value) => {
    expect(
      has(validate(smField("ig_primeira_consulta", value)), "ig_primeira_consulta", /formato/i),
    ).toBe(true);
  });

  it.each([0, 6, 50])("accepts Nº Consultas Vigilância %s", (value) => {
    expect(has(validate(smField("n_consultas_vigilancia", value)), "n_consultas_vigilancia")).toBe(false);
  });

  it.each([-1, 51, 2.5])("flags Nº Consultas Vigilância %s", (value) => {
    expect(
      has(validate(smField("n_consultas_vigilancia", value)), "n_consultas_vigilancia", /inteiro entre 0 e 50/),
    ).toBe(true);
  });

  it("does not flag empty values — the fields are optional", () => {
    for (const key of [
      "ig_primeira_consulta",
      "n_consultas_vigilancia",
      "gravidez_planeada",
      "consulta_pre_concepcional",
      "alto_risco",
    ]) {
      expect(has(validate(smField(key, null)), key)).toBe(false);
    }
  });
});

describe("validateImportRow — citologia (optional, same visibility as Contraceptivo)", () => {
  const pf = (details: Record<string, unknown>, sex = "f") => ({
    location: "unidade",
    sex,
    details,
  });

  it("accepts valid values", () => {
    expect(
      validate(pf({ cytology_done: true, cytology_up_to_date: "N/A" })).filter(
        (e) => e.field.startsWith("cytology"),
      ),
    ).toEqual([]);
  });

  it("does not flag empty values — both fields are optional", () => {
    expect(has(validate(pf({})), "cytology_done")).toBe(false);
    expect(has(validate(pf({})), "cytology_up_to_date")).toBe(false);
  });

  it("flags an unparseable Realização Citologia cell", () => {
    const errors = validate(
      pf({}),
      { "Realização Citologia": "talvez" },
      ["Realização Citologia"],
    );
    expect(has(errors, "cytology_done")).toBe(true);
  });

  it("flags an unknown Citologia Actualizada option", () => {
    expect(has(validate(pf({ cytology_up_to_date: "talvez" })), "cytology_up_to_date")).toBe(true);
  });
});

describe("validateImportRow — Idosos >= 65 card (visible only for 65+ years in a unidade)", () => {
  const row = (age: number, age_unit = "years", location = "unidade") => ({
    location,
    age,
    age_unit,
    details: { functional_dependency: "dep_ligeira", social_vulnerability: ["isolamento"] },
  });

  it("accepts the card for a 70-year-old in a unidade", () => {
    const errors = validate(row(70));
    expect(has(errors, "functional_dependency")).toBe(false);
    expect(has(errors, "social_vulnerability")).toBe(false);
  });

  it("rejects the card below 65 years", () => {
    expect(
      has(validate(row(50)), "functional_dependency", /não permitido/),
    ).toBe(true);
  });

  it("rejects the card when the age is not in years or the location is not a unidade", () => {
    expect(has(validate(row(780, "months")), "functional_dependency")).toBe(true);
    expect(has(validate(row(70, "years", "urgência")), "functional_dependency")).toBe(true);
  });
});

describe("validateImportRow — Idosos ≥ 65 option values", () => {
  const elderly = (details: Record<string, unknown>) => ({
    location: "unidade",
    age: 70,
    age_unit: "years",
    details,
  });

  it("accepts valid options, including a multi-select", () => {
    const errors = validate(
      elderly({
        functional_dependency: "autonomo",
        caregiver: "formal",
        social_vulnerability: ["isolamento", "outro"],
      }),
    );
    expect(errors.filter((e) => /functional|caregiver|social/.test(e.field))).toEqual([]);
  });

  it("flags an invalid single-select value", () => {
    expect(has(validate(elderly({ housing_context: "castelo" })), "housing_context")).toBe(true);
  });

  it("flags each invalid Vulnerabilidade Social item", () => {
    const errors = validate(elderly({ social_vulnerability: ["isolamento", "Banana"] }));
    expect(has(errors, "social_vulnerability", /Banana/)).toBe(true);
  });

  it("does not flag an empty Vulnerabilidade Social", () => {
    expect(has(validate(elderly({ social_vulnerability: [] })), "social_vulnerability")).toBe(false);
  });
});

describe("validateImportRow — screening fields (visible only for 40-76 years)", () => {
  const row = (age: number, details: Record<string, unknown>, age_unit = "years") => ({
    location: "domicilio",
    sex: "m",
    age,
    age_unit,
    details,
  });
  const both = { colorectal_screening: "sim", breast_screening: "N/A" };

  it("accepts valid options from 40 to 76 years, any sex and location", () => {
    for (const age of [40, 76]) {
      const errors = validate(row(age, both));
      expect(has(errors, "colorectal_screening")).toBe(false);
      expect(has(errors, "breast_screening")).toBe(false);
    }
  });

  it("rejects the fields outside the age range or when the age is not in years", () => {
    expect(has(validate(row(39, both)), "breast_screening", /não permitido/)).toBe(true);
    expect(has(validate(row(77, both)), "colorectal_screening")).toBe(true);
    expect(has(validate(row(600, both, "months")), "breast_screening")).toBe(true);
  });

  it("flags an unknown option and ignores empty values", () => {
    expect(has(validate(row(50, { breast_screening: "talvez" })), "breast_screening")).toBe(true);
    expect(has(validate(row(50, {})), "breast_screening")).toBe(false);
  });
});
