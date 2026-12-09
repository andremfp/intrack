import type { Tables } from "@/schema";
import {
  GESTATIONAL_AGE_PATTERN,
  MGF_CONSULTATION_TYPE_SECTIONS,
} from "@/constants";
import { latestPerNoc } from "./consultation-metrics-latest";

type ConsultationMGFRow = Tables<"consultations_mgf">;

/** IG at the first consultation: up to 12+6 weeks, or from 13+0 weeks. */
export type GestationalAgeBucket = "le12" | "ge13";
/** Surveillance visits so far: 0, 1–3, 4–5, 6 or more. */
export type SurveillanceBucket = "0" | "1-3" | "4-5" | "6+";

export interface SmMetrics {
  /** Patients per IG class at the first consultation. */
  bySmGestationalAge: Array<{ bucket: GestationalAgeBucket; count: number }>;
  /** Patients per number of surveillance visits. */
  bySmSurveillance: Array<{ bucket: SurveillanceBucket; count: number }>;
  /** Consultations (not patients) per trimester. */
  bySmTrimester: Array<{ trimester: string; count: number }>;
  bySmPlannedPregnancy: Array<{ value: string; count: number }>;
  bySmPreconceptionConsult: Array<{ value: string; count: number }>;
  bySmHighRisk: Array<{ value: string; count: number }>;
}

export function getEmptySmMetrics(): SmMetrics {
  return {
    bySmGestationalAge: [],
    bySmSurveillance: [],
    bySmTrimester: [],
    bySmPlannedPregnancy: [],
    bySmPreconceptionConsult: [],
    bySmHighRisk: [],
  };
}

const IG_ORDER: readonly GestationalAgeBucket[] = ["le12", "ge13"];
const SURVEILLANCE_ORDER: readonly SurveillanceBucket[] = [
  "0",
  "1-3",
  "4-5",
  "6+",
];

/** Option values of an `sm.history` select, in form order. */
function optionValues(fieldKey: string): string[] {
  const section = MGF_CONSULTATION_TYPE_SECTIONS.sm?.find(
    (s) => s.key === "history"
  );
  const field = section?.fields.find((f) => f.key === fieldKey);
  return (field?.options ?? []).flatMap((o) =>
    o.value === undefined ? [] : [o.value]
  );
}

const TRIMESTER_VALUES = optionValues("trimestre");
const PLANNED_VALUES = optionValues("gravidez_planeada");
const PRECONCEPTION_VALUES = optionValues("consulta_pre_concepcional");
const HIGH_RISK_VALUES = optionValues("alto_risco");

type Block = Record<string, unknown>;

function asBlock(value: unknown): Block | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Block)
    : null;
}

/** The row's `sm.history` block; empty blocks carry no data. */
function getSmHistory(row: ConsultationMGFRow): Block | null {
  const history = asBlock(asBlock(asBlock(row.details)?.sm)?.history);
  return history && Object.keys(history).length > 0 ? history : null;
}

/**
 * IG class of a "weeks+days" string (e.g. "12+6"), or null when the value is
 * missing or does not match the form's pattern. Weeks ≤ 12 means ≤ 12+6.
 */
export function classifyGestationalAge(
  value: unknown
): GestationalAgeBucket | null {
  if (typeof value !== "string" || !GESTATIONAL_AGE_PATTERN.test(value)) {
    return null;
  }
  const weeks = Number(value.split("+")[0]);
  return weeks <= 12 ? "le12" : "ge13";
}

/** Surveillance-visit class, or null unless a non-negative whole number. */
export function classifySurveillance(
  value: unknown
): SurveillanceBucket | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    return null;
  }
  if (value === 0) return "0";
  if (value <= 3) return "1-3";
  if (value <= 5) return "4-5";
  return "6+";
}

/** Counts in `order`, skipping values nobody has. */
function ordered<K extends string>(
  order: readonly K[],
  counts: Map<K, number>
): Array<{ key: K; count: number }> {
  return order
    .filter((k) => counts.has(k))
    .map((key) => ({ key, count: counts.get(key)! }));
}

/**
 * Saúde Materna metrics: each NOC counts once, using its latest consultation
 * in the window that carries `sm.history`. If that consultation lacks a value
 * the NOC is left out of that metric. Unknown option values are ignored.
 * Exception: the trimester counts every consultation with `sm.history`, since
 * a pregnancy has a consultation in each trimester.
 */
export function calculateSmMetrics(
  consultations: readonly ConsultationMGFRow[]
): SmMetrics {
  const data = new Map<ConsultationMGFRow, Block>();
  const latest = latestPerNoc(consultations, (row) => {
    const history = getSmHistory(row);
    if (history) data.set(row, history);
    return history !== null;
  });

  const ig = new Map<GestationalAgeBucket, number>();
  const surveillance = new Map<SurveillanceBucket, number>();
  const trimester = new Map<string, number>();
  const planned = new Map<string, number>();
  const preconception = new Map<string, number>();
  const highRisk = new Map<string, number>();
  const increment = <K>(map: Map<K, number>, key: K) =>
    map.set(key, (map.get(key) ?? 0) + 1);
  const countOption = (
    map: Map<string, number>,
    value: unknown,
    allowed: readonly string[]
  ) => {
    if (typeof value === "string" && allowed.includes(value)) {
      increment(map, value);
    }
  };

  // Trimester is a consultation-level metric: no dedupe.
  for (const history of data.values()) {
    countOption(trimester, history.trimestre, TRIMESTER_VALUES);
  }

  for (const row of latest) {
    const history = data.get(row)!;

    const igBucket = classifyGestationalAge(history.ig_primeira_consulta);
    if (igBucket) increment(ig, igBucket);

    const visits = classifySurveillance(history.n_consultas_vigilancia);
    if (visits) increment(surveillance, visits);

    countOption(planned, history.gravidez_planeada, PLANNED_VALUES);
    countOption(
      preconception,
      history.consulta_pre_concepcional,
      PRECONCEPTION_VALUES
    );
    countOption(highRisk, history.alto_risco, HIGH_RISK_VALUES);
  }

  return {
    bySmGestationalAge: ordered(IG_ORDER, ig).map(({ key, count }) => ({
      bucket: key,
      count,
    })),
    bySmSurveillance: ordered(SURVEILLANCE_ORDER, surveillance).map(
      ({ key, count }) => ({ bucket: key, count })
    ),
    bySmTrimester: ordered(TRIMESTER_VALUES, trimester).map(
      ({ key, count }) => ({ trimester: key, count })
    ),
    bySmPlannedPregnancy: ordered(PLANNED_VALUES, planned).map(
      ({ key, count }) => ({ value: key, count })
    ),
    bySmPreconceptionConsult: ordered(PRECONCEPTION_VALUES, preconception).map(
      ({ key, count }) => ({ value: key, count })
    ),
    bySmHighRisk: ordered(HIGH_RISK_VALUES, highRisk).map(
      ({ key, count }) => ({ value: key, count })
    ),
  };
}
