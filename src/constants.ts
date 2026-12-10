export const SCROLLBAR_CLASSES =
  "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-muted-foreground/20 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-corner]:bg-transparent hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/40";

// User-related constants
export const USER_CONSTANTS = {
  MAX_DISPLAY_NAME_LENGTH: 30,
} as const;

// Pagination constants
export const PAGINATION_CONSTANTS = {
  CONSULTATIONS_PAGE_SIZE: 50,
} as const;

// Max consultations per user and specialty; mirrors the `enforce_consultation_limit`
// trigger in supabase/migrations, which stays the authoritative guard.
export const CONSULTATION_LIMIT = 5_000;
export const EXPORT_MAX_ROWS = CONSULTATION_LIMIT;
// Tab constants
export const TAB_CONSTANTS = {
  MAIN_TABS: {
    METRICS: "Métricas",
    CONSULTATIONS: "Consultas",
    REPORTS: "Relatórios",
  },
  METRICS_SUB_TABS: {
    GENERAL: "Geral",
    CONSULTATIONS: "Consultas",
  },
} as const;

// Specialty codes
export const SPECIALTY_CODES = {
  MGF: "mgf",
} as const;

// Import ICPC-2 codes
import { MGF_ICPC2_CODES } from "./icpc2-codes";
import { PROFESSIONS } from "./professions";
import type { FilterFieldType } from "@/components/filters/types";

// Common types
export type TabType = "Métricas" | "Consultas" | string; // string allows "Métricas.Geral", "Métricas.Consultas", "Métricas.ICPC-2", "Consultas.1", "Consultas.2", etc.

// Get ICPC-2 codes for a specialty
export function getICPC2Codes(specialtyCode: string) {
  switch (specialtyCode) {
    case SPECIALTY_CODES.MGF:
      return MGF_ICPC2_CODES;
    default:
      return [];
  }
}

// Field type definitions for forms
export type FieldType =
  | "text"
  | "multi-select"
  | "boolean"
  | "select"
  | "combobox"
  | "number"
  | "text-list"
  | "code-search"
  | "referrence-list";

// A single referrence entry: maps one referrence to its ICPC-2 motives (may be empty array)
export type ReferrenceEntry = { [referrence: string]: string[] };

export type FieldRuleContext = {
  location?: string;
  sex?: string;
  type?: string;
  own_list?: boolean;
  /** Patient age as entered, in `age_unit` units. */
  age?: number;
  age_unit?: string;
};

/** Minimum age, in years, that unlocks the "Idosos ≥ 65" card. */
export const ELDERLY_MIN_AGE_YEARS = 65;

/** True when the patient is at least ELDERLY_MIN_AGE_YEARS old. */
export function isElderlyAge(ctx: FieldRuleContext): boolean {
  const age = ageInYears(ctx);
  return age !== null && age >= ELDERLY_MIN_AGE_YEARS;
}

/** Age range, in years (inclusive), that unlocks the cancer screening fields. */
export const SCREENING_MIN_AGE_YEARS = 40;
export const SCREENING_MAX_AGE_YEARS = 76;

/** True when the patient's age in years is within the screening range. */
export function isScreeningAge(ctx: FieldRuleContext): boolean {
  const age = ageInYears(ctx);
  return (
    age !== null &&
    age >= SCREENING_MIN_AGE_YEARS &&
    age <= SCREENING_MAX_AGE_YEARS
  );
}

/**
 * The patient's age in years, or null when unknown. Only ages given in years
 * count; a missing unit is treated as years (the form's default).
 */
function ageInYears(ctx: FieldRuleContext): number | null {
  const { age, age_unit } = ctx;
  if (typeof age !== "number" || !Number.isFinite(age)) return null;
  if (age_unit && age_unit !== "years") return null;
  return age;
}

export type FieldRule =
  | "always"
  | "never"
  | ((ctx: FieldRuleContext) => boolean);

export interface SpecialtyField {
  key: string;
  label: string;
  type: FieldType;
  requiredWhen?: FieldRule;
  visibleWhen?: FieldRule;
  defaultValue?: string | number | boolean | null;
  options?: SpecialtyFieldOption[];
  /** Secondary ICPC-2 code options — used by "referrence-list" fields for the motive search */
  icpcOptions?: SpecialtyFieldOption[];
  placeholder?: string;
  units?: string;
  /**
   * Exact-format constraint for "text" fields, enforced on form submit and on
   * import. Only checked when the value is non-empty — use `requiredWhen` to
   * make the field mandatory. Must be flag-free (a `g` regex is stateful
   * across `.test()` calls).
   */
  pattern?: RegExp;
  /** User-facing message shown when `pattern` does not match. */
  patternMessage?: string;
  /**
   * Bounds (inclusive) for "number" fields, enforced on form submit and on
   * import. Only checked when the value is non-empty.
   */
  min?: number;
  max?: number;
  /** "number" fields: reject decimals. */
  integer?: boolean;
  /** "number" fields: maximum number of decimal places (e.g. 1 for 24.5). */
  decimals?: number;
  section?: string; // Optional section grouping for UI organization
  mainLocation?: string; // Main location for specialty (used for general metrics tab)
  multiple?: boolean; // For code-search fields: true = multiple selection, false/undefined = single selection
}

// Traditional select/combobox options use value/label
// Code-search options use code/description
export type SpecialtyFieldOption =
  | { value: string; label: string; code?: never; description?: never }
  | { code: string; description: string; value?: never; label?: never };

export interface ConstultationTypeSection {
  key: string;
  label: string;
  fields: SpecialtyField[];
  section?: string; // Optional section grouping for UI organization
  visibleWhen?: FieldRule;
}

// Common fields present in all consultations
export const COMMON_CONSULTATION_FIELDS: SpecialtyField[] = [
  {
    key: "date",
    label: "Data",
    type: "text",
    requiredWhen: "always",
  },
  {
    key: "process_number",
    label: "Número de Processo",
    type: "number",
    requiredWhen: "always",
  },
  {
    key: "sex",
    label: "Sexo",
    type: "select",
    requiredWhen: "always",
    options: [
      { value: "f", label: "Feminino" },
      { value: "m", label: "Masculino" },
      { value: "other", label: "Outro" },
    ],
  },
  {
    key: "age",
    label: "Idade",
    type: "number",
    requiredWhen: "always",
  },
  {
    key: "age_unit",
    label: "Unidade de Idade",
    type: "select",
    requiredWhen: "always",
    defaultValue: "years",
    options: [
      { value: "days", label: "Dias" },
      { value: "weeks", label: "Semanas" },
      { value: "months", label: "Meses" },
      { value: "years", label: "Anos" },
    ],
  },
];

// Section labels for MGF fields
export const MGF_SECTION_LABELS: Record<string, string> = {
  patient_info: "Caracterização do Utente",
  elderly: "Idosos ≥ 65",
  consultation_info: "Informação da Consulta",
  type_specific: "Exames e Avaliações Específicas",
  clinical_history: "História Clínica",
  diagnosis: "Diagnóstico e Problemas",
  referral: "Referenciação",
  family_planning: "Planeamento Familiar",
  maternal_health: "Saúde Materna",
  procedures: "Procedimentos e Notas",
};

// Shared referral options - used by both internship and referrence fields
export const MGF_INTERNSHIP_OPTIONS = [
  { value: "cardio", label: "Cardiologia" },
  { value: "endocrino", label: "Endocrinologia" },
  { value: "gastro", label: "Gastroenterologia" },
  { value: "geriatria", label: "Geriatria" },
  { value: "hemato", label: "Hematologia" },
  { value: "neuro", label: "Neurologia" },
  { value: "nefro", label: "Nefrologia" },
  { value: "onco", label: "Oncologia" },
  { value: "otorrino", label: "Otorrino" },
  { value: "pediatria", label: "Pediatria" },
  { value: "psiquiatria", label: "Psiquiatria" },
  { value: "reumato", label: "Reumatologia" },
  { value: "urologia", label: "Urologia" },
  { value: "gineco", label: "Ginecologia" },
  { value: "obstetricia", label: "Obstetricia" },
  { value: "orto", label: "Ortopedia" },
  { value: "neurocir", label: "Neurocirurgia" },
  { value: "pedopsiquiatria", label: "Pedopsiquiatria" },
  { value: "dermato", label: "Dermatologia" },
  { value: "paliativos", label: "Paliativos" },
  { value: "pneumo", label: "Pneumologia" },
  { value: "cir vascular", label: "Cirurgia Vascular" },
  { value: "cir toracica", label: "Cirurgia Toracica" },
  { value: "cir geral", label: "Cirurgia Geral" },
  { value: "cir plastica", label: "Cirurgia Plástica" },
  { value: "cir maxilo-facial", label: "Cirurgia Maxilo-Facial" },
  { value: "med interna", label: "Medicina Interna" },
  { value: "mfr", label: "Medicina Física e Reabilitação" },
  { value: "oftalmo", label: "Oftalmologia" },
  { value: "imunoalergo", label: "Imunoalergologia" },
];

// MGF (Medicina Geral e Familiar) specialty fields
export const MGF_FIELDS: SpecialtyField[] = [
  // Informação da Consulta
  {
    key: "location",
    label: "Local",
    type: "select",
    requiredWhen: "always",
    section: "consultation_info",
    mainLocation: "unidade",
    options: [
      { value: "unidade", label: "Unidade de Saúde" },
      { value: "urgência", label: "Serviço de Urgência" },
      { value: "complementar", label: "Formação Complementar" },
      { value: "form_curta", label: "Formação Curta" },
    ],
  },
  {
    key: "autonomy",
    label: "Autonomia",
    type: "select",
    requiredWhen: "always",
    section: "consultation_info",
    options: [
      { value: "observada", label: "Observada" },
      { value: "ombro-a-ombro", label: "Ombro-a-ombro" },
      { value: "parcial", label: "Parcial" },
      { value: "total", label: "Total" },
    ],
  },
  {
    key: "type",
    label: "Tipologia",
    type: "select",
    requiredWhen: (ctx) => ctx.location === "unidade",
    visibleWhen: (ctx) => ctx.location === "unidade",
    section: "consultation_info",
    options: [
      { value: "SA", label: "Saúde Adulto" },
      { value: "SIJ", label: "Saúde Infantil e Juvenil" },
      { value: "PF", label: "Planeamento Familiar" },
      { value: "SM", label: "Saúde Materna" },
      { value: "DM", label: "Diabetes" },
      { value: "HTA", label: "Hipertensão Arterial" },
      { value: "DA", label: "Doença Aguda" },
      { value: "AM", label: "Acto Médico" },
      { value: "Domicílio", label: "Domicílio" },
      { value: "IVG", label: "Interrupção Voluntária de Gravidez" },
    ],
  },
  {
    key: "presential",
    label: "Presencial",
    type: "boolean",
    requiredWhen: "always",
    section: "consultation_info",
  },
  {
    key: "own_list",
    label: "Lista Própria",
    type: "boolean",
    requiredWhen: (ctx) => !!ctx.location && ctx.location === "unidade",
    visibleWhen: (ctx) => ctx.location === "unidade",
    section: "consultation_info",
  },
  {
    key: "other_list",
    label: "Outra Lista",
    type: "text",
    visibleWhen: (ctx) =>
      !!ctx.location && ctx.location === "unidade" && ctx.own_list === false,
    section: "consultation_info",
  },
  {
    key: "internship",
    label: "Estágio",
    type: "combobox",
    requiredWhen: (ctx) =>
      !!ctx.location && ctx.location !== "unidade" && ctx.location !== "other",
    visibleWhen: (ctx) => ctx.location !== "unidade",
    section: "consultation_info",
    options: [
      ...MGF_INTERNSHIP_OPTIONS,
      { value: "form_curta", label: "Formação Curta" },
    ],
  },
  // Caracterização do Utente
  {
    key: "family_type",
    label: "Tipologia de Família",
    type: "combobox",
    visibleWhen: (ctx) => ctx.location === "unidade",
    section: "patient_info",
    options: [
      { value: "diade_nuclear", label: "Família Díade Nuclear" },
      { value: "gravida", label: "Família Grávida" },
      {
        value: "nuclear/simples",
        label: "Família Nuclear ou Simples",
      },
      {
        value: "alargada/extensa",
        label: "Família Alargada ou Extensa",
      },
      {
        value: "prole_extensa/numerosa",
        label: "Família com prole extensa ou numerosa",
      },
      {
        value: "reconstruida/combinada/recombinada",
        label: "Família Reconstruída, Combinada ou Recombinada",
      },
      { value: "homossexual", label: "Família Homossexual" },
      { value: "monoparental", label: "Família Monoparental" },
      { value: "danca_a_dois", label: "Família Dança a Dois" },
      { value: "unitaria", label: "Família Unitária" },
      { value: "co_habitacao", label: "Família de Co-habitação" },
      { value: "comunitaria", label: "Família Comunitária" },
      { value: "hospedeira", label: "Família Hospedeira" },
      { value: "adoptiva", label: "Família Adoptiva" },
      { value: "consanguinea", label: "Família Consanguínea" },
      { value: "com_dependente", label: "Família com Dependente" },
      { value: "com_fantasma", label: "Família com Fantasma" },
      { value: "acordeao", label: "Família Acordeão" },
      { value: "flutuante", label: "Família Flutuante" },
      { value: "descontrolada", label: "Família Descontrolada" },
      { value: "multipla", label: "Família Múltipla" },
    ],
  },
  {
    key: "school_level",
    label: "Escolaridade",
    type: "combobox",
    visibleWhen: (ctx) => ctx.location === "unidade",
    section: "patient_info",
    options: [
      { value: "< 4 anos", label: "< 4 Anos" },
      { value: "4 anos", label: "4 Anos" },
      { value: "6 anos", label: "6 Anos" },
      { value: "9 anos", label: "9 Anos" },
      { value: "11 anos", label: "11 Anos" },
      { value: "12 anos", label: "12 Anos" },
      { value: "mestrado", label: "Mestrado" },
      { value: "bacharelato", label: "Bacharelato" },
      { value: "licenciatura", label: "Licenciatura" },
      { value: "doutoramento", label: "Doutoramento" },
      {
        value: "curso_tecnologico",
        label: "Curso Tecnológico/Profissional Nível III",
      },
      { value: "pos_graduacao", label: "Pós-graduação" },
      {
        value: "curso_esp_tecnologica",
        label: "Curso de Especialização Tecnológica",
      },
    ],
  },
  {
    key: "profession",
    label: "Profissão",
    type: "code-search",
    visibleWhen: (ctx) => ctx.location === "unidade",
    section: "patient_info",
    placeholder: "Pesquisar profissão",
    options: PROFESSIONS,
    multiple: false, // Single selection only
  },
  {
    key: "professional_situation",
    label: "Situação Profissional",
    type: "select",
    visibleWhen: (ctx) => ctx.location === "unidade",
    section: "patient_info",
    options: [
      { value: "nao_activa", label: "Não Activa" },
      { value: "activa", label: "Activa" },
      { value: "reformado", label: "Reformado" },
      { value: "estudante", label: "Estudante" },
      { value: "N/A", label: "Não Aplicável" },
      { value: "desconhecida", label: "Desconhecida" },
    ],
  },
  // Idosos ≥ 65 (shown for patients aged 65+ years in a unidade)
  {
    key: "functional_dependency",
    label: "Grau Dependência Funcional",
    type: "select",
    section: "elderly",
    visibleWhen: (ctx) => ctx.location === "unidade" && isElderlyAge(ctx),
    options: [
      { value: "autonomo", label: "Autónomo" },
      { value: "dep_ligeira", label: "Dependência Ligeira" },
      { value: "dep_moderada", label: "Dependência Moderada" },
      { value: "dep_grave", label: "Dependência Grave" },
      { value: "desconhecido", label: "Desconhecido" },
    ],
  },
  {
    key: "housing_context",
    label: "Contexto Habitacional",
    type: "select",
    section: "elderly",
    visibleWhen: (ctx) => ctx.location === "unidade" && isElderlyAge(ctx),
    options: [
      { value: "sozinho", label: "Vive Sozinho" },
      { value: "conjuge", label: "Vive com Cônjuge" },
      { value: "familiares", label: "Vive com Familiares" },
      { value: "institucionalizado", label: "Institucionalizado" },
      { value: "outro", label: "Outro" },
      { value: "desconhecido", label: "Desconhecido" },
    ],
  },
  {
    key: "social_vulnerability",
    label: "Vulnerabilidade Social",
    type: "multi-select",
    section: "elderly",
    visibleWhen: (ctx) => ctx.location === "unidade" && isElderlyAge(ctx),
    options: [
      { value: "isolamento", label: "Isolamento" },
      { value: "insuf_economica", label: "Insuficiência Económica" },
      { value: "insuf_habitacional", label: "Insuficiência Habitacional" },
      { value: "insuf_apoio", label: "Insuficiência de Apoio" },
      { value: "outro", label: "Outro" },
    ],
  },
  {
    key: "caregiver",
    label: "Cuidador",
    type: "select",
    section: "elderly",
    visibleWhen: (ctx) => ctx.location === "unidade" && isElderlyAge(ctx),
    options: [
      { value: "informal", label: "Informal" },
      { value: "formal", label: "Formal" },
      { value: "nao_necessita", label: "Não Necessita" },
      { value: "necessita_sem", label: "Necessita, mas não tem" },
      { value: "desconhecido", label: "Desconhecido" },
    ],
  },
  {
    key: "polypharmacy",
    label: "Polimedicação",
    type: "select",
    section: "elderly",
    visibleWhen: (ctx) => ctx.location === "unidade" && isElderlyAge(ctx),
    options: [
      { value: "nao", label: "Não" },
      { value: "polimedicacao", label: "Polimedicação (≥ 5 fármacos)" },
      {
        value: "hiperpolimedicacao",
        label: "Hiperpolimedicação (≥ 10 fármacos)",
      },
    ],
  },
  // História Clínica
  {
    key: "smoker",
    label: "Fumador",
    type: "select",
    options: [
      { value: "sim", label: "Sim" },
      { value: "nao", label: "Não" },
      { value: "ex fumador", label: "Ex-fumador" },
    ],
    section: "clinical_history",
  },
  {
    key: "alcohol",
    label: "Álcool",
    type: "boolean",
    section: "clinical_history",
  },
  {
    key: "drugs",
    label: "Drogas",
    type: "boolean",
    section: "clinical_history",
  },
  {
    key: "vaccination_plan",
    label: "PNV Cumprido",
    type: "boolean",
    section: "clinical_history",
  },
  // Cancer screening status, shown for patients aged 40-76 years
  {
    key: "colorectal_screening",
    label: "Rastreio Cancro Cólon e Recto",
    type: "select",
    section: "clinical_history",
    visibleWhen: isScreeningAge,
    options: [
      { value: "sim", label: "Sim" },
      { value: "nao", label: "Não" },
      { value: "N/A", label: "Não Aplicável" },
    ],
  },
  {
    key: "breast_screening",
    label: "Rastreio Cancro da Mama",
    type: "select",
    section: "clinical_history",
    visibleWhen: isScreeningAge,
    options: [
      { value: "sim", label: "Sim" },
      { value: "nao", label: "Não" },
      { value: "N/A", label: "Não Aplicável" },
    ],
  },
  // Body mass index (kg/m², no unit shown)
  {
    key: "imc",
    label: "IMC",
    type: "number",
    min: 0,
    max: 50,
    decimals: 1,
    section: "clinical_history",
  },
  {
    key: "chronic_diseases",
    label: "Doenças Crónicas",
    type: "text-list",
    placeholder: "Digite uma doença crónica",
    section: "clinical_history",
  },
  // Diagnóstico e Problemas
  {
    key: "problems",
    label: "Problemas",
    type: "code-search",
    placeholder: "Pesquisar códigos ICPC-2",
    section: "diagnosis",
    options: MGF_ICPC2_CODES,
    multiple: true, // Multiple selection
  },
  {
    key: "diagnosis",
    label: "Diagnóstico",
    type: "code-search",
    placeholder: "Pesquisar códigos ICPC-2",
    section: "diagnosis",
    options: MGF_ICPC2_CODES,
    multiple: true, // Multiple selection
  },
  {
    key: "new_diagnosis",
    label: "Novo Diagnóstico",
    type: "code-search",
    placeholder: "Pesquisar códigos ICPC-2",
    section: "diagnosis",
    options: MGF_ICPC2_CODES,
    multiple: true, // Multiple selection
  },
  // Referenciação
  {
    key: "referrence",
    label: "Referenciação",
    type: "referrence-list",
    placeholder: "Referenciação",
    section: "referral",
    visibleWhen: (ctx) => ctx.location === "unidade",
    options: [
      ...MGF_INTERNSHIP_OPTIONS,
      { value: "urgencia", label: "Serviço de Urgência" },
      { value: "ivg", label: "Consulta de IVG" },
      { value: "cir pediatrica", label: "Cirurgia Pediátrica" },
      { value: "nutri", label: "Nutrição" },
      { value: "psico", label: "Psicologia" },
      { value: "med dentaria", label: "Medicina Dentária" },
      { value: "cess_tabagica", label: "Cessação Tabágica" },
    ],
    icpcOptions: MGF_ICPC2_CODES, // ICPC-2 codes for the optional motive search per entry
  },
  // Planeamento Familiar
  {
    key: "contraceptive",
    label: "Contraceptivo",
    type: "combobox",
    placeholder: "Tipo de contraceptivo",
    section: "family_planning",
    visibleWhen: (ctx) => ctx.location === "unidade" && ctx.sex !== "m",
    options: [
      { value: "coc", label: "COC" },
      { value: "cop", label: "COP" },
      { value: "diu", label: "DIU" },
      { value: "siu", label: "SIU" },
      { value: "preserv", label: "Preservativo" },
      { value: "implante", label: "Implante" },
      { value: "anel", label: "Anel Vaginal" },
      { value: "adesivo", label: "Adesivo" },
      { value: "laqueacao", label: "Laqueação" },
      { value: "natural", label: "Natural" },
      { value: "menopausa", label: "Menopausa" },
      { value: "nenhum", label: "Nenhum" },
    ],
  },
  {
    key: "new_contraceptive",
    label: "Novo Contraceptivo",
    type: "combobox",
    placeholder: "Tipo de contraceptivo",
    section: "family_planning",
    visibleWhen: (ctx) => ctx.location === "unidade" && ctx.sex !== "m",
    options: [
      { value: "coc", label: "COC" },
      { value: "cop", label: "COP" },
      { value: "diu", label: "DIU" },
      { value: "siu", label: "SIU" },
      { value: "preserv", label: "Preservativo" },
      { value: "implant", label: "Implante" },
      { value: "anel", label: "Anel Vaginal" },
      { value: "adesivo", label: "Adesivo" },
      { value: "laqueacao", label: "Laqueação" },
      { value: "natural", label: "Natural" },
      { value: "menopausa", label: "Menopausa" },
      { value: "nenhum", label: "Nenhum" },
    ],
  },
  {
    key: "cytology_done",
    label: "Realização Citologia",
    type: "boolean",
    section: "family_planning",
    visibleWhen: (ctx) => ctx.location === "unidade" && ctx.sex !== "m",
  },
  {
    key: "cytology_up_to_date",
    label: "Citologia Actualizada",
    type: "select",
    section: "family_planning",
    visibleWhen: (ctx) => ctx.location === "unidade" && ctx.sex !== "m",
    options: [
      { value: "sim", label: "Sim" },
      { value: "nao", label: "Não" },
      { value: "N/A", label: "Não Aplicável" },
    ],
  },
  // Procedimentos e Notas
  {
    key: "procedure",
    label: "Procedimento",
    type: "text-list",
    placeholder: "Procedimentos realizados",
    section: "procedures",
  },
  {
    key: "notes",
    label: "Notas",
    type: "text-list",
    placeholder: "Observações adicionais",
    section: "procedures",
  },
];

// Shared exams section - used by hta and sa
const EXAMS_SECTION: ConstultationTypeSection = {
  key: "exams",
  label: "Exames",
  section: "type_specific",
  fields: [
    {
      key: "creatinina",
      label: "Creatinina",
      type: "number",
      units: "mg/dL",
    },
    {
      key: "score2",
      label: "Score2",
      type: "text",
      units: "",
    },
    {
      key: "albuminuria",
      label: "Albuminuria",
      type: "number",
      units: "mg/g",
    },
    {
      key: "ldl",
      label: "LDL",
      type: "number",
      units: "mg/dL",
    },
    {
      key: "tfg",
      label: "TFG",
      type: "number",
      units: "mL/min",
    },
  ],
};

// Gestational age as "semanas+dias": 1-42 weeks, 0-6 days.
// Leading zeros are rejected so the stored value is unambiguous.
/**
 * Saúde Materna fields that can be filtered. They live in `details.sm.history`
 * (not in MGF_FIELDS) and are grouped in their own filter section.
 */
export const SM_FILTER_KEYS = [
  "trimestre",
  "gravidez_planeada",
  "consulta_pre_concepcional",
  "alto_risco",
] as const;

/**
 * ICPC-2 code fields that can be filtered. Each key maps to a normalized
 * `<key>_codes` text[] column on `consultations_mgf` (bare codes such as "K86",
 * whatever format the entry was stored in); a consultation must carry all the
 * selected codes.
 */
export const ICPC_FILTER_KEYS = [
  "diagnosis",
  "new_diagnosis",
  "problems",
] as const;

export const GESTATIONAL_AGE_PATTERN = /^(?:[1-9]|[1-3]\d|4[0-2])\+[0-6]$/;

const YES_NO_UNKNOWN_OPTIONS = [
  { value: "sim", label: "Sim" },
  { value: "nao", label: "Não" },
  { value: "desconhecido", label: "Desconhecido" },
];

const HTA_HISTORY_SECTION: ConstultationTypeSection = {
  key: "hta_history",
  label: "Hipertensão Arterial - Historial",
  section: "type_specific",
  fields: [
    {
      key: "medicamentos",
      label: "Medicamentos",
      type: "multi-select",
      options: [
        { value: "ieca", label: "IECA" },
        { value: "diur_tiazid", label: "Diuréticos Tiazídicos" },
        {
          value: "diur_tiazid_like",
          label: "Diuréticos Tiazídicos-Like",
        },
        {
          value: "diur_ansa",
          label: "Diuréticos de Ansa",
        },
        { value: "bloq_calc", label: "Bloqueador dos Canais de Cálcio" },
        { value: "beta_bloq", label: "Beta Bloqueantes" },
        { value: "ara", label: "ARA" },
        { value: "antag_aldo", label: "Antagonistas da Aldosterona" },
        { value: "outros", label: "Outros" },
      ],
    },
    {
      key: "complicacoes",
      label: "Complicações",
      type: "multi-select",
      options: [
        { value: "microvasculares", label: "Microvasculares" },
        { value: "macrovascular", label: "Macrovasculares" },
      ],
    },
    // Blood pressure in mmHg (no unit shown), whole numbers 0–230
    {
      key: "ultima_pas",
      label: "Última PAS",
      type: "number",
      min: 0,
      max: 230,
      integer: true,
    },
    {
      key: "ultima_pad",
      label: "Última PAD",
      type: "number",
      min: 0,
      max: 230,
      integer: true,
    },
  ],
};

export const MGF_CONSULTATION_TYPE_SECTIONS: Record<
  string,
  ConstultationTypeSection[]
> = {
  dm: [
    // Shared exams section (same fields as HTA/SA): db path dm.exams.*
    EXAMS_SECTION,
    // DM-specific exams: db path dm.dm_exams.*
    {
      key: "dm_exams",
      label: "Diabetes - Exames",
      section: "type_specific",
      fields: [
        {
          key: "hba1c",
          label: "HbA1c",
          type: "number",
          units: "%",
        },
      ],
    },
    // DM history: db path dm.history.*
    {
      key: "history",
      label: "Diabetes - Historial",
      section: "type_specific",
      fields: [
        {
          key: "medicamentos",
          label: "Medicamentos",
          type: "multi-select",
          options: [
            { value: "biaguan", label: "Biaguanidas" },
            { value: "sulfoni", label: "Sulfonilureias" },
            { value: "inib_dpp4", label: "Inibidores DPP-4" },
            { value: "antag_glp1", label: "Antagonistas GLP-1" },
            { value: "inib_sglt2", label: "Inibidores SGLT-2" },
            { value: "alfa_gluc", label: "Alfa-Glucosidase" },
            { value: "insulina", label: "Insulina" },
            { value: "outros", label: "Outros" },
          ],
        },
        {
          key: "complicacoes",
          label: "Complicações",
          type: "multi-select",
          options: [
            { value: "microvasculares", label: "Microvasculares" },
            { value: "macrovascular", label: "Macrovasculares" },
          ],
        },
      ],
    },
    // HTA history within DM context: db path dm.hta_history.*
    // Field keys are prefixed (hta_medicamentos, hta_complicacoes) to avoid
    // collision with dm_history fields in the flat formValues map.
    {
      ...HTA_HISTORY_SECTION,
      fields: HTA_HISTORY_SECTION.fields.map((f) => ({
        ...f,
        key: `hta_${f.key}`,
      })),
    },
  ],
  hta: [EXAMS_SECTION, { ...HTA_HISTORY_SECTION, key: "history" }],
  sa: [EXAMS_SECTION, HTA_HISTORY_SECTION],
  sm: [
    {
      key: "history",
      label: "Saúde Materna - Historial",
      section: "type_specific",
      visibleWhen: (ctx) => ctx.location === "unidade" && ctx.sex !== "m",
      fields: [
        {
          key: "trimestre",
          label: "Trimestre",
          type: "select",
          requiredWhen: "always",
          options: [
            { value: "1t", label: "1º Trimestre" },
            { value: "2t", label: "2º Trimestre" },
            { value: "3t", label: "3º Trimestre" },
            { value: "pos", label: "Pós-parto" },
          ],
        },
        {
          key: "semanas",
          label: "Semanas",
          type: "text",
          placeholder: "30+5",
          pattern: GESTATIONAL_AGE_PATTERN,
          patternMessage:
            "As semanas devem ter o formato semanas+dias, ex: 30+5 (1 a 42 semanas, 0 a 6 dias).",
        },
        {
          key: "ig_primeira_consulta",
          label: "IG na 1ª Consulta",
          type: "text",
          placeholder: "8+3",
          pattern: GESTATIONAL_AGE_PATTERN,
          patternMessage:
            "A IG na 1ª consulta deve ter o formato semanas+dias, ex: 8+3 (1 a 42 semanas, 0 a 6 dias).",
        },
        // Number of surveillance visits so far, whole number 0–50 (no unit)
        {
          key: "n_consultas_vigilancia",
          label: "Nº Consultas Vigilância",
          type: "number",
          min: 0,
          max: 50,
          integer: true,
        },
        {
          key: "gravidez_planeada",
          label: "Gravidez Planeada",
          type: "select",
          options: YES_NO_UNKNOWN_OPTIONS,
        },
        {
          key: "consulta_pre_concepcional",
          label: "Consulta Pré-Concepcional",
          type: "select",
          options: YES_NO_UNKNOWN_OPTIONS,
        },
        {
          key: "alto_risco",
          label: "Gravidez de Alto Risco",
          type: "select",
          options: [
            { value: "sim", label: "Sim" },
            { value: "nao", label: "Não" },
          ],
        },
        {
          key: "plano-vigilancia",
          label: "Plano de Vigilância",
          type: "multi-select",
          options: [
            { value: "analises", label: "Análises" },
            { value: "eco1", label: "Ecografia 1º Trim." },
            { value: "eco2", label: "Ecografia 2º Trim." },
            { value: "eco3", label: "Ecografia 3º Trim." },
          ],
        },
        {
          key: "complicacoes",
          label: "Complicações",
          type: "text-list",
          placeholder: "Digite uma complicação",
        },
      ],
    },
  ],
};

// Type for specialty details JSONB
export type SpecialtyDetails = Record<
  string,
  string | number | boolean | null | string[] | ReferrenceEntry[]
>;

const resolveFieldDefault = (
  field: SpecialtyField,
): SpecialtyDetails[string] => {
  if (field.defaultValue !== undefined) {
    return field.defaultValue as SpecialtyDetails[string];
  }

  if (
    field.type === "text-list" ||
    field.type === "multi-select" ||
    field.type === "code-search"
  ) {
    return [] as string[];
  }

  if (field.type === "referrence-list") {
    return [] as ReferrenceEntry[];
  }

  return null;
};

// Get default details object for a specialty (with all fields initialized)
export function getDefaultSpecialtyDetails(
  specialtyCode: string,
): SpecialtyDetails {
  switch (specialtyCode) {
    case SPECIALTY_CODES.MGF: {
      const details = MGF_FIELDS.reduce((acc, field) => {
        acc[field.key] = resolveFieldDefault(field);
        return acc;
      }, {} as SpecialtyDetails);

      return details;
    }
    default:
      return {};
  }
}

// Get specialty fields definition
export function getSpecialtyFields(specialtyCode: string): SpecialtyField[] {
  switch (specialtyCode) {
    case SPECIALTY_CODES.MGF:
      return MGF_FIELDS;
    default:
      return [];
  }
}

// Get main location for specialty (returns both value and label)
export function getSpecialtyMainLocation(specialtyCode: string): {
  value: string | undefined;
  label: string | undefined;
} {
  const fields = getSpecialtyFields(specialtyCode);
  const locationField = fields.find((field) => field.key === "location");
  const value = locationField?.mainLocation;
  const label = locationField?.options?.find(
    (option) => option.value === value,
  )?.label;
  return { value, label };
}

// Get display name for Consultations metrics tab (returns main location or default)
export function getConsultationsTabDisplayName(
  specialtyCode?: string | null,
): string {
  if (!specialtyCode) {
    return TAB_CONSTANTS.METRICS_SUB_TABS.CONSULTATIONS;
  }
  const { label } = getSpecialtyMainLocation(specialtyCode);
  return label || TAB_CONSTANTS.METRICS_SUB_TABS.CONSULTATIONS;
}

// Convert age to years based on unit
export function ageToYears(age: number, unit: string): number {
  switch (unit) {
    case "days":
      return age / 365.25;
    case "weeks":
      return age / 52.1429;
    case "months":
      return age / 12;
    case "years":
      return age;
    default:
      return age;
  }
}

// Filter field configurations for each component.
// Each component specifies which filters from ConsultationsFilters are enabled in the UI.

/**
 * Enabled filter fields for ConsultationsDashboard/ConsultationsTable
 */
export const CONSULTATIONS_ENABLED_FIELDS: FilterFieldType[] = [
  "processNumber",
  "location",
  "internship",
  "sex",
  "autonomy",
  "ageRange",
  "dateRange",
  "type",
  "presential",
  "smoker",
  "contraceptive",
  "new_contraceptive",
  "cytology_done",
  "cytology_up_to_date",
  "functional_dependency",
  "housing_context",
  "social_vulnerability",
  "caregiver",
  "polypharmacy",
  "colorectal_screening",
  "breast_screening",
  "family_type",
  "school_level",
  "profession",
  "professional_situation",
  "vaccination_plan",
  "alcohol",
  "drugs",
  ...ICPC_FILTER_KEYS,
];

/**
 * Enabled filter fields for MetricsDashboard - GeneralTab
 */
export const METRICS_GENERAL_ENABLED_FIELDS: FilterFieldType[] = [
  "year",
  "sex",
  "ageRange",
  "dateRange",
];

/**
 * Enabled filter fields for MetricsDashboard - ConsultationsTab
 */
export const METRICS_CONSULTATIONS_ENABLED_FIELDS: FilterFieldType[] = [
  "year",
  "sex",
  "autonomy",
  "ageRange",
  "dateRange",
  "type",
  "presential",
  "family_type",
  "school_level",
  "profession",
  "professional_situation",
  "vaccination_plan",
  "smoker",
  "contraceptive",
  "new_contraceptive",
  "cytology_done",
  "cytology_up_to_date",
  "functional_dependency",
  "housing_context",
  "social_vulnerability",
  "caregiver",
  "polypharmacy",
  "alcohol",
  "drugs",
  ...ICPC_FILTER_KEYS,
  ...SM_FILTER_KEYS,
];

/**
 * SORTING CONFIGURATION
 * =====================
 */

// Shared sorting field type for consultations (used in API, UI, and utilities).
export type ConsultationsSortingField = "date" | "age" | "process_number";

/**
 * Enabled sorting fields for consultations (table, API, etc.).
 * Central place to add/remove supported sorting fields.
 */
export const CONSULTATIONS_ENABLED_SORTING_FIELDS: ConsultationsSortingField[] =
  ["date", "age", "process_number"];

/**
 * Human-readable labels for each consultations sorting field.
 * Used by sorting UI components.
 */
export const CONSULTATIONS_SORTING_FIELD_LABELS: Record<
  ConsultationsSortingField,
  string
> = {
  date: "Data",
  age: "Idade",
  process_number: "N° Processo",
};
