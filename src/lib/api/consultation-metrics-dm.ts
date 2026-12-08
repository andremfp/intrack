import type { Tables } from "@/schema";
import { MGF_CONSULTATION_TYPE_SECTIONS } from "@/constants";
import { latestPerNoc } from "./consultation-metrics-latest";

type ConsultationMGFRow = Tables<"consultations_mgf">;

/** HbA1c classes: ≤ 6.5, > 6.5 to ≤ 8, > 8. */
export type HbA1cBucket = "le65" | "le8" | "gt8";

export interface DmMetrics {
  /** Patients per HbA1c class. */
  byDmHbA1c: Array<{ bucket: HbA1cBucket; count: number }>;
  /** Patients per diabetes medication (a patient can take several). */
  byDmMedication: Array<{ medication: string; count: number }>;
  /** Patients per number of medications: 0, 1, 2, 3, 4+. */
  byDmMedicationCount: Array<{ bucket: string; count: number }>;
  byDmComplication: Array<{ complication: string; count: number }>;
}

export function getEmptyDmMetrics(): DmMetrics {
  return {
    byDmHbA1c: [],
    byDmMedication: [],
    byDmMedicationCount: [],
    byDmComplication: [],
  };
}

const HBA1C_ORDER: readonly HbA1cBucket[] = ["le65", "le8", "gt8"];
/** Number-of-medications buckets, in display order. */
const MED_COUNT_BUCKETS = ["0", "1", "2", "3", "4+"] as const;

/** Option values of a `dm.history` multi-select, in form order. */
function optionValues(fieldKey: string): string[] {
  const section = MGF_CONSULTATION_TYPE_SECTIONS.dm?.find(
    (s) => s.key === "history"
  );
  const field = section?.fields.find((f) => f.key === fieldKey);
  return (field?.options ?? []).flatMap((o) =>
    o.value === undefined ? [] : [o.value]
  );
}

const MEDICATION_VALUES = optionValues("medicamentos");
const COMPLICATION_VALUES = optionValues("complicacoes");

type Block = Record<string, unknown>;

function asBlock(value: unknown): Block | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Block)
    : null;
}

function nonEmpty(block: Block | null): Block | null {
  return block && Object.keys(block).length > 0 ? block : null;
}

interface DmData {
  history: Block | null;
  exams: Block | null;
}

/**
 * The row's diabetes data: `dm.history` and `dm.dm_exams`. The HTA block of a
 * dm row (`dm.hta_history`) belongs to the HTA metrics and is ignored here.
 * Empty blocks carry no data, so a row with neither is not eligible.
 */
function getDmData(row: ConsultationMGFRow): DmData | null {
  const dm = asBlock(asBlock(row.details)?.dm);
  if (!dm) return null;
  const history = nonEmpty(asBlock(dm.history));
  const exams = nonEmpty(asBlock(dm.dm_exams));
  return history || exams ? { history, exams } : null;
}

/** Selected values of a multi-select, limited to known options. */
function selected(value: unknown, allowed: readonly string[]): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (v): v is string => typeof v === "string" && allowed.includes(v)
  );
}

/** HbA1c class, or null when the value is missing or not a positive number. */
export function classifyHbA1c(value: unknown): HbA1cBucket | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  if (value <= 6.5) return "le65";
  if (value <= 8) return "le8";
  return "gt8";
}

/**
 * Diabetes metrics: each NOC counts once, using its latest consultation in the
 * window that carries diabetes data. If that consultation lacks a value (e.g.
 * no HbA1c) the NOC is left out of that metric. A medication or complication
 * multi-select with no selection counts as zero selected.
 */
export function calculateDmMetrics(
  consultations: readonly ConsultationMGFRow[]
): DmMetrics {
  const data = new Map<ConsultationMGFRow, DmData>();
  const latest = latestPerNoc(consultations, (row) => {
    const dm = getDmData(row);
    if (dm) data.set(row, dm);
    return dm !== null;
  });

  const hba1cCounts = new Map<HbA1cBucket, number>();
  const medicationCounts = new Map<string, number>();
  const complicationCounts = new Map<string, number>();
  const medCountBuckets = new Map<string, number>();
  const increment = <K>(map: Map<K, number>, key: K) =>
    map.set(key, (map.get(key) ?? 0) + 1);

  for (const row of latest) {
    const { history, exams } = data.get(row)!;

    const hba1c = classifyHbA1c(exams?.hba1c);
    if (hba1c) increment(hba1cCounts, hba1c);

    const medications = selected(history?.medicamentos, MEDICATION_VALUES);
    medications.forEach((m) => increment(medicationCounts, m));
    increment(
      medCountBuckets,
      medications.length >= 4 ? "4+" : String(medications.length)
    );

    selected(history?.complicacoes, COMPLICATION_VALUES).forEach((c) =>
      increment(complicationCounts, c)
    );
  }

  return {
    byDmHbA1c: HBA1C_ORDER.filter((b) => hba1cCounts.has(b)).map((bucket) => ({
      bucket,
      count: hba1cCounts.get(bucket)!,
    })),
    byDmMedication: MEDICATION_VALUES.filter((v) =>
      medicationCounts.has(v)
    ).map((medication) => ({
      medication,
      count: medicationCounts.get(medication)!,
    })),
    byDmMedicationCount: MED_COUNT_BUCKETS.filter((b) =>
      medCountBuckets.has(b)
    ).map((bucket) => ({ bucket, count: medCountBuckets.get(bucket)! })),
    byDmComplication: COMPLICATION_VALUES.filter((v) =>
      complicationCounts.has(v)
    ).map((complication) => ({
      complication,
      count: complicationCounts.get(complication)!,
    })),
  };
}
