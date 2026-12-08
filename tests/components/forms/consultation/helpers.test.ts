import { describe, expect, it, vi } from "vitest";
import {
  buildFieldRuleContext,
  clearHiddenFieldValues,
  validateForm,
  getFieldsThatWouldBeCleared,
} from "@/components/forms/consultation/helpers";
import type { FormValues } from "@/hooks/consultations/types";
import {
  ELDERLY_MIN_AGE_YEARS,
  MGF_FIELDS,
  MGF_CONSULTATION_TYPE_SECTIONS,
  isElderlyAge,
  isScreeningAge,
  SCREENING_MIN_AGE_YEARS,
  SCREENING_MAX_AGE_YEARS,
  type FieldRuleContext,
  type SpecialtyField,
} from "@/constants";

// ---------------------------------------------------------------------------
// Mock toasts to prevent side-effects in tests
// ---------------------------------------------------------------------------
vi.mock("@/utils/toasts", () => ({ toasts: { error: vi.fn() } }));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Builds a fully-valid FormValues object; individual tests override one field. */
function makeFormValues(overrides: Partial<FormValues> = {}): FormValues {
  return {
    date: "2024-01-01",
    age: "30",
    age_unit: "years",
    process_number: "123456",
    specialty_year: "1",
    location: "Centro de Saúde",
    sex: "F",
    type: "",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// validateForm — age
// ---------------------------------------------------------------------------

describe("validateForm — age", () => {
  it("returns error for age below minimum (0)", () => {
    const result = validateForm(makeFormValues({ age: "0" }), [], "some-id");
    expect(result).toEqual(expect.objectContaining({ key: "age" }));
  });

  it("returns null for minimum valid age (1)", () => {
    const result = validateForm(makeFormValues({ age: "1" }), [], "some-id");
    expect(result).toBeNull();
  });

  it("returns null for maximum valid age (150)", () => {
    const result = validateForm(makeFormValues({ age: "150" }), [], "some-id");
    expect(result).toBeNull();
  });

  it("returns error for age above maximum (151)", () => {
    const result = validateForm(makeFormValues({ age: "151" }), [], "some-id");
    expect(result).toEqual(expect.objectContaining({ key: "age" }));
  });

  it("returns error for non-numeric age", () => {
    const result = validateForm(makeFormValues({ age: "abc" }), [], "some-id");
    expect(result).toEqual(expect.objectContaining({ key: "age" }));
  });

  it("returns error for empty age", () => {
    const result = validateForm(makeFormValues({ age: "" }), [], "some-id");
    // Empty age is caught by the age validation (parseIntSafe returns null)
    expect(result).toEqual(expect.objectContaining({ key: "age" }));
  });
});

// ---------------------------------------------------------------------------
// validateForm — process_number
// ---------------------------------------------------------------------------

describe("validateForm — process_number", () => {
  it("returns error for process_number too short (2 digits)", () => {
    const result = validateForm(
      makeFormValues({ process_number: "12" }),
      [],
      "some-id",
    );
    expect(result).toEqual(expect.objectContaining({ key: "process_number" }));
  });

  it("returns null for minimum valid process_number (3 digits)", () => {
    const result = validateForm(
      makeFormValues({ process_number: "123" }),
      [],
      "some-id",
    );
    expect(result).toBeNull();
  });

  it("returns null for maximum valid process_number (9 digits)", () => {
    const result = validateForm(
      makeFormValues({ process_number: "123456789" }),
      [],
      "some-id",
    );
    expect(result).toBeNull();
  });

  it("returns error for process_number too long (10 digits)", () => {
    const result = validateForm(
      makeFormValues({ process_number: "1234567890" }),
      [],
      "some-id",
    );
    expect(result).toEqual(expect.objectContaining({ key: "process_number" }));
  });

  it("returns error for process_number containing non-digit characters", () => {
    const result = validateForm(
      makeFormValues({ process_number: "12a" }),
      [],
      "some-id",
    );
    expect(result).toEqual(expect.objectContaining({ key: "process_number" }));
  });

  it("returns null for process_number with leading zeros (regression: leading zeros preserved)", () => {
    const result = validateForm(
      makeFormValues({ process_number: "007" }),
      [],
      "some-id",
    );
    expect(result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// validateForm — semanas (fixed format "semanas+dias")
// ---------------------------------------------------------------------------

/**
 * Builds form values with the Saúde Materna section visible and its required
 * Trimestre filled in, so only the Semanas format is under test.
 */
function makeSmFormValues(semanas: string): FormValues {
  return makeFormValues({
    location: "unidade",
    sex: "f",
    type: "SM",
    trimestre: "1t",
    semanas,
  });
}

describe("validateForm — semanas", () => {
  it.each(["1+0", "9+3", "30+5", "39+6", "40+0", "42+6"])(
    "accepts %s",
    (value) => {
      expect(validateForm(makeSmFormValues(value), [], "some-id")).toBeNull();
    },
  );

  it.each([
    ["0+0", "week below the minimum"],
    ["43+0", "week above the maximum"],
    ["30+7", "day above the maximum"],
    ["09+5", "leading zero in the week"],
    ["30", "missing the day part"],
    ["30+", "empty day part"],
    ["+5", "empty week part"],
    ["30x5", "wrong separator"],
    ["30 + 5", "inner whitespace"],
    ["30+5+2", "extra part"],
  ])("rejects %s (%s)", (value) => {
    expect(validateForm(makeSmFormValues(value), [], "some-id")).toEqual(
      expect.objectContaining({ key: "semanas" }),
    );
  });

  it("accepts an empty value — the field is optional", () => {
    expect(validateForm(makeSmFormValues(""), [], "some-id")).toBeNull();
  });

  it("trims surrounding whitespace before matching", () => {
    expect(validateForm(makeSmFormValues(" 30+5 "), [], "some-id")).toBeNull();
  });

  it("skips the check when the Saúde Materna section is hidden (sex = m)", () => {
    const formValues = makeFormValues({
      location: "unidade",
      sex: "m",
      type: "SM",
      semanas: "30x5",
    });
    expect(validateForm(formValues, [], "some-id")).toBeNull();
  });

  it("skips the check when another consultation type is selected", () => {
    const formValues = makeFormValues({
      location: "unidade",
      sex: "f",
      type: "SA",
      semanas: "30x5",
    });
    expect(validateForm(formValues, [], "some-id")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// validateForm — number range fields (min / max / integer)
//
// The HTA history card (Última PAS / Última PAD) is shared by HTA, SA and DM;
// DM prefixes its field keys with "hta_".
// ---------------------------------------------------------------------------

describe("validateForm — number range fields", () => {
  const cases = [
    { type: "HTA", pas: "ultima_pas", pad: "ultima_pad" },
    { type: "SA", pas: "ultima_pas", pad: "ultima_pad" },
    { type: "DM", pas: "hta_ultima_pas", pad: "hta_ultima_pad" },
  ];

  describe.each(cases)("$type consultation", ({ type, pas, pad }) => {
    const build = (key: string, value: string) =>
      makeFormValues({ location: "unidade", type, [key]: value });

    it.each(["0", "120", "230"])("accepts %s", (value) => {
      expect(validateForm(build(pas, value), [], "some-id")).toBeNull();
      expect(validateForm(build(pad, value), [], "some-id")).toBeNull();
    });

    it.each([
      ["-1", "below the minimum"],
      ["231", "above the maximum"],
      ["120.5", "not a whole number"],
    ])("rejects %s (%s)", (value) => {
      expect(validateForm(build(pas, value), [], "some-id")).toEqual(
        expect.objectContaining({
          key: pas,
          message: expect.stringMatching(/inteiro entre 0 e 230/),
        }),
      );
      expect(validateForm(build(pad, value), [], "some-id")).toEqual(
        expect.objectContaining({ key: pad }),
      );
    });

    it("accepts an empty value — the field is optional", () => {
      expect(validateForm(build(pas, ""), [], "some-id")).toBeNull();
    });
  });

  it("skips the check when the card is hidden for the consultation type", () => {
    const formValues = makeFormValues({
      location: "unidade",
      type: "PF",
      ultima_pas: "999",
    });
    expect(validateForm(formValues, [], "some-id")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// validateForm — IMC (História Clínica): 0–50, at most 1 decimal place
// ---------------------------------------------------------------------------

describe("validateForm — IMC", () => {
  // Only the real IMC definition, so unrelated required MGF fields don't interfere
  const imcFields = MGF_FIELDS.filter((f) => f.key === "imc");
  const build = (imc: string) =>
    makeFormValues({ location: "unidade", type: "PF", imc });

  it.each(["0", "24", "24.5", "50"])("accepts %s", (value) => {
    expect(validateForm(build(value), imcFields, "some-id")).toBeNull();
  });

  it.each(["24.55", "51", "-1"])("rejects %s", (value) => {
    expect(validateForm(build(value), imcFields, "some-id")).toEqual(
      expect.objectContaining({
        key: "imc",
        message: "O campo IMC deve ser um número com até 1 casa decimal entre 0 e 50.",
      }),
    );
  });

  it("accepts an empty value — the field is optional", () => {
    expect(validateForm(build(""), imcFields, "some-id")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// validateForm — Saúde Materna surveillance fields
// ---------------------------------------------------------------------------

describe("validateForm — SM surveillance fields", () => {
  const build = (key: string, value: string) =>
    makeFormValues({
      location: "unidade",
      sex: "f",
      type: "SM",
      trimestre: "1t",
      [key]: value,
    });

  describe("ig_primeira_consulta (semanas+dias)", () => {
    it.each(["1+0", "8+3", "42+6"])("accepts %s", (value) => {
      expect(
        validateForm(build("ig_primeira_consulta", value), [], "some-id"),
      ).toBeNull();
    });

    it.each(["0+0", "43+0", "8+7", "08+3", "8x3", "8"])(
      "rejects %s",
      (value) => {
        expect(
          validateForm(build("ig_primeira_consulta", value), [], "some-id"),
        ).toEqual(
          expect.objectContaining({
            key: "ig_primeira_consulta",
            message: expect.stringMatching(/IG na 1ª consulta/i),
          }),
        );
      },
    );

    it("accepts an empty value — the field is optional", () => {
      expect(
        validateForm(build("ig_primeira_consulta", ""), [], "some-id"),
      ).toBeNull();
    });
  });

  describe("n_consultas_vigilancia (whole number 0–50)", () => {
    it.each(["0", "6", "50"])("accepts %s", (value) => {
      expect(
        validateForm(build("n_consultas_vigilancia", value), [], "some-id"),
      ).toBeNull();
    });

    it.each(["-1", "51", "2.5"])("rejects %s", (value) => {
      expect(
        validateForm(build("n_consultas_vigilancia", value), [], "some-id"),
      ).toEqual(
        expect.objectContaining({
          key: "n_consultas_vigilancia",
          message: expect.stringMatching(/inteiro entre 0 e 50/),
        }),
      );
    });

    it("accepts an empty value — the field is optional", () => {
      expect(
        validateForm(build("n_consultas_vigilancia", ""), [], "some-id"),
      ).toBeNull();
    });
  });

  it("skips the checks when the card is hidden (sex = m)", () => {
    const formValues = makeFormValues({
      location: "unidade",
      sex: "m",
      type: "SM",
      ig_primeira_consulta: "8x3",
      n_consultas_vigilancia: "99",
    });
    expect(validateForm(formValues, [], "some-id")).toBeNull();
  });
});

describe("MGF SM history card — select fields", () => {
  const smFields = () => {
    const section = MGF_CONSULTATION_TYPE_SECTIONS.sm.find(
      (s) => s.key === "history",
    );
    return section?.fields ?? [];
  };
  const optionValues = (key: string) =>
    smFields()
      .find((f) => f.key === key)
      ?.options?.map((o) => o.value);

  it.each(["gravidez_planeada", "consulta_pre_concepcional"])(
    "%s offers sim / nao / desconhecido",
    (key) => {
      expect(optionValues(key)).toEqual(["sim", "nao", "desconhecido"]);
    },
  );

  it("alto_risco offers sim / nao only", () => {
    expect(optionValues("alto_risco")).toEqual(["sim", "nao"]);
  });

  it("keeps the new fields optional (only Trimestre is required)", () => {
    const required = smFields()
      .filter((f) => f.requiredWhen)
      .map((f) => f.key);
    expect(required).toEqual(["trimestre"]);
  });
});

// ---------------------------------------------------------------------------
// getFieldsThatWouldBeCleared
// ---------------------------------------------------------------------------

// Minimal field definitions used across these tests
const typeField: SpecialtyField = {
  key: "type",
  label: "Tipologia",
  type: "select",
  visibleWhen: (ctx) => ctx.location === "unidade",
};

const ownListField: SpecialtyField = {
  key: "own_list",
  label: "Lista Própria",
  type: "boolean",
  visibleWhen: (ctx) => ctx.location === "unidade",
};

const problemsField: SpecialtyField = {
  key: "problems",
  label: "Problemas",
  type: "code-search",
  multiple: true,
  visibleWhen: (ctx) => ctx.location === "unidade",
};

const alwaysVisibleField: SpecialtyField = {
  key: "autonomy",
  label: "Autonomia",
  type: "select",
  // no visibleWhen → always visible
};

describe("getFieldsThatWouldBeCleared", () => {
  it("returns empty when no fields or sections are affected", () => {
    const formValues: FormValues = { location: "unidade", type: "SA" };
    const result = getFieldsThatWouldBeCleared(formValues, [typeField]);
    expect(result.fields).toEqual([]);
    expect(result.sections).toEqual([]);
  });

  it("returns a hidden specialty field with a non-empty string value", () => {
    const formValues: FormValues = { location: "urgência", type: "SA" };
    const result = getFieldsThatWouldBeCleared(formValues, [typeField]);
    expect(result.fields).toEqual([typeField]);
    expect(result.sections).toEqual([]);
  });

  it("excludes a hidden specialty field whose value is an empty string", () => {
    const formValues: FormValues = { location: "urgência", type: "" };
    const result = getFieldsThatWouldBeCleared(formValues, [typeField]);
    expect(result.fields).toEqual([]);
  });

  it("excludes a hidden specialty field with no value in formValues", () => {
    const formValues: FormValues = { location: "urgência" };
    const result = getFieldsThatWouldBeCleared(formValues, [typeField]);
    expect(result.fields).toEqual([]);
  });

  it("returns multiple hidden specialty fields that each have a value", () => {
    const formValues: FormValues = {
      location: "urgência",
      type: "SA",
      own_list: "true",
    };
    const result = getFieldsThatWouldBeCleared(formValues, [
      typeField,
      ownListField,
    ]);
    expect(result.fields).toHaveLength(2);
    expect(result.fields).toContain(typeField);
    expect(result.fields).toContain(ownListField);
  });

  it("excludes visible specialty fields even if they have values", () => {
    const formValues: FormValues = { location: "unidade", autonomy: "total" };
    const result = getFieldsThatWouldBeCleared(formValues, [alwaysVisibleField]);
    expect(result.fields).toEqual([]);
    expect(result.sections).toEqual([]);
  });

  it("returns a hidden specialty array field with a non-empty array value", () => {
    const formValues: FormValues = { location: "urgência", problems: ["A01"] };
    const result = getFieldsThatWouldBeCleared(formValues, [problemsField]);
    expect(result.fields).toEqual([problemsField]);
  });

  it("excludes a hidden specialty array field whose value is an empty array", () => {
    const formValues: FormValues = { location: "urgência", problems: [] };
    const result = getFieldsThatWouldBeCleared(formValues, [problemsField]);
    expect(result.fields).toEqual([]);
  });

  it("excludes hidden specialty fields with blank-only string-array values", () => {
    const formValues: FormValues = { location: "urgência", problems: ["  "] };
    const result = getFieldsThatWouldBeCleared(formValues, [problemsField]);
    expect(result.fields).toEqual([]);
  });

  it("returns sections when 'type' itself is cleared (DM → location changes)", () => {
    // 'type' has visibleWhen: ctx.location === "unidade".
    // When location changes to "urgência", 'type' is cleared and all DM sections
    // are implicitly lost. The result should contain sections, not individual fields.
    const formValues: FormValues = {
      location: "urgência",
      type: "DM",
      hba1c: "5.5",
      medicamentos: ["biaguan"],
    };
    const dmTypeField: SpecialtyField = {
      key: "type",
      label: "Tipologia",
      type: "select",
      visibleWhen: (ctx) => ctx.location === "unidade",
    };
    const result = getFieldsThatWouldBeCleared(formValues, [dmTypeField]);
    expect(result.fields.some((f) => f.key === "type")).toBe(true);
    expect(result.sections.length).toBeGreaterThan(0);
    // Sections should contain the ones that had values (hba1c → exams, medicamentos → dm_history)
    expect(
      result.sections.some((s) => s.fields.some((f) => f.key === "hba1c")),
    ).toBe(true);
    expect(
      result.sections.some((s) =>
        s.fields.some((f) => f.key === "medicamentos"),
      ),
    ).toBe(true);
  });

  it("returns sections when type changes to a type with no sections (DM → SIJ)", () => {
    // type is still visible (location is "unidade"), so 'type' itself is not cleared.
    // But SIJ has no sections, so all DM section data in form state is lost.
    const formValues: FormValues = {
      location: "unidade",
      type: "SIJ",
      hba1c: "5.5",
      medicamentos: ["biaguan"],
    };
    const dmTypeField: SpecialtyField = {
      key: "type",
      label: "Tipologia",
      type: "select",
      visibleWhen: (ctx) => ctx.location === "unidade",
    };
    const result = getFieldsThatWouldBeCleared(formValues, [dmTypeField]);
    expect(result.fields.some((f) => f.key === "type")).toBe(false);
    expect(result.sections.length).toBeGreaterThan(0);
    expect(
      result.sections.some((s) => s.fields.some((f) => f.key === "hba1c")),
    ).toBe(true);
  });

  it("returns the section when its visibleWhen is false (SM sex=m)", () => {
    // The SM section has visibleWhen: ctx.location === "unidade" && ctx.sex !== "m".
    // With sex="m", the section is hidden — the whole section should appear in sections.
    const formValues: FormValues = {
      location: "unidade",
      sex: "m",
      type: "SM",
      trimestre: "1t",
    };
    const result = getFieldsThatWouldBeCleared(formValues, []);
    expect(result.sections.some((s) => s.fields.some((f) => f.key === "trimestre"))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Planeamento Familiar — citologia fields
// ---------------------------------------------------------------------------

describe("Planeamento Familiar — citologia fields", () => {
  const field = (key: string) => MGF_FIELDS.find((f) => f.key === key);
  const visible = (key: string, ctx: FieldRuleContext) =>
    (field(key)?.visibleWhen as (c: FieldRuleContext) => boolean)(ctx);

  it("Realização Citologia is an optional Sim/Não dropdown in the card", () => {
    expect(field("cytology_done")).toMatchObject({
      label: "Realização Citologia",
      type: "boolean",
      section: "family_planning",
    });
    expect(field("cytology_done")?.requiredWhen).toBeUndefined();
  });

  it("Citologia Actualizada is an optional Sim/Não/N/A select in the card", () => {
    const f = field("cytology_up_to_date");
    expect(f).toMatchObject({
      label: "Citologia Actualizada",
      type: "select",
      section: "family_planning",
    });
    expect(f?.requiredWhen).toBeUndefined();
    expect(f?.options?.map((o) => o.value)).toEqual(["sim", "nao", "N/A"]);
  });

  it.each(["cytology_done", "cytology_up_to_date"])(
    "%s follows the contraceptive visibility rule (unidade, not male)",
    (key) => {
      expect(visible(key, { location: "unidade", sex: "f" })).toBe(true);
      expect(visible(key, { location: "unidade", sex: "m" })).toBe(false);
      expect(visible(key, { location: "domicilio", sex: "f" })).toBe(false);
    }
  );
});

// ---------------------------------------------------------------------------
// Idosos >= 65 — age-driven card
// ---------------------------------------------------------------------------

describe("buildFieldRuleContext — age", () => {
  it("parses the age string into a number", () => {
    expect(buildFieldRuleContext({ age: "70" }).age).toBe(70);
  });

  it.each(["", "abc", undefined])("leaves a non-numeric age (%s) undefined", (age) => {
    expect(buildFieldRuleContext({ age } as FormValues).age).toBeUndefined();
  });

  it("passes the age unit through and defaults an empty one to years", () => {
    expect(buildFieldRuleContext({ age_unit: "months" }).age_unit).toBe("months");
    expect(buildFieldRuleContext({ age_unit: "" }).age_unit).toBe("years");
    expect(buildFieldRuleContext({}).age_unit).toBe("years");
  });
});

describe("isElderlyAge", () => {
  it("uses 65 as the threshold", () => {
    expect(ELDERLY_MIN_AGE_YEARS).toBe(65);
  });

  it("is false below the threshold and true from it", () => {
    expect(isElderlyAge({ age: 64, age_unit: "years" })).toBe(false);
    expect(isElderlyAge({ age: 65, age_unit: "years" })).toBe(true);
    expect(isElderlyAge({ age: 101, age_unit: "years" })).toBe(true);
  });

  it("only counts years", () => {
    expect(isElderlyAge({ age: 780, age_unit: "months" })).toBe(false);
    expect(isElderlyAge({ age: 70, age_unit: "days" })).toBe(false);
  });

  it("treats a missing unit as years and a missing age as not elderly", () => {
    expect(isElderlyAge({ age: 70 })).toBe(true);
    expect(isElderlyAge({ age_unit: "years" })).toBe(false);
    expect(isElderlyAge({})).toBe(false);
  });
});

describe("Idosos >= 65 card fields", () => {
  const KEYS = [
    "functional_dependency",
    "housing_context",
    "social_vulnerability",
    "caregiver",
    "polypharmacy",
  ];
  const field = (key: string) => MGF_FIELDS.find((f) => f.key === key);
  const visible = (key: string, ctx: FieldRuleContext) =>
    (field(key)?.visibleWhen as (c: FieldRuleContext) => boolean)(ctx);
  const values = (key: string) => field(key)?.options?.map((o) => o.value);

  it("are all optional and live in the elderly card", () => {
    for (const key of KEYS) {
      expect(field(key)?.section).toBe("elderly");
      expect(field(key)?.requiredWhen).toBeUndefined();
    }
  });

  it("have the expected labels and types", () => {
    expect(
      KEYS.map((k) => [field(k)?.label, field(k)?.type]),
    ).toEqual([
      ["Grau Dependência Funcional", "select"],
      ["Contexto Habitacional", "select"],
      ["Vulnerabilidade Social", "multi-select"],
      ["Cuidador", "select"],
      ["Polimedicação", "select"],
    ]);
  });

  it("have the expected options", () => {
    expect(values("functional_dependency")).toEqual([
      "autonomo", "dep_ligeira", "dep_moderada", "dep_grave", "desconhecido",
    ]);
    expect(values("housing_context")).toEqual([
      "sozinho", "conjuge", "familiares", "institucionalizado", "outro", "desconhecido",
    ]);
    expect(values("social_vulnerability")).toEqual([
      "isolamento", "insuf_economica", "insuf_habitacional", "insuf_apoio", "outro",
    ]);
    expect(values("caregiver")).toEqual([
      "informal", "formal", "nao_necessita", "necessita_sem", "desconhecido",
    ]);
    expect(values("polypharmacy")).toEqual(["nao", "polimedicacao", "hiperpolimedicacao"]);
    expect(
      field("polypharmacy")?.options?.map((o) => o.label).slice(1),
    ).toEqual(["Polimedicação (≥ 5 fármacos)", "Hiperpolimedicação (≥ 10 fármacos)"]);
  });

  it.each(KEYS)("%s is visible only in a unidade for 65+ years", (key) => {
    const base = { location: "unidade", age_unit: "years" };
    expect(visible(key, { ...base, age: 65 })).toBe(true);
    expect(visible(key, { ...base, age: 64 })).toBe(false);
    expect(visible(key, { ...base, age: undefined })).toBe(false);
    expect(visible(key, { ...base, location: "urgência", age: 80 })).toBe(false);
    expect(visible(key, { location: "unidade", age: 780, age_unit: "months" })).toBe(false);
  });
});

describe("clearHiddenFieldValues", () => {
  const elderly = {
    functional_dependency: "dep_ligeira",
    social_vulnerability: ["isolamento"],
  };

  it("clears the card when the age drops below 65", () => {
    const result = clearHiddenFieldValues(
      makeFormValues({ location: "unidade", age: "50", ...elderly }),
      MGF_FIELDS,
    );
    expect(result.functional_dependency).toBe("");
    expect(result.social_vulnerability).toEqual([]);
  });

  it("keeps the card when the age is 65 or more", () => {
    const result = clearHiddenFieldValues(
      makeFormValues({ location: "unidade", age: "70", ...elderly }),
      MGF_FIELDS,
    );
    expect(result.functional_dependency).toBe("dep_ligeira");
    expect(result.social_vulnerability).toEqual(["isolamento"]);
  });

  it("clears other hidden fields too (Contraceptivo when sex = m)", () => {
    const result = clearHiddenFieldValues(
      makeFormValues({ location: "unidade", sex: "m", contraceptive: "coc" }),
      MGF_FIELDS,
    );
    expect(result.contraceptive).toBe("");
  });

  it("does not mutate its input", () => {
    const input = makeFormValues({ location: "unidade", age: "50", ...elderly });
    clearHiddenFieldValues(input, MGF_FIELDS);
    expect(input.functional_dependency).toBe("dep_ligeira");
  });

  it("clears the fields of a type-specific section that is hidden (SM, sex = m)", () => {
    const result = clearHiddenFieldValues(
      makeFormValues({ location: "unidade", type: "SM", sex: "m", semanas: "30x5" }),
      MGF_FIELDS,
    );
    expect(result.semanas).toBe("");
  });
});

describe("getFieldsThatWouldBeCleared — elderly card", () => {
  it("warns when lowering the age would discard filled elderly fields", () => {
    const result = getFieldsThatWouldBeCleared(
      makeFormValues({ location: "unidade", age: "50", caregiver: "formal" }),
      MGF_FIELDS,
    );
    expect(result.fields.map((f) => f.key)).toContain("caregiver");
  });
});

// ---------------------------------------------------------------------------
// História Clínica — cancer screening fields (age 40-76)
// ---------------------------------------------------------------------------

describe("isScreeningAge", () => {
  it("covers 40 to 76 years inclusive", () => {
    expect(SCREENING_MIN_AGE_YEARS).toBe(40);
    expect(SCREENING_MAX_AGE_YEARS).toBe(76);
    expect(isScreeningAge({ age: 39, age_unit: "years" })).toBe(false);
    expect(isScreeningAge({ age: 40, age_unit: "years" })).toBe(true);
    expect(isScreeningAge({ age: 76, age_unit: "years" })).toBe(true);
    expect(isScreeningAge({ age: 77, age_unit: "years" })).toBe(false);
  });

  it("only counts years", () => {
    expect(isScreeningAge({ age: 600, age_unit: "months" })).toBe(false);
    expect(isScreeningAge({ age: 50, age_unit: "days" })).toBe(false);
  });

  it("treats a missing unit as years and a missing age as out of range", () => {
    expect(isScreeningAge({ age: 50 })).toBe(true);
    expect(isScreeningAge({ age_unit: "years" })).toBe(false);
    expect(isScreeningAge({})).toBe(false);
  });
});

describe("História Clínica — screening fields", () => {
  const field = (key: string) => MGF_FIELDS.find((f) => f.key === key);
  const visible = (key: string, ctx: FieldRuleContext) =>
    (field(key)?.visibleWhen as (c: FieldRuleContext) => boolean)(ctx);

  it.each([
    ["colorectal_screening", "Rastreio Cancro Cólon e Recto"],
    ["breast_screening", "Rastreio Cancro da Mama"],
  ])("%s is an optional Sim/Não/N/A select in História Clínica", (key, label) => {
    const f = field(key);
    expect(f).toMatchObject({ label, type: "select", section: "clinical_history" });
    expect(f?.requiredWhen).toBeUndefined();
    expect(f?.options?.map((o) => o.value)).toEqual(["sim", "nao", "N/A"]);
  });

  it.each(["colorectal_screening", "breast_screening"])(
    "%s shows for ages 40-76, any sex and location",
    (key) => {
      expect(visible(key, { age: 40, sex: "m", location: "domicilio" })).toBe(true);
      expect(visible(key, { age: 76, sex: "f", location: "unidade" })).toBe(true);
      expect(visible(key, { age: 39 })).toBe(false);
      expect(visible(key, { age: 77 })).toBe(false);
    }
  );
});
