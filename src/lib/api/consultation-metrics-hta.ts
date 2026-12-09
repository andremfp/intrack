import type { Tables } from "@/schema";
import { MGF_CONSULTATION_TYPE_SECTIONS } from "@/constants";
import { latestPerNoc } from "./consultation-metrics-latest";
import { byCountDesc } from "./consultation-metrics-order";

type ConsultationMGFRow = Tables<"consultations_mgf">;

export type BpControl = "controlled" | "elevated" | "uncontrolled";

export interface HtaMetrics {
  /** Patients per HTA medication (a patient can take several), highest first. */
  byHtaMedication: Array<{ medication: string; count: number }>;
  /** Patients per number of medications: 1, 2, 3, 4+ (none = not hypertensive). */
  byHtaMedicationCount: Array<{ bucket: string; count: number }>;
  /** Highest first. */
  byHtaComplication: Array<{ complication: string; count: number }>;
  /** Patients per blood pressure control class. */
  byHtaBpControl: Array<{ control: BpControl; count: number }>;
}

export function getEmptyHtaMetrics(): HtaMetrics {
  return {
    byHtaMedication: [],
    byHtaMedicationCount: [],
    byHtaComplication: [],
    byHtaBpControl: [],
  };
}

/**
 * Number-of-medications buckets, in display order. There is no "0": a patient
 * on no HTA medication is not treated for hypertension, so is not counted.
 */
const MED_COUNT_BUCKETS = ["1", "2", "3", "4+"] as const;
const BP_CONTROL_ORDER: readonly BpControl[] = [
  "controlled",
  "elevated",
  "uncontrolled",
];

/** Option values of an HTA history multi-select, in form order. */
function optionValues(fieldKey: string): string[] {
  const section = MGF_CONSULTATION_TYPE_SECTIONS.hta?.find(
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

interface HtaHistory {
  /** Field reader that hides the `hta_` prefix used inside the dm type. */
  get: (key: string) => unknown;
}

/**
 * The row's HTA history block, from type hta (`hta.history`), sa
 * (`sa.hta_history`) or dm (`dm.hta_history`, keys prefixed with `hta_`).
 * An empty block carries no HTA data, so it does not make the row eligible.
 */
function getHtaHistory(row: ConsultationMGFRow): HtaHistory | null {
  const details = asBlock(row.details);
  if (!details) return null;

  const sources: Array<{ block: Block | null; prefix: string }> = [
    { block: asBlock(asBlock(details.hta)?.history), prefix: "" },
    { block: asBlock(asBlock(details.sa)?.hta_history), prefix: "" },
    { block: asBlock(asBlock(details.dm)?.hta_history), prefix: "hta_" },
  ];
  for (const { block, prefix } of sources) {
    if (block && Object.keys(block).length > 0) {
      return { get: (key) => block[`${prefix}${key}`] };
    }
  }
  return null;
}

/** Selected values of a multi-select, limited to known options. */
function selected(value: unknown, allowed: readonly string[]): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (v): v is string => typeof v === "string" && allowed.includes(v)
  );
}

function usablePressure(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

/**
 * Controlled: PAS ≤ 120 and PAD ≤ 70. Uncontrolled: PAS ≥ 140 or PAD ≥ 90.
 * Elevated: everything in between. With one value only, that value decides.
 */
export function classifyBloodPressure(
  pas: number | undefined,
  pad: number | undefined
): BpControl | null {
  const sys = usablePressure(pas);
  const dia = usablePressure(pad);
  if (sys === undefined && dia === undefined) return null;
  if ((sys ?? 0) >= 140 || (dia ?? 0) >= 90) return "uncontrolled";
  if ((sys ?? 0) <= 120 && (dia ?? 0) <= 70) return "controlled";
  return "elevated";
}

/**
 * HTA metrics: each NOC counts once, using its latest consultation in the
 * window that carries an HTA history block. If that consultation lacks a value
 * (e.g. no blood pressure) the NOC is left out of that metric. A NOC on no
 * medication is left out of the medication count (it is not treated for HTA).
 */
export function calculateHtaMetrics(
  consultations: readonly ConsultationMGFRow[]
): HtaMetrics {
  const histories = new Map<ConsultationMGFRow, HtaHistory>();
  const latest = latestPerNoc(consultations, (row) => {
    const history = getHtaHistory(row);
    if (history) histories.set(row, history);
    return history !== null;
  });

  const medicationCounts = new Map<string, number>();
  const complicationCounts = new Map<string, number>();
  const medCountBuckets = new Map<string, number>();
  const bpCounts = new Map<BpControl, number>();
  const increment = <K>(map: Map<K, number>, key: K) =>
    map.set(key, (map.get(key) ?? 0) + 1);

  for (const row of latest) {
    const history = histories.get(row)!;

    const medications = selected(history.get("medicamentos"), MEDICATION_VALUES);
    medications.forEach((m) => increment(medicationCounts, m));
    if (medications.length > 0) {
      increment(
        medCountBuckets,
        medications.length >= 4 ? "4+" : String(medications.length)
      );
    }

    selected(history.get("complicacoes"), COMPLICATION_VALUES).forEach((c) =>
      increment(complicationCounts, c)
    );

    const control = classifyBloodPressure(
      usablePressure(history.get("ultima_pas")),
      usablePressure(history.get("ultima_pad"))
    );
    if (control) increment(bpCounts, control);
  }

  return {
    byHtaMedication: byCountDesc(MEDICATION_VALUES, medicationCounts).map(
      ({ key, count }) => ({ medication: key, count })
    ),
    byHtaMedicationCount: MED_COUNT_BUCKETS.filter((b) =>
      medCountBuckets.has(b)
    ).map((bucket) => ({ bucket, count: medCountBuckets.get(bucket)! })),
    byHtaComplication: byCountDesc(COMPLICATION_VALUES, complicationCounts).map(
      ({ key, count }) => ({ complication: key, count })
    ),
    byHtaBpControl: BP_CONTROL_ORDER.filter((c) => bpCounts.has(c)).map(
      (control) => ({ control, count: bpCounts.get(control)! })
    ),
  };
}
