import { describe, expect, it } from "vitest";

import {
  buildCsvString,
  buildMetricsExportSheets,
  mapConsultationsToExportTable,
} from "@/exports/helpers";
import { TAB_CONSTANTS } from "@/constants";
import { parseTypeSpecificKey } from "@/imports/constants";
import { mapImportRowToConsultation } from "@/imports/helpers";
import { mapHeaderToKey } from "@/imports/mapping";
import { getEmptyMetrics } from "@/lib/api/consultation-metrics";
import type { ExportTable } from "@/exports/types";
import { makeConsultationMGF } from "../factories/consultation";

// Helpers to parse the CSV output back into lines for readable assertions
function lines(csv: string): string[] {
  return csv.split("\n");
}

describe("buildCsvString", () => {
  describe("basic structure", () => {
    it("produces headers-only when rows is empty", () => {
      const table: ExportTable = { headers: ["Name", "Age"], rows: [] };
      expect(buildCsvString(table)).toBe("Name,Age");
    });

    it("produces headers followed by data rows separated by newlines", () => {
      const table: ExportTable = {
        headers: ["Name", "Age"],
        rows: [
          ["Alice", 30],
          ["Bob", 25],
        ],
      };
      expect(buildCsvString(table)).toBe("Name,Age\nAlice,30\nBob,25");
    });

    it("places metadata rows before headers with a blank separator line", () => {
      const table: ExportTable = {
        metadataRows: [["Exported", "2024-01-01"], ["Specialty", "MGF"]],
        headers: ["Name", "Age"],
        rows: [["Alice", 30]],
      };
      const result = lines(buildCsvString(table));
      expect(result[0]).toBe("Exported,2024-01-01");
      expect(result[1]).toBe("Specialty,MGF");
      expect(result[2]).toBe(""); // blank separator
      expect(result[3]).toBe("Name,Age");
      expect(result[4]).toBe("Alice,30");
    });

    it("skips the metadata block when metadataRows is an empty array", () => {
      const table: ExportTable = {
        metadataRows: [],
        headers: ["A"],
        rows: [["1"]],
      };
      const result = buildCsvString(table);
      expect(result).toBe("A\n1");
    });

    it("skips the metadata block when metadataRows is undefined", () => {
      const table: ExportTable = { headers: ["A"], rows: [["1"]] };
      const result = buildCsvString(table);
      expect(result).toBe("A\n1");
    });
  });

  describe("CSV escaping (via cell values)", () => {
    function singleCell(value: ExportTable["rows"][number][number]): string {
      return buildCsvString({ headers: ["h"], rows: [[value]] })
        .split("\n")[1];
    }

    it("returns plain value unchanged when it contains no special characters", () => {
      expect(singleCell("hello")).toBe("hello");
    });

    it("wraps a value containing a comma in double quotes", () => {
      expect(singleCell("hello, world")).toBe('"hello, world"');
    });

    it("wraps a value containing a double-quote and escapes the quote as double-double-quote", () => {
      expect(singleCell('say "hi"')).toBe('"say ""hi"""');
    });

    it("wraps a value containing a newline in double quotes", () => {
      // singleCell splits on \n, so assert on the full CSV output instead
      const csv = buildCsvString({ headers: ["h"], rows: [["line1\nline2"]] });
      expect(csv).toBe('h\n"line1\nline2"');
    });

    it("wraps a value containing a carriage return in double quotes", () => {
      const csv = buildCsvString({ headers: ["h"], rows: [["line1\rline2"]] });
      expect(csv).toBe('h\n"line1\rline2"');
    });

    it("handles a value containing both a comma and a double-quote", () => {
      const result = singleCell('a, "b"');
      expect(result).toBe('"a, ""b"""');
    });

    it("returns empty string for null", () => {
      expect(singleCell(null)).toBe("");
    });

    it("returns empty string for undefined", () => {
      expect(singleCell(undefined)).toBe("");
    });

    it("converts a number to its string representation", () => {
      expect(singleCell(42)).toBe("42");
    });

    it("converts boolean true to 'true'", () => {
      expect(singleCell(true)).toBe("true");
    });

    it("converts boolean false to 'false'", () => {
      expect(singleCell(false)).toBe("false");
    });
  });
});

describe("mapConsultationsToExportTable — Excel formula injection sanitization", () => {
  const FORMULA_CHARS = ["=", "+", "-", "@", "\t", "\r"] as const;

  // `other_list` is a free-text details field whose formatter is just
  // `value ? String(value) : null`, so it passes user strings through
  // unchanged into the cell — making it the right field to test injection.
  function rowWithOtherList(value: string) {
    return mapConsultationsToExportTable([
      makeConsultationMGF({ details: { other_list: value } }),
    ]).rows[0];
  }

  it("leaves a safe string value unchanged", () => {
    expect(rowWithOtherList("Normal text")).toContain("Normal text");
  });

  it("leaves number cell values unchanged (numbers cannot be formulas)", () => {
    const { rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ process_number: 12345 }),
    ]);
    expect(rows[0]).toContain(12345);
  });

  it.each(FORMULA_CHARS)(
    "prefixes a string starting with '%s' with a single quote",
    (char) => {
      const dangerous = `${char}dangerous_formula`;
      const row = rowWithOtherList(dangerous);
      expect(row).toContain(`'${dangerous}`);
      expect(row).not.toContain(dangerous);
    }
  );

  it("does not prefix a string that contains (but does not start with) a formula character", () => {
    const safe = "Revenue=100";
    const row = rowWithOtherList(safe);
    expect(row).toContain(safe);
    expect(row).not.toContain(`'${safe}`);
  });

  it("null details fields remain null in the output", () => {
    const { rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ details: { other_list: null } }),
    ]);
    expect(rows[0]).toContain(null);
  });
});

describe("mapConsultationsToExportTable — type-specific SM columns", () => {
  function smTable(semanas: string | null) {
    return mapConsultationsToExportTable([
      makeConsultationMGF({
        type: "SM",
        details: { type: "SM", sm: { history: { trimestre: "1t", semanas } } },
      }),
    ]);
  }

  it("exports Semanas under its own header", () => {
    const { headers, rows } = smTable("30+5");
    const index = headers.indexOf("SM - Semanas");
    expect(index).toBeGreaterThan(-1);
    expect(rows[0][index]).toBe("30+5");
  });

  it("places Semanas immediately after Trimestre", () => {
    const { headers } = smTable("30+5");
    expect(headers.indexOf("SM - Semanas")).toBe(
      headers.indexOf("SM - Trimestre") + 1
    );
  });

  it("exports null when Semanas has no value", () => {
    const { headers, rows } = smTable(null);
    expect(rows[0][headers.indexOf("SM - Semanas")]).toBeNull();
  });

  it("exports null for a consultation of another type", () => {
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ type: "SA", details: { type: "SA" } }),
    ]);
    expect(rows[0][headers.indexOf("SM - Semanas")]).toBeNull();
  });

  it("exports the surveillance fields (option labels, numbers, IG)", () => {
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({
        type: "SM",
        details: {
          type: "SM",
          sm: {
            history: {
              trimestre: "1t",
              ig_primeira_consulta: "8+3",
              n_consultas_vigilancia: 6,
              gravidez_planeada: "desconhecido",
              consulta_pre_concepcional: "nao",
              alto_risco: "sim",
            },
          },
        },
      }),
    ]);
    const cell = (header: string) => rows[0][headers.indexOf(header)];
    expect(cell("SM - IG na 1ª Consulta")).toBe("8+3");
    expect(cell("SM - Nº Consultas Vigilância")).toBe(6);
    expect(cell("SM - Gravidez Planeada")).toBe("Desconhecido");
    expect(cell("SM - Consulta Pré-Concepcional")).toBe("Não");
    expect(cell("SM - Gravidez de Alto Risco")).toBe("Sim");
  });

  it("exports null for the surveillance fields when unset", () => {
    const { headers, rows } = smTable(null);
    for (const header of [
      "SM - IG na 1ª Consulta",
      "SM - Nº Consultas Vigilância",
      "SM - Gravidez Planeada",
      "SM - Consulta Pré-Concepcional",
      "SM - Gravidez de Alto Risco",
    ]) {
      expect(headers.indexOf(header)).toBeGreaterThan(-1);
      expect(rows[0][headers.indexOf(header)]).toBeNull();
    }
  });
});

describe("buildMetricsExportSheets — Presencial sheet (consultations tab)", () => {
  const buildPresencialRows = () => {
    const metrics = {
      ...getEmptyMetrics(),
      totalConsultations: 10,
      byPresential: [
        { presential: "true", count: 6 },
        { presential: "false", count: 4 },
      ],
      phoneConsultations: 3,
    };
    const sheets = buildMetricsExportSheets({
      metrics,
      metadataRows: [],
      activeTab: TAB_CONSTANTS.METRICS_SUB_TABS.CONSULTATIONS,
    });
    return sheets.find((s) => s.sheetName === "Presencial")?.rows;
  };

  it("labels non-presential rows as including medical acts and drops 'Remoto'", () => {
    const rows = buildPresencialRows();
    expect(rows).toContainEqual(["Presencial", 6]);
    expect(rows).toContainEqual(["Não presencial (inclui actos médicos)", 4]);
    expect(JSON.stringify(rows)).not.toContain("Remoto");
  });

  it("appends the phone consultations row", () => {
    expect(buildPresencialRows()).toContainEqual([
      "Consultas Telefónicas (não presenciais, exceto actos médicos)",
      3,
    ]);
  });
});

describe("mapConsultationsToExportTable — HTA history PAS/PAD columns", () => {
  // The HTA history card is shared by HTA, SA and DM; DM prefixes keys with "hta_".
  const cases = [
    {
      type: "HTA",
      section: "history",
      pas: ["HTA - Última PAS", "ultima_pas"],
      pad: ["HTA - Última PAD", "ultima_pad"],
    },
    {
      type: "SA",
      section: "hta_history",
      pas: ["SA - HTA Última PAS", "ultima_pas"],
      pad: ["SA - HTA Última PAD", "ultima_pad"],
    },
    {
      type: "DM",
      section: "hta_history",
      pas: ["DM - HTA Última PAS", "hta_ultima_pas"],
      pad: ["DM - HTA Última PAD", "hta_ultima_pad"],
    },
  ];

  describe.each(cases)("$type consultation", ({ type, section, pas, pad }) => {
    const table = mapConsultationsToExportTable([
      makeConsultationMGF({
        type,
        details: {
          type,
          [type.toLowerCase()]: {
            [section]: { [pas[1]]: 135, [pad[1]]: 85 },
          },
        },
      }),
    ]);

    it("exports both values as numbers under their own headers", () => {
      expect(table.rows[0][table.headers.indexOf(pas[0])]).toBe(135);
      expect(table.rows[0][table.headers.indexOf(pad[0])]).toBe(85);
    });
  });

  it("exports null for a consultation of another type", () => {
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ type: "PF", details: { type: "PF" } }),
    ]);
    for (const header of ["HTA - Última PAS", "SA - HTA Última PAD"]) {
      expect(headers).toContain(header);
      expect(rows[0][headers.indexOf(header)]).toBeNull();
    }
  });
});

describe("mapConsultationsToExportTable — citologia columns", () => {
  const col = (details: Record<string, string | boolean>, header: string) => {
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ details }),
    ]);
    return rows[0][headers.indexOf(header)];
  };

  it("exports Realização Citologia as Sim/Não", () => {
    expect(col({ cytology_done: true }, "Realização Citologia")).toBe("Sim");
    expect(col({ cytology_done: false }, "Realização Citologia")).toBe("Não");
  });

  it("exports Citologia Actualizada with the option label", () => {
    expect(col({ cytology_up_to_date: "sim" }, "Citologia Actualizada")).toBe("Sim");
    expect(col({ cytology_up_to_date: "nao" }, "Citologia Actualizada")).toBe("Não");
    expect(col({ cytology_up_to_date: "N/A" }, "Citologia Actualizada")).toBe(
      "Não Aplicável"
    );
  });

  it("exports null when not filled", () => {
    expect(col({}, "Realização Citologia")).toBeNull();
    expect(col({}, "Citologia Actualizada")).toBeNull();
  });

  it("re-imports: the headers map back to the field keys", () => {
    expect(mapHeaderToKey("Realização Citologia")).toBe("cytology_done");
    expect(mapHeaderToKey("Citologia Actualizada")).toBe("cytology_up_to_date");
  });
});

describe("buildMetricsExportSheets — citologia sheets", () => {
  const sheets = buildMetricsExportSheets({
    metrics: {
      ...getEmptyMetrics(),
      byCytologyDone: [
        { cytologyDone: "true", count: 3 },
        { cytologyDone: "false", count: 1 },
      ],
      byCytologyUpToDate: [{ cytologyUpToDate: "N/A", count: 2 }],
    },
    metadataRows: [],
    activeTab: TAB_CONSTANTS.METRICS_SUB_TABS.CONSULTATIONS,
  });

  it("exports Realização Citologia counts as Sim/Não", () => {
    const rows = sheets.find((s) => s.sheetName === "Realização Citologia")?.rows;
    expect(rows).toContainEqual(["Sim", 3]);
    expect(rows).toContainEqual(["Não", 1]);
  });

  it("exports Citologia Actualizada counts with option labels", () => {
    const rows = sheets.find((s) => s.sheetName === "Citologia Actualizada")?.rows;
    expect(rows).toContainEqual(["Não Aplicável", 2]);
  });
});

describe("mapConsultationsToExportTable — IMC column", () => {
  it("exports the IMC as a number under the IMC header", () => {
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ details: { imc: 24.5 } }),
    ]);
    expect(rows[0][headers.indexOf("IMC")]).toBe(24.5);
  });

  it("exports null when IMC is not filled", () => {
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ details: {} }),
    ]);
    expect(headers).toContain("IMC");
    expect(rows[0][headers.indexOf("IMC")]).toBeNull();
  });

  it("re-imports: the IMC header maps back to the imc key", () => {
    expect(mapHeaderToKey("IMC")).toBe("imc");
  });
});

describe("export headers ↔ import mapping", () => {
  // Every DM/HTA/SA/SM export column must be re-importable: its header maps to
  // a key that resolves to a real section field of the same type. (SM Plano de
  // Vigilância is left out: its hyphenated "plano-vigilancia" key can't be
  // parsed yet.)
  const { headers } = mapConsultationsToExportTable([]);
  const typeSpecific = headers.filter(
    (h) => /^(DM|HTA|SA|SM) - /.test(h) && h !== "SM - Plano de Vigilância"
  );

  it("has type-specific columns to check", () => {
    expect(typeSpecific.length).toBeGreaterThan(0);
  });

  it.each(typeSpecific)("re-imports %s", (header) => {
    const key = mapHeaderToKey(header);
    expect(key).not.toBeNull();
    const parsed = parseTypeSpecificKey(key as string);
    expect(parsed?.typeKey).toBe(header.split(" - ")[0].toLowerCase());
  });
});

describe("mapConsultationsToExportTable — Idosos ≥ 65 columns", () => {
  const col = (details: Record<string, string | string[]>, header: string) => {
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ details }),
    ]);
    return rows[0][headers.indexOf(header)];
  };

  it("exports the single selects with the option label", () => {
    expect(col({ functional_dependency: "dep_ligeira" }, "Grau Dependência Funcional")).toBe(
      "Dependência Ligeira"
    );
    expect(col({ housing_context: "conjuge" }, "Contexto Habitacional")).toBe(
      "Vive com Cônjuge"
    );
    expect(col({ caregiver: "necessita_sem" }, "Cuidador")).toBe(
      "Necessita, mas não tem"
    );
    expect(col({ polypharmacy: "hiperpolimedicacao" }, "Polimedicação")).toBe(
      "Hiperpolimedicação (≥ 10 fármacos)"
    );
  });

  it("exports Vulnerabilidade Social as labels joined with semicolons", () => {
    expect(
      col({ social_vulnerability: ["isolamento", "insuf_apoio"] }, "Vulnerabilidade Social")
    ).toBe("Isolamento; Insuficiência de Apoio");
  });

  it("exports null when not filled", () => {
    for (const header of [
      "Grau Dependência Funcional",
      "Contexto Habitacional",
      "Vulnerabilidade Social",
      "Cuidador",
      "Polimedicação",
    ]) {
      expect(col({}, header)).toBeNull();
    }
  });

  it("re-imports: the headers map back to the field keys, accented or not", () => {
    expect(mapHeaderToKey("Grau Dependência Funcional")).toBe("functional_dependency");
    expect(mapHeaderToKey("Grau Dependencia Funcional")).toBe("functional_dependency");
    expect(mapHeaderToKey("Contexto Habitacional")).toBe("housing_context");
    expect(mapHeaderToKey("Vulnerabilidade Social")).toBe("social_vulnerability");
    expect(mapHeaderToKey("Cuidador")).toBe("caregiver");
    expect(mapHeaderToKey("Polimedicacao")).toBe("polypharmacy");
  });
});

describe("Idosos ≥ 65 — export → import round trip", () => {
  it("re-imports an exported row into the same stored values", () => {
    const details = {
      functional_dependency: "dep_grave",
      housing_context: "institucionalizado",
      social_vulnerability: ["insuf_economica", "outro"],
      caregiver: "nao_necessita",
      polypharmacy: "polimedicacao",
    };
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ details }),
    ]);
    const row = Object.fromEntries(
      headers.map((h, i) => [h, rows[0][i] == null ? "" : String(rows[0][i])])
    );

    const imported = mapImportRowToConsultation(
      row,
      headers,
      "user",
      "spec",
      "MGF",
      1
    ).details as Record<string, unknown>;

    expect(imported).toMatchObject(details);
  });
});

describe("buildMetricsExportSheets — Idosos ≥ 65 sheets", () => {
  const sheets = buildMetricsExportSheets({
    metrics: {
      ...getEmptyMetrics(),
      byFunctionalDependency: [{ functionalDependency: "dep_grave", count: 2 }],
      byHousingContext: [{ housingContext: "conjuge", count: 3 }],
      bySocialVulnerability: [{ socialVulnerability: "insuf_apoio", count: 1 }],
      byCaregiver: [{ caregiver: "necessita_sem", count: 4 }],
      byPolypharmacy: [{ polypharmacy: "hiperpolimedicacao", count: 5 }],
    },
    metadataRows: [],
    activeTab: TAB_CONSTANTS.METRICS_SUB_TABS.CONSULTATIONS,
  });
  const rows = (name: string) => sheets.find((s) => s.sheetName === name)?.rows;

  it.each([
    ["Grau Dependência Funcional", "Dependência Grave", 2],
    ["Contexto Habitacional", "Vive com Cônjuge", 3],
    ["Vulnerabilidade Social", "Insuficiência de Apoio", 1],
    ["Cuidador", "Necessita, mas não tem", 4],
    ["Polimedicação", "Hiperpolimedicação (≥ 10 fármacos)", 5],
  ])("exports the %s counts with option labels", (sheet, label, count) => {
    expect(rows(sheet)).toContainEqual([label, count]);
  });

  it("omits the sheets when there is no data", () => {
    const empty = buildMetricsExportSheets({
      metrics: getEmptyMetrics(),
      metadataRows: [],
      activeTab: TAB_CONSTANTS.METRICS_SUB_TABS.CONSULTATIONS,
    });
    expect(empty.find((s) => s.sheetName === "Cuidador")).toBeUndefined();
  });
});

describe("mapConsultationsToExportTable — screening columns", () => {
  const col = (details: Record<string, string>, header: string) => {
    const { headers, rows } = mapConsultationsToExportTable([
      makeConsultationMGF({ details }),
    ]);
    return rows[0][headers.indexOf(header)];
  };

  it.each([
    ["colorectal_screening", "Rastreio Cancro Cólon e Recto"],
    ["breast_screening", "Rastreio Cancro da Mama"],
  ])("exports %s with the option label", (key, header) => {
    expect(col({ [key]: "sim" }, header)).toBe("Sim");
    expect(col({ [key]: "nao" }, header)).toBe("Não");
    expect(col({ [key]: "N/A" }, header)).toBe("Não Aplicável");
    expect(col({}, header)).toBeNull();
    expect(mapHeaderToKey(header)).toBe(key);
  });
});

describe("buildMetricsExportSheets — Geral tab counts patients", () => {
  const sheets = buildMetricsExportSheets({
    metrics: {
      ...getEmptyMetrics(),
      totalConsultations: 12,
      totalPatients: 5,
      averageAge: 40,
      bySex: [
        { sex: "f", count: 3 },
        { sex: "m", count: 2 },
      ],
      byAgeRange: [{ range: "18-44", count: 5 }],
    },
    metadataRows: [],
    activeTab: TAB_CONSTANTS.METRICS_SUB_TABS.GENERAL,
  });
  const sheet = (name: string) => sheets.find((s) => s.sheetName === name);

  it("lists consultations and patients separately in Resumo", () => {
    const rows = sheet("Resumo")?.rows;
    expect(rows).toContainEqual(["Total de consultas", 12]);
    expect(rows).toContainEqual(["Total de utentes (NOC)", 5]);
    expect(rows).toContainEqual(["Idade média dos utentes", "40.0"]);
  });

  it("labels the sex and age sheets as patients", () => {
    expect(sheet("Sexo")?.headers).toEqual(["Sexo", "Utentes"]);
    expect(sheet("Faixa etária")?.headers).toEqual(["Faixa", "Utentes"]);
  });
});
