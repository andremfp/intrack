import {
  MGF_CONSULTATION_TYPE_SECTIONS,
  MGF_FIELDS,
  getSpecialtyMainLocation,
} from "@/constants";
import type { Specialty } from "@/lib/api/specialties";
import type { ConsultationMetrics } from "@/lib/api/consultations";

// Helper to get label from field options
export function getFieldLabel(fieldKey: string, value: string): string {
  const field = MGF_FIELDS.find((f) => f.key === fieldKey);
  if (field && field.options) {
    const option = field.options.find((opt) => {
      const optValue = "value" in opt ? opt.value : "code" in opt ? opt.code : undefined;
      return optValue === value;
    });
    if (option) {
      const label = "label" in option ? option.label : "description" in option ? option.description : undefined;
      return label ?? value;
    }
  }
  return value;
}

// WHO IMC buckets keyed by the metrics API (see IMC_BUCKETS)
const IMC_LABELS: Record<string, string> = {
  under: "Baixo peso (< 18,5)",
  normal: "Normal (18,5–24,9)",
  over: "Excesso de peso (25–29,9)",
  obese: "Obesidade (≥ 30)",
};

export function getImcLabel(key: string): string {
  return IMC_LABELS[key] ?? key;
}

// Label of an HTA history option (medicamentos / complicacoes)
export function getHtaOptionLabel(fieldKey: string, value: string): string {
  const section = MGF_CONSULTATION_TYPE_SECTIONS.hta?.find(
    (s) => s.key === "history"
  );
  const field = section?.fields.find((f) => f.key === fieldKey);
  return field?.options?.find((o) => o.value === value)?.label ?? value;
}

// Label of a diabetes history option (medicamentos / complicacoes)
export function getDmOptionLabel(fieldKey: string, value: string): string {
  const section = MGF_CONSULTATION_TYPE_SECTIONS.dm?.find(
    (s) => s.key === "history"
  );
  const field = section?.fields.find((f) => f.key === fieldKey);
  return field?.options?.find((o) => o.value === value)?.label ?? value;
}

// Label of a Saúde Materna history option (trimestre / sim-não fields)
export function getSmOptionLabel(fieldKey: string, value: string): string {
  const section = MGF_CONSULTATION_TYPE_SECTIONS.sm?.find(
    (s) => s.key === "history"
  );
  const field = section?.fields.find((f) => f.key === fieldKey);
  return field?.options?.find((o) => o.value === value)?.label ?? value;
}

const SM_IG_LABELS: Record<string, string> = {
  le12: "≤ 12+6 semanas",
  ge13: "≥ 13+0 semanas",
};

export function getSmGestationalAgeLabel(key: string): string {
  return SM_IG_LABELS[key] ?? key;
}

const SM_SURVEILLANCE_LABELS: Record<string, string> = {
  "0": "Sem consultas",
  "1-3": "1 a 3 consultas",
  "4-5": "4 a 5 consultas",
  "6+": "6 ou mais consultas",
};

export function getSmSurveillanceLabel(key: string): string {
  return SM_SURVEILLANCE_LABELS[key] ?? key;
}

const HBA1C_LABELS: Record<string, string> = {
  le65: "≤ 6,5%",
  le8: "> 6,5% a ≤ 8%",
  gt8: "> 8%",
};

export function getHbA1cLabel(key: string): string {
  return HBA1C_LABELS[key] ?? key;
}

const BP_CONTROL_LABELS: Record<string, string> = {
  controlled: "Controlada (PAS ≤ 120 e PAD ≤ 70)",
  elevated: "Elevada",
  uncontrolled: "Não controlada (PAS ≥ 140 ou PAD ≥ 90)",
};

export function getBpControlLabel(key: string): string {
  return BP_CONTROL_LABELS[key] ?? key;
}

export function getMedicationCountLabel(key: string): string {
  return key === "0" ? "Sem medicação" : `${key} medicamento${key === "1" ? "" : "s"}`;
}

// Boolean metrics are keyed "true"/"false" by the metrics API
export function getBooleanLabel(key: string): string {
  return key === "true" ? "Sim" : "Não";
}

// Helper to map sex codes to labels
export function getSexLabel(sex: string): string {
  const sexLabels: Record<string, string> = {
    m: "Masculino",
    f: "Feminino",
    other: "Outro",
  };
  return sexLabels[sex] || sex;
}

import type { ConsultationsFilters } from "@/lib/api/consultations";

// Re-export for convenience
export type { ConsultationsFilters };

/**
 * Maps enabled filter fields to their corresponding data field keys in ConsultationsFilters.
 * This mirrors the logic in mapEnabledFieldsToSetterFields but returns the data field names.
 */
export function mapEnabledFieldsToDataFields(
  enabledFields: string[]
): Array<keyof ConsultationsFilters> {
  const dataFields: Array<keyof ConsultationsFilters> = [];

  for (const field of enabledFields) {
    switch (field) {
      case "ageRange":
        dataFields.push("ageMin", "ageMax");
        break;
      case "dateRange":
        dataFields.push("dateFrom", "dateTo");
        break;
      case "year":
      case "location":
      case "internship":
      case "sex":
      case "autonomy":
      case "processNumber":
      case "type":
      case "presential":
      case "smoker":
      case "contraceptive":
      case "new_contraceptive":
      case "cytology_done":
      case "cytology_up_to_date":
      case "functional_dependency":
      case "housing_context":
      case "social_vulnerability":
      case "caregiver":
      case "polypharmacy":
      case "family_type":
      case "school_level":
      case "profession":
      case "vaccination_plan":
      case "trimestre":
      case "gravidez_planeada":
      case "consulta_pre_concepcional":
      case "alto_risco":
        dataFields.push(field as keyof ConsultationsFilters);
        break;
    }
  }

  return dataFields;
}

/**
 * Shared props type for metrics tab components.
 * Simplifies prop passing by using a filters object and setFilter function
 * instead of individual props for each filter.
 */
export interface MetricsTabProps {
  specialty: Specialty | null;
  filters: ConsultationsFilters;
  setFilter: <K extends keyof ConsultationsFilters>(
    key: K,
    value: ConsultationsFilters[K]
  ) => void;
  metrics: ConsultationMetrics;
  hasActiveFilters?: boolean;
  onExportExcel?: () => void;
  isExportingExcel?: boolean;
  isExportDisabled?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

/**
 * Extended props for GeneralTab which includes getSexLabel helper and userId.
 */
export interface GeneralTabProps extends MetricsTabProps {
  userId: string;
  getSexLabel: (sex: string) => string;
  implicitFilters?: Partial<ConsultationsFilters>;
  excludeType?: string;
}

/**
 * Filters every metrics tab applies without showing them as active filters:
 * metrics only cover the specialty's main location (Unidade de Saúde for MGF).
 * Being explicit avoids relying on `type` being NULL outside that location.
 */
export function getMetricsImplicitFilters(
  specialtyCode: string | undefined
): { location?: string } {
  if (!specialtyCode) return {};
  const { value } = getSpecialtyMainLocation(specialtyCode);
  return value ? { location: value } : {};
}
