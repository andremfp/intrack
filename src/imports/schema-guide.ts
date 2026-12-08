import type { SpecialtyField } from "@/constants";
import {
  COMMON_CONSULTATION_FIELDS,
  MGF_FIELDS,
  MGF_CONSULTATION_TYPE_SECTIONS,
} from "@/constants";

export interface SchemaFieldGuide extends SpecialtyField {
  description: string;
  acceptedFormats?: string[];
  examples?: string[];
  validationRules?: string[];
  notes?: string;
}

export interface SchemaSection {
  title: string;
  description: string;
  fields: SchemaFieldGuide[];
}

// Extended field definitions with documentation
const FIELD_DOCUMENTATION: Record<
  string,
  Omit<SchemaFieldGuide, keyof SpecialtyField>
> = {
  // Common fields documentation
  date: {
    description: "Data da consulta realizada",
    acceptedFormats: [
      "YYYY-MM-DD (formato ISO)",
      "DD/MM/YYYY",
      "DD-MM-YYYY",
      "DD.MM.YYYY",
      "Números seriais do Excel (1-1000000)",
    ],
    validationRules: ["Data deve ser válida"],
    notes: "Suporta múltiplos formatos de data automaticamente",
  },
  process_number: {
    description: "Número de processo único do paciente",
    acceptedFormats: ["Número até 9 dígitos"],
    validationRules: ["Máximo 9 dígitos", "Deve ser único por data"],
    notes: "Identificador único usado para detectar duplicados",
  },
  location: {
    description: "Local onde a consulta foi realizada",
    validationRules: ["Deve corresponder a uma opção válida"],
    notes: "Determina se outros campos são obrigatórios (tipo vs estágio)",
  },
  autonomy: {
    description: "Nível de autonomia do estudante",
    validationRules: ["Deve corresponder a uma opção válida"],
    notes: "Indica o nível de supervisão na consulta",
  },
  sex: {
    description: "Sexo do paciente",
    validationRules: ["Deve corresponder a uma opção válida"],
    notes: "Também aceita abreviações: M/F",
  },
  age: {
    description: "Idade do paciente",
    acceptedFormats: ["Número"],
    validationRules: ["Entre 0 e 150 anos"],
    notes: "Pode ser decimal para idades em meses/anos",
  },
  age_unit: {
    description: "Unidade da idade (dias, semanas, meses, anos)",
    validationRules: ["Deve corresponder a uma opção válida"],
    notes: "Também aceita: A/M/S/D",
  },

  // MGF specialty fields documentation
  type: {
    description: "Tipo de consulta realizada",
    validationRules: [
      "Obrigatório quando Local = 'Unidade de Saúde'",
      "Não pode ser preenchido para outros locais",
    ],
    notes: "Campo condicional baseado no local da consulta",
  },
  presential: {
    description: "Se a consulta foi presencial ou não",
    acceptedFormats: ["Sim/Não", "S/N", "Yes/No", "Y/N", "true/false", "1/0"],
    validationRules: ["Valor padrão: verdadeiro"],
    notes: "Aceita múltiplas variações de verdadeiro/falso",
  },
  internship: {
    description: "Especialidade onde está a estagiar",
    validationRules: [
      "Obrigatório para Local ≠ 'Unidade de Saúde'",
      "Não pode ser preenchido quando Local = 'Unidade de Saúde'",
    ],
    notes: "Campo condicional - obrigatório baseado no local",
  },
  family_type: {
    description: "Tipologia de família do utente",
    validationRules: [
      "Deve corresponder a uma opção válida",
      "Apenas aplicável quando Local = 'Unidade de Saúde'",
    ],
    notes:
      "Campo condicional (visível apenas para consultas na Unidade de Saúde)",
  },
  school_level: {
    description: "Escolaridade do utente",
    validationRules: [
      "Deve corresponder a uma opção válida",
      "Apenas aplicável quando Local = 'Unidade de Saúde'",
    ],
    notes:
      "Campo condicional (visível apenas para consultas na Unidade de Saúde)",
  },
  profession: {
    description: "Profissão do utente",
    validationRules: [
      "Deve corresponder a uma opção válida",
      "Apenas aplicável quando Local = 'Unidade de Saúde'",
    ],
    notes:
      "Campo condicional (visível apenas para consultas na Unidade de Saúde)",
  },
  professional_situation: {
    description: "Situação profissional do utente",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional para histórico clínico",
  },
  smoker: {
    description: "Estado tabágico do paciente",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional para histórico clínico",
  },
  alcohol: {
    description: "Estado alcoólico do utente",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional para histórico clínico",
  },
  drugs: {
    description: "Estado de drogas do utente",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional para histórico clínico",
  },
  vaccination_plan: {
    description: "PNV Cumprido",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional para histórico clínico",
  },
  colorectal_screening: {
    description: "Rastreio do cancro do cólon e recto",
    acceptedFormats: ["Sim", "Não", "N/A"],
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional, só para utentes com idade entre 40 e 76 anos",
  },
  breast_screening: {
    description: "Rastreio do cancro da mama",
    acceptedFormats: ["Sim", "Não", "N/A"],
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional, só para utentes com idade entre 40 e 76 anos",
  },
  imc: {
    description: "Índice de massa corporal (IMC), sem unidade",
    acceptedFormats: ["Número"],
    examples: ["24.5", "30"],
    validationRules: [
      "Deve ser um número válido",
      "Entre 0 e 50 (inclusive)",
      "No máximo 1 casa decimal",
    ],
    notes: "Campo opcional para histórico clínico",
  },
  chronic_diseases: {
    description: "Lista de doenças crónicas do paciente",
    acceptedFormats: ["Texto separado por ponto e vírgula"],
    validationRules: ["Cada doença separada por ';'"],
    notes: "Múltiplas doenças separadas por ponto e vírgula",
  },
  diagnosis: {
    description: "Códigos ICPC-2 do diagnóstico principal",
    acceptedFormats: ["Código ICPC-2 com ou sem descrição"],
    examples: ["A01", "A01 - Dor de garganta"],
    validationRules: [
      "Códigos devem existir na lista ICPC-2",
      "Formato: letra + 2 dígitos",
    ],
    notes: "Códigos separados por ponto e vírgula",
  },
  problems: {
    description: "Códigos ICPC-2 dos problemas identificados",
    acceptedFormats: ["Código ICPC-2 com ou sem descrição"],
    examples: ["A01", "A01 - Dor de garganta"],
    validationRules: ["Códigos devem existir na lista ICPC-2"],
    notes: "Mesmo formato que diagnóstico",
  },
  new_diagnosis: {
    description: "Códigos ICPC-2 de novos diagnósticos",
    acceptedFormats: ["Código ICPC-2 com ou sem descrição"],
    examples: ["A01", "A01 - Dor de garganta"],
    validationRules: ["Códigos devem existir na lista ICPC-2"],
    notes: "Para diagnósticos identificados nesta consulta",
  },
  referrence: {
    description:
      "Lista de referenciações, cada uma associada à sua especialidade e motivos ICPC-2",
    acceptedFormats: [
      "Especialidade: CODE - Descrição, CODE; Especialidade2",
      "Especialidade (sem motivos)",
    ],
    examples: [
      "Cardiologia: D11 - Diarreia; Endocrinologia",
      "Urgência: A01 - Cefaleia, B02",
    ],
    validationRules: [
      "Cada especialidade deve corresponder a uma opção válida",
      "Especialidades desconhecidas são ignoradas",
      "Códigos ICPC-2 inválidos são ignorados",
    ],
    notes:
      "Entradas separadas por ';'; códigos de motivo separados por ','. Os motivos fazem parte de cada referenciação — não usar a coluna 'Motivo da Referenciação' (obsoleta).",
  },
  contraceptive: {
    description: "Método contraceptivo atual do paciente",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Para consultas de planeamento familiar",
  },
  new_contraceptive: {
    description: "Novo método contraceptivo prescrito",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Para mudanças de método contraceptivo",
  },
  cytology_done: {
    description: "Realização de citologia cervico-vaginal",
    acceptedFormats: ["Sim", "Não"],
    validationRules: ["Deve ser Sim ou Não se preenchido"],
    notes: "Campo opcional para planeamento familiar",
  },
  cytology_up_to_date: {
    description: "Rastreio citológico actualizado",
    acceptedFormats: ["Sim", "Não", "N/A"],
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional para planeamento familiar",
  },
  functional_dependency: {
    description: "Grau de dependência funcional do utente idoso",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional, só para consultas na Unidade de Saúde com idade ≥ 65 anos",
  },
  housing_context: {
    description: "Contexto habitacional do utente idoso",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional, só para consultas na Unidade de Saúde com idade ≥ 65 anos",
  },
  social_vulnerability: {
    description: "Vulnerabilidades sociais do utente idoso",
    validationRules: ["Cada opção separada por ';' e deve ser válida"],
    notes: "Campo opcional, só para consultas na Unidade de Saúde com idade ≥ 65 anos",
  },
  caregiver: {
    description: "Situação de cuidador do utente idoso",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional, só para consultas na Unidade de Saúde com idade ≥ 65 anos",
  },
  polypharmacy: {
    description: "Nível de polimedicação do utente idoso",
    validationRules: ["Deve corresponder a uma opção válida se preenchido"],
    notes: "Campo opcional, só para consultas na Unidade de Saúde com idade ≥ 65 anos",
  },
  procedure: {
    description: "Procedimentos realizados na consulta",
    acceptedFormats: ["Texto separado por ponto e vírgula"],
    validationRules: ["Cada procedimento separado por ';'"],
    notes: "Múltiplos procedimentos separados por ponto e vírgula",
  },
  notes: {
    description: "Observações adicionais sobre a consulta",
    acceptedFormats: ["Texto separado por ponto e vírgula"],
    validationRules: ["Cada nota separada por ';'"],
    notes: "Observações clínicas ou administrativas",
  },
  own_list: {
    description: "Se o paciente pertence à lista própria do médico",
    acceptedFormats: ["Sim/Não", "S/N", "Yes/No", "Y/N", "true/false", "1/0"],
    validationRules: [
      "Obrigatório quando Local = 'Unidade de Saúde'",
      "Apenas aplicável quando Local = 'Unidade de Saúde'",
    ],
    notes: "Determina se o campo 'Outra Lista' deve ser preenchido",
  },
  other_list: {
    description: "Nome da lista quando o paciente não pertence à lista própria",
    acceptedFormats: ["Texto livre"],
    validationRules: [
      "Apenas aplicável quando Local = 'Unidade de Saúde' e Lista Própria = 'Não'",
    ],
    notes: "Campo condicional - visível apenas quando Lista Própria é 'Não'",
  },
};

// Helper function to merge field definition with documentation
function createSchemaFieldGuide(field: SpecialtyField): SchemaFieldGuide {
  const docs = FIELD_DOCUMENTATION[field.key];
  if (!docs) {
    // Provide default documentation for fields without explicit docs
    console.warn(
      `Missing documentation for field: ${field.key}, using defaults`
    );
    return {
      ...field,
      description: field.label || field.key,
    };
  }
  return { ...field, ...docs };
}

// Common consultation fields (present in all specialties)
export const COMMON_FIELDS_GUIDE: SchemaSection = {
  title: "Campos Comuns",
  description:
    "Estes campos são obrigatórios para todas as consultas e especialidades.",
  fields: COMMON_CONSULTATION_FIELDS.map(createSchemaFieldGuide),
};

// MGF (Medicina Geral e Familiar) specialty fields
export const MGF_FIELDS_GUIDE: SchemaSection = {
  title: "Campos Específicos - MGF",
  description:
    "Campos específicos da especialidade de Medicina Geral e Familiar.",
  fields: MGF_FIELDS.map(createSchemaFieldGuide),
};

// Type-specific fields documentation
function createTypeSpecificFieldGuide(
  typeKey: string,
  _sectionKey: string,
  field: SpecialtyField
): SchemaFieldGuide {
  const typeLabels: Record<string, string> = {
    dm: "Diabetes",
    hta: "Hipertensão Arterial",
    sa: "Saúde Adulto",
    sm: "Saúde Materna",
  };

  const typeLabel = typeLabels[typeKey] || typeKey.toUpperCase();

  // Create documentation based on field type
  const baseDocs: Omit<SchemaFieldGuide, keyof SpecialtyField> = {
    description: `${field.label} (${typeLabel})`,
    notes: `Campo específico para consultas do tipo '${typeLabel}'. Apenas visível quando Tipologia = '${typeLabel}'.`,
  };

  if (field.type === "number") {
    baseDocs.acceptedFormats = ["Número"];
    baseDocs.examples = ["1.2", "150", "45.5"];
    baseDocs.validationRules = [
      field.integer ? "Deve ser um número inteiro" : "Deve ser um número válido",
    ];
    if (field.min !== undefined && field.max !== undefined) {
      baseDocs.examples = [String(field.min), String(field.max)];
      baseDocs.validationRules.push(
        `Entre ${field.min} e ${field.max} (inclusive)`,
      );
    } else if (field.integer) {
      baseDocs.examples = ["1", "150"];
    }
  } else if (field.type === "text") {
    if (field.pattern) {
      // Fixed-format text (e.g. Semanas): document the real rule and example
      baseDocs.acceptedFormats = ["Texto com formato fixo"];
      baseDocs.validationRules = [
        field.patternMessage ?? "Deve respeitar o formato do campo",
      ];
      if (field.placeholder) {
        baseDocs.examples = [field.placeholder];
      }
    } else {
      baseDocs.acceptedFormats = ["Texto livre"];
      baseDocs.examples = ["Exemplo de texto"];
      baseDocs.validationRules = ["Texto opcional"];
    }
  } else if (field.type === "multi-select") {
    baseDocs.acceptedFormats = ["Texto separado por ponto e vírgula"];
    baseDocs.examples = field.options
      ? [`${field.options[0]?.label}; ${field.options[1]?.label || ""}`]
      : ["Opção 1; Opção 2"];
    baseDocs.validationRules = [
      "Cada opção separada por ';'",
      "Deve corresponder a uma opção válida",
    ];
  } else if (field.type === "text-list") {
    baseDocs.acceptedFormats = ["Texto separado por ponto e vírgula"];
    baseDocs.examples = ["Item 1; Item 2; Item 3"];
    baseDocs.validationRules = ["Cada item separado por ';'"];
  } else if (field.type === "select") {
    baseDocs.validationRules = ["Deve corresponder a uma opção válida"];
    if (field.requiredWhen === "always") {
      baseDocs.validationRules.push("Campo obrigatório");
    }
  }

  return { ...field, ...baseDocs };
}

// Type-specific fields sections
export function getTypeSpecificFieldsGuide(): SchemaSection[] {
  const sections: SchemaSection[] = [];

  Object.entries(MGF_CONSULTATION_TYPE_SECTIONS).forEach(
    ([typeKey, typeSections]) => {
      const typeLabels: Record<string, string> = {
        dm: "Diabetes",
        hta: "Hipertensão Arterial",
        sa: "Saúde Adulto",
        sm: "Saúde Materna",
      };
      const typeLabel = typeLabels[typeKey] || typeKey.toUpperCase();

      typeSections.forEach((section) => {
        const sectionLabels: Record<string, string> = {
          exams: "Exames",
          history: "Historial",
          hta_history: "Historial HTA",
        };
        const sectionLabel = sectionLabels[section.key] || section.key;

        sections.push({
          title: `${typeLabel} - ${section.label}`,
          description: `Campos específicos para consultas do tipo '${typeLabel}' na secção '${sectionLabel}'. Estes campos só são visíveis quando a Tipologia da consulta corresponde a '${typeLabel}'.`,
          fields: section.fields.map((field) =>
            createTypeSpecificFieldGuide(typeKey, section.key, field)
          ),
        });
      });
    }
  );

  return sections;
}

// Special validation rules
export const VALIDATION_RULES_GUIDE = {
  locationLogic: {
    title: "Lógica de Localização",
    rules: [
      {
        condition: "Local = 'Unidade de Saúde'",
        requirements: [
          "✓ Campo 'Tipologia' é obrigatório",
          "✓ Campo 'Lista Própria' é obrigatório",
          "✓ Campo 'Outra Lista' é visível quando Lista Própria = 'Não'",
          "✗ Campo 'Estágio' deve estar vazio",
        ],
      },
      {
        condition:
          "Local = 'Serviço de Urgência', 'Formação Complementar', etc.",
        requirements: [
          "✗ Campo 'Tipologia' deve estar vazio",
          "✗ Campo 'Lista Própria' não é aplicável",
          "✓ Campo 'Estágio' é obrigatório",
        ],
      },
    ],
  },
  dataIntegrity: {
    title: "Integridade de Dados",
    rules: [
      "Números de processo devem ser únicos por data",
      "Códigos ICPC-2 devem existir na lista oficial",
      "Idades devem estar entre 0 e 150 anos",
      "Campos obrigatórios não podem estar vazios",
    ],
  },
};

// File format specifications
export const FILE_FORMAT_GUIDE = {
  supportedFormats: ["CSV (.csv)", "Excel (.xlsx)"],
  encoding: "UTF-8 recomendado",
  delimiters: {
    csv: "Vírgula ou ponto e vírgula",
    lists: "Ponto e vírgula (;) para campos de lista",
  },
  headers: {
    flexible: "Headers são mapeados automaticamente (case-insensitive)",
    variations: "Suporta variações como 'Data', 'NOC', 'Número de Processo'",
  },
};

// Helper function to get all fields for a specialty
export function getSchemaGuideForSpecialty(
  specialtyCode: string
): SchemaSection[] {
  const sections = [COMMON_FIELDS_GUIDE];

  switch (specialtyCode) {
    case "mgf":
      sections.push(MGF_FIELDS_GUIDE);
      sections.push(...getTypeSpecificFieldsGuide());
      break;
    default:
      // Add other specialty guides here as they are implemented
      break;
  }

  return sections;
}

// Helper to get field guide by key
export function getFieldGuide(
  key: string,
  specialtyCode: string
): SchemaFieldGuide | undefined {
  const sections = getSchemaGuideForSpecialty(specialtyCode);
  for (const section of sections) {
    const field = section.fields.find((f) => f.key === key);
    if (field) return field;
  }
  return undefined;
}
