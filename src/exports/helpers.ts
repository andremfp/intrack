import { MGF_CONSULTATION_TYPE_SECTIONS, TAB_CONSTANTS } from "@/constants";
import type { ReactElement } from "react";
import type { DocumentProps } from "@react-pdf/renderer";
import type { Cell, SheetData } from "write-excel-file/browser";
import type {
  ConsultationMGF,
  ConsultationMetrics,
} from "@/lib/api/consultations";
import type {
  ExportCell,
  ExportRow,
  ExportTable,
  ExportSheet,
  ConsultationExportCell,
  ConsultationExportTable,
} from "./types";
import type {
  MGFReportData,
  MGFReportSummary,
  WeekSample,
  UnitSampleBreakdown,
  UrgencySelection,
  InternshipsSample,
  ProblemCount,
} from "@/reports/report-types";
import { commonFieldByKey, mgfFieldByKey } from "./constants";
import {
  formatBoolean,
  formatWithOptions,
  formatTextList,
  formatIcpcCodes,
  formatReferrenceList,
  formatDate,
  formatNumber,
  getDetailsValue,
  getTypeSpecificValue,
} from "./mapping";

function ensureFileExtension(filename: string, extension: string): string {
  if (!extension.startsWith(".")) {
    extension = `.${extension}`;
  }

  const lower = filename.toLowerCase();
  if (lower.endsWith(extension.toLowerCase())) {
    return filename;
  }

  return `${filename}${extension}`;
}

function escapeCsvValue(value: ExportCell): string {
  if (value === null || value === undefined) return "";

  const raw =
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
      ? String(value)
      : JSON.stringify(value);

  if (/[",\n\r]/.test(raw)) {
    const escaped = raw.replace(/"/g, '""');
    return `"${escaped}"`;
  }

  return raw;
}

export function buildCsvString(table: ExportTable): string {
  const lines: string[] = [];
  const { metadataRows, headers, rows } = table;

  if (metadataRows && metadataRows.length > 0) {
    for (const row of metadataRows) {
      lines.push(row.map(escapeCsvValue).join(","));
    }
    lines.push("");
  }

  lines.push(headers.map(escapeCsvValue).join(","));

  for (const row of rows) {
    lines.push(row.map(escapeCsvValue).join(","));
  }

  return lines.join("\n");
}

export function downloadCsv(table: ExportTable, filename: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const csv = buildCsvString(table);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", ensureFileExtension(filename, ".csv"));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}

/**
 * Maps an export cell to a write-excel-file cell. Explicit per-cell types stop
 * the writer from misinferring mixed-type columns (e.g. text metadata rows above
 * numeric data). Export cells are never Date instances — dates are pre-formatted
 * to strings upstream — so there is no Date branch and no date-format requirement.
 */
function toXlsxCell(value: ExportCell): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return { value, type: Number };
  if (typeof value === "boolean") return { value, type: Boolean };
  return { value: String(value), type: String };
}

export async function downloadXlsx(
  sheets: ExportSheet[],
  filename: string
): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  // Guard against empty workbooks (no sheets), which the writer rejects.
  if (!sheets || sheets.length === 0) {
    console.warn("[downloadXlsx] No sheets provided, skipping export", {
      filename,
    });
    return;
  }

  const { default: writeXlsxFile } = await import("write-excel-file/browser");

  // One { data, sheet } config per sheet: metadata rows, a blank separator, the
  // header row, then data rows — mirroring the CSV layout.
  const workbook = sheets.map((sheet) => {
    const { headers, rows, metadataRows } = sheet;
    const data: SheetData = [];

    if (metadataRows && metadataRows.length > 0) {
      for (const row of metadataRows) {
        data.push(row.map(toXlsxCell));
      }
      data.push([]); // blank separator row
    }

    data.push(headers.map(toXlsxCell));

    for (const row of rows) {
      data.push(row.map(toXlsxCell));
    }

    return { data, sheet: sheet.sheetName || "Sheet1" };
  });

  const blob = await writeXlsxFile(workbook).toBlob();
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", ensureFileExtension(filename, ".xlsx"));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}

export async function downloadReportPdfReact(options: {
  filename: string;
  pdfDocument: ReactElement<DocumentProps>;
}): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const { filename, pdfDocument } = options;
  const [{ pdf }] = await Promise.all([import("@react-pdf/renderer")]);
  const blob = await pdf(pdfDocument).toBlob();

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", ensureFileExtension(filename, ".pdf"));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}

interface ExportColumnConfig {
  key: string;
  header: string;
  source: "column" | "details" | "type_specific";
  fieldKey?: string;
  typeKey?: string; // For type-specific fields: the consultation type (e.g., "dm", "hta", "sm")
  sectionKey?: string; // For type-specific fields: the section key (e.g., "exams", "history")
  formatter?: (
    value: unknown,
    consultation: ConsultationMGF
  ) => ConsultationExportCell;
}

// Numbers stay numeric in the sheet; non-numeric leftovers fall back to text.
function formatNumberCell(value: unknown): ConsultationExportCell {
  if (typeof value === "number") return value;
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  // 0 is a valid value (e.g. zero surveillance visits), so test finiteness, not truthiness.
  return Number.isFinite(parsed) ? parsed : String(value);
}

// Formats a Saúde Materna history select as its option label.
function smHistorySelectFormatter(fieldKey: string) {
  return (value: unknown): ConsultationExportCell => {
    const field = MGF_CONSULTATION_TYPE_SECTIONS.sm
      ?.find((s) => s.key === "history")
      ?.fields.find((f) => f.key === fieldKey);
    return formatWithOptions(field, value);
  };
}

const EXPORT_COLUMNS: ExportColumnConfig[] = [
  {
    key: "id",
    header: "ID Consulta",
    source: "column",
    formatter: (value) => (value ? String(value) : null),
  },
  {
    key: "date",
    header: "Data",
    source: "column",
    formatter: (value) => formatDate(value),
  },
  {
    key: "process_number",
    header: "Número de Processo",
    source: "column",
    formatter: (value) => formatNumber(value),
  },
  {
    key: "specialty_year",
    header: "Ano de Especialidade",
    source: "column",
    formatter: (value) => formatNumber(value),
  },
  {
    key: "favorite",
    header: "Favorito",
    source: "column",
    formatter: (value) => formatBoolean(value),
  },
  {
    key: "location",
    header: "Local",
    source: "column",
    formatter: (value) =>
      formatWithOptions(commonFieldByKey.get("location"), value),
  },
  {
    key: "autonomy",
    header: "Autonomia",
    source: "column",
    formatter: (value) =>
      formatWithOptions(commonFieldByKey.get("autonomy"), value),
  },
  {
    key: "sex",
    header: "Sexo",
    source: "column",
    formatter: (value) => formatWithOptions(commonFieldByKey.get("sex"), value),
  },
  {
    key: "age",
    header: "Idade",
    source: "column",
    formatter: (value) => formatNumber(value),
  },
  {
    key: "age_unit",
    header: "Unidade de Idade",
    source: "column",
    formatter: (value) =>
      formatWithOptions(commonFieldByKey.get("age_unit"), value),
  },
  {
    key: "family_type",
    header: "Tipologia de Família",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("family_type"), value),
  },
  {
    key: "school_level",
    header: "Escolaridade",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("school_level"), value),
  },
  {
    key: "profession",
    header: "Profissão",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("profession"), value),
  },
  {
    key: "functional_dependency",
    header: "Grau Dependência Funcional",
    source: "details",
    formatter: (value) => formatWithOptions(mgfFieldByKey.get("functional_dependency"), value),
  },
  {
    key: "housing_context",
    header: "Contexto Habitacional",
    source: "details",
    formatter: (value) => formatWithOptions(mgfFieldByKey.get("housing_context"), value),
  },
  {
    key: "social_vulnerability",
    header: "Vulnerabilidade Social",
    source: "details",
    formatter: (value) => formatWithOptions(mgfFieldByKey.get("social_vulnerability"), value),
  },
  {
    key: "caregiver",
    header: "Cuidador",
    source: "details",
    formatter: (value) => formatWithOptions(mgfFieldByKey.get("caregiver"), value),
  },
  {
    key: "polypharmacy",
    header: "Polimedicação",
    source: "details",
    formatter: (value) => formatWithOptions(mgfFieldByKey.get("polypharmacy"), value),
  },
  {
    key: "vaccination_plan",
    header: "PNV Cumprido",
    source: "details",
    formatter: (value) => formatBoolean(value),
  },
  {
    key: "colorectal_screening",
    header: "Rastreio Cancro Cólon e Recto",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("colorectal_screening"), value),
  },
  {
    key: "breast_screening",
    header: "Rastreio Cancro da Mama",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("breast_screening"), value),
  },
  {
    key: "imc",
    header: "IMC",
    source: "details",
    formatter: (value) => formatNumberCell(value),
  },
  {
    key: "type",
    header: "Tipologia",
    source: "column",
    formatter: (value) => formatWithOptions(mgfFieldByKey.get("type"), value),
  },
  {
    key: "presential",
    header: "Presencial",
    source: "column",
    formatter: (value) => formatBoolean(value),
  },
  {
    key: "own_list",
    header: "Lista Própria",
    source: "details",
    formatter: (value) => formatBoolean(value),
  },
  {
    key: "other_list",
    header: "Outra Lista",
    source: "details",
    formatter: (value) => (value ? String(value) : null),
  },
  {
    key: "smoker",
    header: "Fumador",
    source: "column",
    formatter: (value) => formatWithOptions(mgfFieldByKey.get("smoker"), value),
  },
  {
    key: "chronic_diseases",
    header: "Doenças Crónicas",
    source: "details",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "internship",
    header: "Estágio",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("internship"), value),
  },
  {
    key: "contraceptive",
    header: "Contraceptivo",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("contraceptive"), value),
  },
  {
    key: "new_contraceptive",
    header: "Novo Contraceptivo",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("new_contraceptive"), value),
  },
  {
    key: "cytology_done",
    header: "Realização Citologia",
    source: "details",
    formatter: (value) => formatBoolean(value),
  },
  {
    key: "cytology_up_to_date",
    header: "Citologia Actualizada",
    source: "details",
    formatter: (value) =>
      formatWithOptions(mgfFieldByKey.get("cytology_up_to_date"), value),
  },
  {
    key: "diagnosis",
    header: "Diagnóstico (ICPC-2)",
    source: "details",
    formatter: (value) => formatIcpcCodes(value),
  },
  {
    key: "problems",
    header: "Problemas (ICPC-2)",
    source: "details",
    formatter: (value) => formatIcpcCodes(value),
  },
  {
    key: "new_diagnosis",
    header: "Novo Diagnóstico (ICPC-2)",
    source: "details",
    formatter: (value) => formatIcpcCodes(value),
  },
  {
    key: "referrence",
    header: "Referenciação",
    source: "details",
    // Renders each ReferrenceEntry as "Specialty: code1, code2"; entries joined by "; "
    formatter: (value) => formatReferrenceList(value),
  },
  {
    key: "procedure",
    header: "Procedimento",
    source: "details",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "notes",
    header: "Notas",
    source: "details",
    formatter: (value) => formatTextList(value),
  },
  // Type-specific fields: DM (Diabetes) — shared exams (dm.exams.*)
  {
    key: "dm_exams_creatinina",
    header: "DM - Creatinina (mg/dL)",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "exams",
    fieldKey: "creatinina",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  {
    key: "dm_exams_score2",
    header: "DM - Score2",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "exams",
    fieldKey: "score2",
    formatter: (value) => (value ? String(value) : null),
  },
  {
    key: "dm_exams_albuminuria",
    header: "DM - Albuminuria (mg/g)",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "exams",
    fieldKey: "albuminuria",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  {
    key: "dm_exams_ldl",
    header: "DM - LDL (mg/dL)",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "exams",
    fieldKey: "ldl",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  {
    key: "dm_exams_tfg",
    header: "DM - TFG (mL/min)",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "exams",
    fieldKey: "tfg",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  // DM-specific exams (dm.dm_exams.*)
  {
    key: "dm_exams_hba1c",
    header: "DM - HbA1C (%)",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "dm_exams",
    fieldKey: "hba1c",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  // DM history (dm.history.*)
  {
    key: "dm_history_medicamentos",
    header: "DM - Medicamentos",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "history",
    fieldKey: "medicamentos",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "dm_history_complicacoes",
    header: "DM - Complicações",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "history",
    fieldKey: "complicacoes",
    formatter: (value) => formatTextList(value),
  },
  // HTA history within DM context (dm.hta_history.*)
  {
    key: "dm_hta_history_hta_medicamentos",
    header: "DM - HTA Medicamentos",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "hta_history",
    fieldKey: "hta_medicamentos",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "dm_hta_history_hta_complicacoes",
    header: "DM - HTA Complicações",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "hta_history",
    fieldKey: "hta_complicacoes",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "dm_hta_history_hta_ultima_pas",
    header: "DM - HTA Última PAS",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "hta_history",
    fieldKey: "hta_ultima_pas",
    formatter: formatNumberCell,
  },
  {
    key: "dm_hta_history_hta_ultima_pad",
    header: "DM - HTA Última PAD",
    source: "type_specific",
    typeKey: "dm",
    sectionKey: "hta_history",
    fieldKey: "hta_ultima_pad",
    formatter: formatNumberCell,
  },
  // Type-specific fields: HTA (Hipertensão Arterial)
  {
    key: "hta_exams_creatinina",
    header: "HTA - Creatinina (mg/dL)",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "exams",
    fieldKey: "creatinina",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  {
    key: "hta_exams_score2",
    header: "HTA - Score2",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "exams",
    fieldKey: "score2",
    formatter: (value) => (value ? String(value) : null),
  },
  {
    key: "hta_exams_albuminuria",
    header: "HTA - Albuminuria (mg/g)",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "exams",
    fieldKey: "albuminuria",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  {
    key: "hta_exams_ldl",
    header: "HTA - LDL (mg/dL)",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "exams",
    fieldKey: "ldl",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  {
    key: "hta_exams_tfg",
    header: "HTA - TFG (mL/min)",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "exams",
    fieldKey: "tfg",
    formatter: (value) =>
      typeof value === "number"
        ? value
        : value
        ? Number(value) || String(value)
        : null,
  },
  {
    key: "hta_history_medicamentos",
    header: "HTA - Medicamentos",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "history",
    fieldKey: "medicamentos",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "hta_history_complicacoes",
    header: "HTA - Complicações",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "history",
    fieldKey: "complicacoes",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "hta_history_ultima_pas",
    header: "HTA - Última PAS",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "history",
    fieldKey: "ultima_pas",
    formatter: formatNumberCell,
  },
  {
    key: "hta_history_ultima_pad",
    header: "HTA - Última PAD",
    source: "type_specific",
    typeKey: "hta",
    sectionKey: "history",
    fieldKey: "ultima_pad",
    formatter: formatNumberCell,
  },
  // Type-specific fields: SA (Saúde Adulto) — same cards as HTA
  {
    key: "sa_exams_creatinina",
    header: "SA - Creatinina (mg/dL)",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "exams",
    fieldKey: "creatinina",
    formatter: formatNumberCell,
  },
  {
    key: "sa_exams_score2",
    header: "SA - Score2",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "exams",
    fieldKey: "score2",
    formatter: (value) => (value ? String(value) : null),
  },
  {
    key: "sa_exams_albuminuria",
    header: "SA - Albuminuria (mg/g)",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "exams",
    fieldKey: "albuminuria",
    formatter: formatNumberCell,
  },
  {
    key: "sa_exams_ldl",
    header: "SA - LDL (mg/dL)",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "exams",
    fieldKey: "ldl",
    formatter: formatNumberCell,
  },
  {
    key: "sa_exams_tfg",
    header: "SA - TFG (mL/min)",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "exams",
    fieldKey: "tfg",
    formatter: formatNumberCell,
  },
  {
    key: "sa_hta_history_medicamentos",
    header: "SA - HTA Medicamentos",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "hta_history",
    fieldKey: "medicamentos",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "sa_hta_history_complicacoes",
    header: "SA - HTA Complicações",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "hta_history",
    fieldKey: "complicacoes",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "sa_hta_history_ultima_pas",
    header: "SA - HTA Última PAS",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "hta_history",
    fieldKey: "ultima_pas",
    formatter: formatNumberCell,
  },
  {
    key: "sa_hta_history_ultima_pad",
    header: "SA - HTA Última PAD",
    source: "type_specific",
    typeKey: "sa",
    sectionKey: "hta_history",
    fieldKey: "ultima_pad",
    formatter: formatNumberCell,
  },
  // Type-specific fields: SM (Saúde Materna)
  {
    key: "sm_history_trimestre",
    header: "SM - Trimestre",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "trimestre",
    formatter: smHistorySelectFormatter("trimestre"),
  },
  {
    key: "sm_history_semanas",
    header: "SM - Semanas",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "semanas",
    formatter: (value) => (value ? String(value) : null),
  },
  {
    key: "sm_history_ig_primeira_consulta",
    header: "SM - IG na 1ª Consulta",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "ig_primeira_consulta",
    formatter: (value) => (value ? String(value) : null),
  },
  {
    key: "sm_history_n_consultas_vigilancia",
    header: "SM - Nº Consultas Vigilância",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "n_consultas_vigilancia",
    formatter: formatNumberCell,
  },
  {
    key: "sm_history_gravidez_planeada",
    header: "SM - Gravidez Planeada",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "gravidez_planeada",
    formatter: smHistorySelectFormatter("gravidez_planeada"),
  },
  {
    key: "sm_history_consulta_pre_concepcional",
    header: "SM - Consulta Pré-Concepcional",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "consulta_pre_concepcional",
    formatter: smHistorySelectFormatter("consulta_pre_concepcional"),
  },
  {
    key: "sm_history_alto_risco",
    header: "SM - Gravidez de Alto Risco",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "alto_risco",
    formatter: smHistorySelectFormatter("alto_risco"),
  },
  {
    key: "sm_history_plano_vigilancia",
    header: "SM - Plano de Vigilância",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "plano-vigilancia",
    formatter: (value) => formatTextList(value),
  },
  {
    key: "sm_history_complicacoes",
    header: "SM - Complicações",
    source: "type_specific",
    typeKey: "sm",
    sectionKey: "history",
    fieldKey: "complicacoes",
    formatter: (value) => formatTextList(value),
  },
];

export function mapConsultationsToExportTable(
  consultations: ConsultationMGF[]
): ConsultationExportTable {
  const headers = EXPORT_COLUMNS.map((col) => col.header);

  const rows = consultations.map<ConsultationExportCell[]>((consultation) => {
    return EXPORT_COLUMNS.map((col) => {
      const fieldKey = col.fieldKey ?? col.key;
      let rawValue: unknown;

      if (col.source === "column") {
        rawValue = (consultation as Record<string, unknown>)[fieldKey];
      } else if (col.source === "type_specific") {
        // Get consultation type from the consultation
        const consultationType = consultation.type as string | undefined;
        if (
          consultationType &&
          col.typeKey &&
          col.sectionKey &&
          consultationType.toLowerCase() === col.typeKey
        ) {
          rawValue = getTypeSpecificValue(
            consultation,
            consultationType,
            col.sectionKey,
            fieldKey
          );
        } else {
          rawValue = null;
        }
      } else {
        // source === "details"
        rawValue = getDetailsValue(consultation, fieldKey);
      }

      let cellValue: ConsultationExportCell;

      if (col.formatter) {
        cellValue = col.formatter(rawValue, consultation);
      } else if (rawValue === null || rawValue === undefined) {
        cellValue = null;
      } else if (typeof rawValue === "number") {
        cellValue = rawValue;
      } else {
        cellValue = String(rawValue);
      }

      // Prevent Excel formula injection: prefix any string starting with a
      // formula-trigger character with a single quote so Excel treats it as
      // a literal (applies to both formatter output and raw fallback values).
      if (typeof cellValue === "string" && /^[=+\-@\t\r]/.test(cellValue)) {
        return `'${cellValue}`;
      }
      return cellValue;
    });
  });

  return { headers, rows };
}

// -----------------------------------------------------------------------------
// Metrics export mapping
// -----------------------------------------------------------------------------

function formatSexForMetrics(sex: string): string {
  const labels: Record<string, string> = {
    m: "Masculino",
    f: "Feminino",
    other: "Outro",
  };
  return labels[sex] ?? sex;
}

function formatPresentialCategory(value: string): string {
  if (value === "true") return "Presencial";
  if (value === "false") return "Não presencial (inclui actos médicos)";
  return value;
}

export function buildMetricsExportSheets(params: {
  metrics: ConsultationMetrics;
  metadataRows: ExportCell[][];
  activeTab: string;
}): ExportSheet[] {
  console.log(
    "[buildMetricsExportSheets] Building metrics export sheets",
    params
  );
  const { metrics, metadataRows, activeTab } = params;

  const sheets: ExportSheet[] = [];

  // Helper: attach metadata rows only to the first sheet so we
  // include filters/specialty info without duplicating it everywhere.
  const pushWithMetadata = (sheet: Omit<ExportSheet, "metadataRows">) => {
    if (sheets.length === 0) {
      sheets.push({
        ...sheet,
        metadataRows,
      });
    } else {
      sheets.push(sheet);
    }
  };

  if (activeTab === TAB_CONSTANTS.METRICS_SUB_TABS.GENERAL) {
    // Resumo sheet (only for Geral tab)
    const resumoHeaders = ["Métrica", "Valor"];
    const resumoRows: ExportCell[][] = [
      ["Total de consultas", metrics.totalConsultations],
      // Patients (NOC): sex, age ranges and average age use each NOC's latest consultation.
      ["Total de utentes (NOC)", metrics.totalPatients],
      [
        "Idade média dos utentes",
        Number.isFinite(metrics.averageAge)
          ? metrics.averageAge.toFixed(1)
          : null,
      ],
    ];
    pushWithMetadata({
      sheetName: "Resumo",
      headers: resumoHeaders,
      rows: resumoRows,
    });

    // Sexo
    if (metrics.bySex.length > 0) {
      pushWithMetadata({
        sheetName: "Sexo",
        headers: ["Sexo", "Utentes"],
        rows: metrics.bySex.map((item) => [
          formatSexForMetrics(String(item.sex)),
          item.count,
        ]),
      });
    }

    // Faixa etária
    if (metrics.byAgeRange.length > 0) {
      pushWithMetadata({
        sheetName: "Faixa etária",
        headers: ["Faixa", "Utentes"],
        rows: metrics.byAgeRange.map((item) => [item.range, item.count]),
      });
    }
  } else if (activeTab === TAB_CONSTANTS.METRICS_SUB_TABS.CONSULTATIONS) {
    // Tipologia
    if (metrics.byType.length > 0) {
      pushWithMetadata({
        sheetName: "Tipologia",
        headers: ["Valor", "Label", "Consultas"],
        rows: metrics.byType.map((item) => [item.type, item.label, item.count]),
      });
    }

    // Presencial
    if (metrics.byPresential.length > 0) {
      pushWithMetadata({
        sheetName: "Presencial",
        headers: ["Categoria", "Consultas"],
        rows: [
          ...metrics.byPresential.map((item): ExportCell[] => [
            formatPresentialCategory(String(item.presential)),
            item.count,
          ]),
          [
            "Consultas Telefónicas (não presenciais, exceto actos médicos)",
            metrics.phoneConsultations,
          ],
        ],
      });
    }

    // Caracterização do Utente
    // Tipologia de Família
    if (metrics.byFamilyType.length > 0) {
      pushWithMetadata({
        sheetName: "Tipologia de Família",
        headers: ["Categoria", "Consultas"],
        rows: metrics.byFamilyType.map((item) => [
          formatWithOptions(mgfFieldByKey.get("family_type"), item.familyType),
          item.count,
        ]),
      });
    }

    // Escolaridade
    if (metrics.bySchoolLevel.length > 0) {
      pushWithMetadata({
        sheetName: "Escolaridade",
        headers: ["Categoria", "Consultas"],
        rows: metrics.bySchoolLevel.map((item) => [
          formatWithOptions(
            mgfFieldByKey.get("school_level"),
            item.schoolLevel
          ),
          item.count,
        ]),
      });
    }

    // História Clínica
    // Fumador
    if (metrics.bySmoker.length > 0) {
      pushWithMetadata({
        sheetName: "Fumador",
        headers: ["Categoria", "Consultas"],
        rows: metrics.bySmoker.map((item) => [
          formatWithOptions(mgfFieldByKey.get("smoker"), item.smoker),
          item.count,
        ]),
      });
    }

    // PNV Cumprido
    if (metrics.byVaccinationPlan.length > 0) {
      pushWithMetadata({
        sheetName: "PNV Cumprido",
        headers: ["Categoria", "Consultas"],
        rows: metrics.byVaccinationPlan.map((item) => [
          formatBoolean(item.vaccinationPlan),
          item.count,
        ]),
      });
    }

    // Contracetivos
    // Contraceptivo
    if (metrics.byContraceptive.length > 0) {
      pushWithMetadata({
        sheetName: "Contraceptivo",
        headers: ["Categoria", "Consultas"],
        rows: metrics.byContraceptive.map((item) => [
          formatWithOptions(
            mgfFieldByKey.get("contraceptive"),
            item.contraceptive
          ),
          item.count,
        ]),
      });
    }

    // Novo contraceptivo
    if (metrics.byNewContraceptive.length > 0) {
      pushWithMetadata({
        sheetName: "Novo contraceptivo",
        headers: ["Categoria", "Consultas"],
        rows: metrics.byNewContraceptive.map((item) => [
          formatWithOptions(
            mgfFieldByKey.get("new_contraceptive"),
            item.newContraceptive
          ),
          item.count,
        ]),
      });
    }

    // Realização Citologia
    if (metrics.byCytologyDone.length > 0) {
      pushWithMetadata({
        sheetName: "Realização Citologia",
        headers: ["Categoria", "Consultas"],
        rows: metrics.byCytologyDone.map((item) => [
          formatBoolean(item.cytologyDone),
          item.count,
        ]),
      });
    }

    // Citologia Actualizada
    if (metrics.byCytologyUpToDate.length > 0) {
      pushWithMetadata({
        sheetName: "Citologia Actualizada",
        headers: ["Categoria", "Consultas"],
        rows: metrics.byCytologyUpToDate.map((item) => [
          formatWithOptions(
            mgfFieldByKey.get("cytology_up_to_date"),
            item.cytologyUpToDate
          ),
          item.count,
        ]),
      });
    }

    // Idosos ≥ 65: one sheet per field, with option labels
    const elderlySheets = [
      ["Grau Dependência Funcional", "functional_dependency", metrics.byFunctionalDependency.map((i) => [i.functionalDependency, i.count] as const)],
      ["Contexto Habitacional", "housing_context", metrics.byHousingContext.map((i) => [i.housingContext, i.count] as const)],
      ["Vulnerabilidade Social", "social_vulnerability", metrics.bySocialVulnerability.map((i) => [i.socialVulnerability, i.count] as const)],
      ["Cuidador", "caregiver", metrics.byCaregiver.map((i) => [i.caregiver, i.count] as const)],
      ["Polimedicação", "polypharmacy", metrics.byPolypharmacy.map((i) => [i.polypharmacy, i.count] as const)],
    ] as const;
    for (const [sheetName, fieldKey, items] of elderlySheets) {
      if (items.length === 0) continue;
      pushWithMetadata({
        sheetName,
        headers: ["Categoria", "Consultas"],
        rows: items.map(([value, count]) => [
          formatWithOptions(mgfFieldByKey.get(fieldKey), value),
          count,
        ]),
      });
    }

    // Diagnósticos
    // Diagnóstico (ICPC-2)
    if (metrics.byDiagnosis.length > 0) {
      pushWithMetadata({
        sheetName: "Diagnóstico (ICPC-2)",
        headers: ["Código", "Consultas"],
        rows: metrics.byDiagnosis
          .filter((item) => item.count > 0)
          .map((item) => [item.code, item.count]),
      });
    }

    // Problemas (ICPC-2)
    if (metrics.byProblems.length > 0) {
      pushWithMetadata({
        sheetName: "Problemas (ICPC-2)",
        headers: ["Código", "Consultas"],
        rows: metrics.byProblems
          .filter((item) => item.count > 0)
          .map((item) => [item.code, item.count]),
      });
    }

    // Novo Diagnóstico (ICPC-2)
    if (metrics.byNewDiagnosis.length > 0) {
      pushWithMetadata({
        sheetName: "Novo Diagnóstico (ICPC-2)",
        headers: ["Código", "Consultas"],
        rows: metrics.byNewDiagnosis
          .filter((item) => item.count > 0)
          .map((item) => [item.code, item.count]),
      });
    }
  }

  return sheets;
}

interface ReportExportTableParams {
  reportData: MGFReportData;
  metadataRows: ExportCell[][];
  reportLabel: string;
}

interface ReportExportSheetsParams {
  reportData: MGFReportData;
  metadataRows: ExportCell[][];
  reportLabel: string;
}

const WEEK_HEADERS = [
  "Semana",
  "Período",
  "Consultas",
  "Dias únicos",
] satisfies (string | number)[];

const URGENCY_HEADERS = [
  "Seleção",
  "Internship",
  "Detalhe",
  "Valor",
] satisfies (string | number)[];
const URGENCY_AUTONOMY_HEADERS = [
  "Seleção",
  "Internship",
  "Contexto",
  "Autonomia",
  "Consultas",
] satisfies (string | number)[];

const FORMATION_HEADERS = ["Formação", "Detalhe", "Valor", "Extra"] satisfies (
  | string
  | number
)[];

export function buildReportExportMetadataRows(params: {
  specialtyCode?: string | null;
  reportLabel: string;
  reportKey: string;
}): ExportCell[][] {
  const { specialtyCode, reportLabel, reportKey } = params;
  const now = new Date();
  const exportDate = now.toLocaleString("pt-PT");
  return [
    ["Exportado em", exportDate],
    ["Especialidade", specialtyCode ? specialtyCode.toUpperCase() : "N/A"],
    ["Relatório", reportLabel],
    ["Chave do relatório", reportKey],
  ];
}

export function buildReportExportTable(
  params: ReportExportTableParams
): ExportTable {
  const { reportData, metadataRows, reportLabel } = params;
  const rows: ExportRow[] = [];

  rows.push(["Informação", "Relatório", reportLabel]);

  if (reportData.summary) {
    addReportSummaryRows(rows, reportData.summary);
  }

  if (reportData.unitSampleBreakdown) {
    addUnitSampleRows(rows, reportData.unitSampleBreakdown);
  }

  addWeekRows(rows, "Semanas selecionadas", reportData.sampleWeeks);
  addWeekRows(rows, "Semanas ano 2", reportData.firstHalfWeeks);
  addWeekRows(rows, "Semanas ano 3", reportData.secondHalfWeeks);

  addUrgencyRows(rows, reportData.urgencySelection);
  addUrgencyAutonomyBreakdownRows(rows, reportData.urgencySelection);
  addInternshipRows(rows, reportData.internshipsSamples);
  addTopProblemsRows(rows, reportData.topProblems);

  return {
    metadataRows,
    headers: ["Seção", "Detalhe", "Valor"],
    rows,
  };
}

export function buildReportExportSheets(
  params: ReportExportSheetsParams
): ExportSheet[] {
  const { reportData, metadataRows } = params;
  const sheets: ExportSheet[] = [];

  const pushSheet = (sheet: Omit<ExportSheet, "metadataRows">) => {
    if (sheet.rows.length === 0) return;
    if (sheets.length === 0) {
      sheets.push({ ...sheet, metadataRows });
    } else {
      sheets.push(sheet);
    }
  };

  if (reportData.summary) {
    const summaryRows: ExportCell[][] = [];
    summaryRows.push([
      "Total de consultas",
      reportData.summary.totalConsultations,
    ]);
    summaryRows.push([
      "Consultas presenciais",
      reportData.summary.presentialCounts.presential,
    ]);
    summaryRows.push([
      "Consultas não presenciais",
      reportData.summary.presentialCounts.remote,
    ]);
    Object.entries(reportData.summary.typeCounts)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([type, count]) => {
        summaryRows.push([`Tipo: ${type}`, count]);
      });
    Object.entries(reportData.summary.autonomyCounts)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([autonomy, count]) => {
        summaryRows.push([`Autonomia: ${autonomy}`, count]);
      });
    pushSheet({
      sheetName: "Resumo",
      headers: ["Métrica", "Valor"],
      rows: summaryRows,
    });
  }

  if (reportData.unitSampleBreakdown) {
    pushSheet({
      sheetName: "Unidade",
      headers: ["Autonomia", "Presencial", "Não presencial", "Total"],
      rows: Object.entries(reportData.unitSampleBreakdown.autonomy)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([autonomy, entry]) => {
          const presentialTrue = entry.presential.get(true)?.consultations ?? 0;
          const presentialFalse =
            entry.presential.get(false)?.consultations ?? 0;
          return [
            autonomy,
            presentialTrue,
            presentialFalse,
            entry.consultations,
          ];
        }),
    });

    const detailRows: ExportCell[][] = [];
    Object.entries(reportData.unitSampleBreakdown.autonomy)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([autonomy, entry]) => {
        entry.presential.forEach((detail, key) => {
          Object.entries(detail.typeCounts ?? {})
            .sort(([a], [b]) => a.localeCompare(b))
            .forEach(([type, count]) => {
              detailRows.push([
                autonomy,
                key ? "Presencial" : "Não presencial",
                type,
                count,
              ]);
            });
        });
      });

    pushSheet({
      sheetName: "Unidade (Detalhe)",
      headers: ["Autonomia", "Presencialidade", "Tipologia", "Consultas"],
      rows: detailRows,
    });
  }

  addWeekSheet(reportData.sampleWeeks, "Semanas selecionadas", pushSheet);
  addWeekSheet(reportData.firstHalfWeeks, "Semanas ano 2", pushSheet);
  addWeekSheet(reportData.secondHalfWeeks, "Semanas ano 3", pushSheet);

  if (reportData.urgencySelection && reportData.urgencySelection.length > 0) {
    const rows: ExportCell[][] = [];
    reportData.urgencySelection.forEach((selection) => {
      rows.push([
        selection.label,
        selection.internship,
        "Total consultas",
        selection.totalConsultations,
      ]);
      selection.days.forEach((day) => {
        rows.push([
          selection.label,
          selection.internship,
          day.date,
          day.consultations,
        ]);
      });
    });
    pushSheet({
      sheetName: "Urgência",
      headers: URGENCY_HEADERS,
      rows,
    });

    const autonomyRows: ExportCell[][] = [];
    reportData.urgencySelection.forEach((selection) => {
      Object.entries(selection.autonomyTotals)
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([autonomy, count]) => {
          autonomyRows.push([
            selection.label,
            selection.internship,
            "Total",
            autonomy,
            count,
          ]);
        });

      selection.days.forEach((day) => {
        Object.entries(day.autonomyCounts)
          .sort(([a], [b]) => a.localeCompare(b))
          .forEach(([autonomy, count]) => {
            autonomyRows.push([
              selection.label,
              selection.internship,
              `Dia ${day.date}`,
              autonomy,
              count,
            ]);
          });
      });
    });

    if (autonomyRows.length > 0) {
      pushSheet({
        sheetName: "Urgência (Autonomias)",
        headers: URGENCY_AUTONOMY_HEADERS,
        rows: autonomyRows,
      });
    }
  }

  // Only create sheet if there are samples with actual data
  if (
    reportData.internshipsSamples &&
    reportData.internshipsSamples.length > 0 &&
    reportData.internshipsSamples.some(
      (sample) =>
        (sample.weeks?.length ?? 0) > 0 ||
        Object.values(sample.autonomyCounts ?? {}).some((count) => count > 0)
    )
  ) {
    const rows: ExportCell[][] = [];
    reportData.internshipsSamples.forEach((sample) => {
      // Only process samples with actual data
      const hasWeeks = (sample.weeks?.length ?? 0) > 0;
      const hasAutonomyCounts = Object.values(sample.autonomyCounts ?? {}).some(
        (count) => count > 0
      );
      if (!hasWeeks && !hasAutonomyCounts) return;

      const totalConsultations = sample.weeks.reduce(
        (sum, week) => sum + week.consultations,
        0
      );
      rows.push([sample.label, "Total de semanas", sample.weeks.length, ""]);
      rows.push([sample.label, "Consultas totais", totalConsultations, ""]);
      sample.weeks.forEach((week) => {
        rows.push([
          sample.label,
          `Semana ${week.weekKey}`,
          `${week.startDate} → ${week.endDate}`,
          week.consultations,
        ]);
      });
      Object.entries(sample.autonomyCounts)
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([autonomy, count]) => {
          rows.push([sample.label, `Autonomia ${autonomy}`, count, ""]);
        });
    });
    // Only push sheet if there are rows
    if (rows.length > 0) {
      pushSheet({
        sheetName: "Formações complementares",
        headers: FORMATION_HEADERS,
        rows,
      });
    }
  }

  if (reportData.topProblems && reportData.topProblems.length > 0) {
    pushSheet({
      sheetName: "Top problemas",
      headers: ["Código", "Consultas"],
      rows: reportData.topProblems.map((problem) => [
        problem.code,
        problem.count,
      ]),
    });
  }

  return sheets;
}

function addReportSummaryRows(rows: ExportRow[], summary: MGFReportSummary) {
  rows.push(["Resumo", "Total de consultas", summary.totalConsultations]);
  rows.push([
    "Resumo",
    "Consultas presenciais",
    summary.presentialCounts.presential,
  ]);
  rows.push([
    "Resumo",
    "Consultas não presenciais",
    summary.presentialCounts.remote,
  ]);
  Object.entries(summary.typeCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([type, count]) => {
      rows.push(["Resumo", `Tipo: ${type}`, count]);
    });
  Object.entries(summary.autonomyCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([autonomy, count]) => {
      rows.push(["Resumo", `Autonomia: ${autonomy}`, count]);
    });
}

function addUnitSampleRows(rows: ExportRow[], breakdown: UnitSampleBreakdown) {
  rows.push(["Unidade", "Consultas totais", breakdown.totalConsultations]);
  Object.entries(breakdown.autonomy)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([autonomy, entry]) => {
      rows.push([
        "Unidade",
        `Autonomia ${autonomy} - Consultas`,
        entry.consultations,
      ]);
      entry.presential.forEach((detail, key) => {
        rows.push([
          "Unidade",
          `Autonomia ${autonomy} - ${key ? "Presencial" : "Não presencial"}`,
          detail.consultations,
        ]);

        Object.entries(detail.typeCounts ?? {})
          .sort(([a], [b]) => a.localeCompare(b))
          .forEach(([type, count]) => {
            rows.push([
              "Unidade",
              `Autonomia ${autonomy} - ${
                key ? "Presencial" : "Não presencial"
              } - Tipo: ${type}`,
              count,
            ]);
          });
      });
    });
}

function addWeekRows(rows: ExportRow[], section: string, weeks?: WeekSample[]) {
  if (!weeks || weeks.length === 0) return;
  weeks.forEach((week) => {
    rows.push([
      section,
      `${week.startDate} → ${week.endDate}`,
      `${week.consultations} consultas (${week.uniqueDays} dias)`,
    ]);
  });
}

function addUrgencyRows(rows: ExportRow[], selections?: UrgencySelection[]) {
  if (!selections || selections.length === 0) return;
  selections.forEach((selection) => {
    rows.push([
      "Urgência",
      `${selection.label} (${selection.internship})`,
      `${selection.totalConsultations} consultas`,
    ]);
    selection.days.forEach((day) => {
      rows.push([
        "Urgência",
        `Dia ${day.date}`,
        `${day.consultations} consultas`,
      ]);
    });
  });
}

function addUrgencyAutonomyBreakdownRows(
  rows: ExportRow[],
  selections?: UrgencySelection[]
) {
  if (!selections || selections.length === 0) return;

  rows.push([]);
  rows.push(["Urgência - Autonomias", "Seleção/Contexto", "Consultas"]);

  selections.forEach((selection) => {
    Object.entries(selection.autonomyTotals)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([autonomy, count]) => {
        rows.push([
          "Urgência - Autonomias",
          `${selection.label} (${selection.internship}) - Total - Autonomia ${autonomy}`,
          `${count} consultas`,
        ]);
      });

    selection.days.forEach((day) => {
      Object.entries(day.autonomyCounts)
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([autonomy, count]) => {
          rows.push([
            "Urgência - Autonomias",
            `${selection.label} (${selection.internship}) - Dia ${day.date} - Autonomia ${autonomy}`,
            `${count} consultas`,
          ]);
        });
    });
  });
}

function addInternshipRows(rows: ExportRow[], samples?: InternshipsSample[]) {
  if (!samples || samples.length === 0) return;
  samples.forEach((sample) => {
    const totalConsultations = sample.weeks.reduce(
      (sum, week) => sum + week.consultations,
      0
    );
    rows.push([
      "Formações",
      sample.label,
      `${totalConsultations} consultas (${sample.weeks.length} semanas)`,
    ]);
    Object.entries(sample.autonomyCounts)
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([autonomy, count]) => {
        rows.push(["Formações", `Autonomia ${autonomy}`, `${count} consultas`]);
      });
  });
}

function addTopProblemsRows(rows: ExportRow[], problems?: ProblemCount[]) {
  if (!problems || problems.length === 0) return;
  problems.forEach((problem) => {
    rows.push(["Problemas", problem.code, `${problem.count} consultas`]);
  });
}

function addWeekSheet(
  weeks: WeekSample[] | undefined,
  name: string,
  pushSheet: (sheet: Omit<ExportSheet, "metadataRows">) => void
) {
  if (!weeks || weeks.length === 0) return;
  const rows = weeks.map((week) => [
    week.weekKey,
    `${week.startDate} → ${week.endDate}`,
    week.consultations,
    week.uniqueDays,
  ]);
  pushSheet({
    sheetName: name,
    headers: WEEK_HEADERS,
    rows,
  });
}
