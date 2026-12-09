/**
 * Sample consultations for the local MGF test user, covering specialty years
 * 1–4 so every metrics tab and report has something to show.
 *
 * Plain, erasable TypeScript with no imports: `seed-users.js` loads it with
 * Node's native type stripping (it cannot resolve the app's `@/` alias).
 * Allowed option values are duplicated from `src/constants.ts`;
 * `tests/supabase/seed-consultations.test.ts` checks them against it.
 *
 * Patients return: chronic types (HTA, DM, SM) often revisit, so one NOC has
 * several consultations, as in real use. Unit rows of type HTA, DM, SM (and
 * some SA) carry the type-specific blocks the HTA, diabetes and maternal
 * health metrics read.
 *
 * Output is deterministic for a given `seed` and `today`.
 */

export interface SeedConsultation {
  age: number;
  age_unit: string;
  autonomy: string;
  date: string; // YYYY-MM-DD
  details: Record<string, unknown>;
  location: string;
  process_number: number;
  sex: string;
  specialty_id: string;
  specialty_year: number;
  user_id: string;
}

export interface SeedParams {
  userId: string;
  specialtyId: string;
  /** YYYY-MM-DD; no consultation is created after it. Defaults to today. */
  today?: string;
  seed?: number;
}

type Rng = () => number;
type Weighted<T> = ReadonlyArray<readonly [T, number]>;

const YEARS = [1, 2, 3, 4] as const;
// e2e specs create consultations with "1xxxxx"/"2xxxxx" process numbers on
// fixed dates; starting at 3xxxxx keeps seeded rows from ever colliding.
const FIRST_PROCESS_NUMBER = 300001;

// Autonomy grows with the residency year; year 4 reports only count "total".
const AUTONOMY_BY_YEAR: Record<number, Weighted<string>> = {
  1: [["observada", 25], ["ombro-a-ombro", 45], ["parcial", 25], ["total", 5]],
  2: [["ombro-a-ombro", 20], ["parcial", 50], ["total", 30]],
  3: [["parcial", 35], ["total", 65]],
  4: [["parcial", 10], ["total", 90]],
};

// Includes types the reports ignore (DM, HTA, AM) so the exclusion is visible.
const UNIT_TYPES: Weighted<string> = [
  ["SA", 30], ["SIJ", 12], ["PF", 8], ["SM", 6], ["DM", 8],
  ["HTA", 8], ["DA", 14], ["AM", 6], ["Domicílio", 4], ["IVG", 4],
];

const FAMILY_TYPES = ["nuclear/simples", "alargada/extensa", "monoparental", "unitaria", "diade_nuclear"];
const SCHOOL_LEVELS = ["4 anos", "6 anos", "9 anos", "12 anos", "licenciatura"];
const PROFESSIONAL_SITUATIONS = ["activa", "nao_activa", "reformado", "estudante"];
const CONTRACEPTIVES = ["coc", "diu", "implante", "preserv", "nenhum"];
const NEW_CONTRACEPTIVES = ["coc", "diu", "implant", "preserv"];
const SOCIAL_VULNERABILITIES = ["isolamento", "insuf_economica", "insuf_habitacional", "insuf_apoio", "outro"];
const REFERRAL_SPECIALTIES = ["cardio", "endocrino", "orto", "dermato", "urologia", "psico"];

// Common ICPC-2 codes (all present in src/icpc2-codes.ts).
const ICPC_CODES = [
  "K86", "T90", "R96", "R74", "L84", "P76", "D73", "N01", "A03", "U71",
  "S74", "T82", "K77", "H71", "R05", "T93", "F83", "N89", "L03", "A97",
];

// Urgency stays per internship; days × consultations per day.
const URGENCY_BY_YEAR: Record<number, string[]> = {
  1: ["cir geral", "orto"],
  2: ["pediatria", "gineco", "obstetricia", "med interna", "psiquiatria"],
  3: ["pediatria", "gineco", "obstetricia", "med interna", "psiquiatria"],
  4: [],
};
const COMPLEMENTARY_INTERNSHIPS = ["pediatria", "gineco", "obstetricia", "psiquiatria"];
const COMPLEMENTARY_YEARS = [2, 3];

// ---------------------------------------------------------------------------
// Deterministic random helpers
// ---------------------------------------------------------------------------

/** mulberry32: small seeded PRNG, enough for sample data. */
function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (rng: Rng, min: number, max: number) =>
  min + Math.floor(rng() * (max - min + 1));

const pick = <T>(rng: Rng, items: readonly T[]): T =>
  items[Math.floor(rng() * items.length)];

const chance = (rng: Rng, probability: number) => rng() < probability;

function weighted<T>(rng: Rng, entries: Weighted<T>): T {
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rng() * total;
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return entries[entries.length - 1][0];
}

/** Picks `count` distinct items (Fisher–Yates on a copy). */
function sample<T>(rng: Rng, items: readonly T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

// ---------------------------------------------------------------------------
// Dates (UTC, so results do not depend on the machine's timezone)
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;

const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Monday-based weeks of `year` up to `today`, each a list of weekday dates. */
function weekdaysByWeek(year: number, today: string): string[][] {
  const start = Date.UTC(year, 0, 1);
  const end = Math.min(Date.UTC(year, 11, 31), Date.parse(today));
  const weeks: string[][] = [];
  for (let ms = start; ms <= end; ms += DAY_MS) {
    const weekday = new Date(ms).getUTCDay(); // 0 = Sunday
    if (weekday === 0 || weekday === 6) continue;
    if (weekday === 1 || weeks.length === 0) weeks.push([]);
    weeks[weeks.length - 1].push(toIso(ms));
  }
  return weeks;
}

// ---------------------------------------------------------------------------
// Row builders
// ---------------------------------------------------------------------------

type Draft = Omit<SeedConsultation, "process_number" | "specialty_id" | "user_id"> & {
  /** Rows sharing a key are the same patient (same NOC). */
  patientKey?: string;
};

/** A patient followed in the unit; state carried across their visits. */
interface Patient {
  key: string;
  type: string;
  sex: string;
  baseAge: number;
  baseMs: number;
  visits: number;
  lastDate: string;
  /** Demographics that do not change between visits. */
  stable: Record<string, unknown>;
  /** Saúde Materna: gestational age (weeks) at the first consultation. */
  firstWeeks: number;
  /** Saúde Materna: surveillance visits so far; only ever grows. */
  surveillance: number;
}

// Chance that a unit consultation of this type is a returning patient.
const REVISIT_CHANCE: Record<string, number> = {
  HTA: 0.7, DM: 0.7, SM: 0.6, SA: 0.3, SIJ: 0.3, PF: 0.25, DA: 0.1,
};
const STABLE_KEYS = ["family_type", "school_level", "professional_situation"] as const;
const MEDICATION_MAX: Record<"hta" | "dm", number> = { hta: 4, dm: 3 };
const HTA_MEDICATIONS = [
  "ieca", "diur_tiazid", "diur_tiazid_like", "diur_ansa", "bloq_calc",
  "beta_bloq", "ara", "antag_aldo", "outros",
];
const DM_MEDICATIONS = [
  "biaguan", "sulfoni", "inib_dpp4", "antag_glp1", "inib_sglt2", "alfa_gluc", "insulina", "outros",
];
const COMPLICATIONS = ["microvasculares", "macrovascular"];
const TRIMESTERS = ["1t", "2t", "3t", "pos"];
const YES_NO_UNKNOWN: Weighted<string> = [["sim", 45], ["nao", 45], ["desconhecido", 10]];
const SM_PLANS = ["analises", "eco1", "eco2", "eco3"];

function patient(rng: Rng, type?: string) {
  const female = type === "PF" || type === "SM" || type === "IVG";
  const sex = female
    ? "f"
    : weighted<string>(rng, [["f", 54], ["m", 44], ["other", 2]]);

  if (type === "SIJ") {
    const unit = weighted<string>(rng, [["years", 65], ["months", 25], ["weeks", 10]]);
    const age =
      unit === "years" ? int(rng, 1, 17) : unit === "months" ? int(rng, 1, 23) : int(rng, 2, 12);
    return { sex, age, age_unit: unit };
  }
  if (female && type !== undefined) {
    return { sex, age: int(rng, 16, 45), age_unit: "years" };
  }
  if (type === "HTA" || type === "DM") {
    return { sex, age: int(rng, 40, 90), age_unit: "years" };
  }
  // Average of two rolls skews towards middle age.
  return { sex, age: Math.round((int(rng, 18, 95) + int(rng, 18, 95)) / 2), age_unit: "years" };
}

function codes(rng: Rng, min: number, max: number) {
  return sample(rng, ICPC_CODES, int(rng, min, max));
}

/** HTA history; the dm type stores the same fields with an `hta_` prefix. */
function htaHistory(rng: Rng, prefix = ""): Record<string, unknown> {
  const history: Record<string, unknown> = {
    [`${prefix}medicamentos`]: sample(rng, HTA_MEDICATIONS, int(rng, 0, MEDICATION_MAX.hta)),
    [`${prefix}complicacoes`]: sample(rng, COMPLICATIONS, weighted(rng, [[0, 60], [1, 30], [2, 10]])),
  };
  // Blood pressure is missing on ~15% of rows so the "left out" path shows.
  if (chance(rng, 0.85)) {
    history[`${prefix}ultima_pas`] = int(rng, 108, 178);
    history[`${prefix}ultima_pad`] = int(rng, 58, 102);
  }
  return history;
}

/** Fills the `hta`, `sa`, `dm` or `sm` block the metrics read for this type. */
function typeSpecificDetails(
  rng: Rng,
  type: string,
  age: number,
  ageUnit: string,
  patient: Patient
): Record<string, unknown> {
  const adult = ageUnit === "years" && age >= 18;
  if (type === "HTA") return { hta: { history: htaHistory(rng) } };
  if (type === "SA") {
    return adult && age >= 40 && chance(rng, 0.35)
      ? { sa: { hta_history: htaHistory(rng) } }
      : {};
  }
  if (type === "DM") {
    const dm: Record<string, unknown> = {
      history: {
        medicamentos: sample(rng, DM_MEDICATIONS, int(rng, 0, MEDICATION_MAX.dm)),
        complicacoes: sample(rng, COMPLICATIONS, weighted(rng, [[0, 65], [1, 28], [2, 7]])),
      },
      // HbA1c, 1 decimal; missing on ~20% of rows
      dm_exams: chance(rng, 0.8) ? { hba1c: Math.round((5.2 + rng() * 5.3) * 10) / 10 } : {},
    };
    if (chance(rng, 0.5)) dm.hta_history = htaHistory(rng, "hta_");
    return { dm };
  }
  if (type === "SM") {
    // The pregnancy advances with each visit: trimester, weeks and visit count.
    const step = patient.visits - 1;
    patient.surveillance += step === 0 ? int(rng, 0, 2) : int(rng, 1, 3);
    const weeks = Math.min(40, patient.firstWeeks + step * 6);
    const history: Record<string, unknown> = {
      trimestre: TRIMESTERS[Math.min(step, 3)],
      semanas: `${weeks}+${int(rng, 0, 6)}`,
      ig_primeira_consulta: `${patient.firstWeeks}+${int(rng, 0, 6)}`,
      n_consultas_vigilancia: patient.surveillance,
      gravidez_planeada: weighted(rng, YES_NO_UNKNOWN),
      consulta_pre_concepcional: weighted(rng, YES_NO_UNKNOWN),
      alto_risco: weighted<string>(rng, [["nao", 85], ["sim", 15]]),
      "plano-vigilancia": sample(rng, SM_PLANS, int(rng, 1, 3)),
    };
    if (chance(rng, 0.15)) history.complicacoes = ["Diabetes gestacional"];
    return { sm: { history } };
  }
  return {};
}

function unitDetails(
  rng: Rng,
  type: string,
  sex: string,
  age: number,
  ageUnit: string,
  patient: Patient
) {
  const ownList = chance(rng, 0.85);
  const details: Record<string, unknown> = {
    type,
    presential: chance(rng, 0.8),
    own_list: ownList,
    family_type: pick(rng, FAMILY_TYPES),
    school_level: pick(rng, SCHOOL_LEVELS),
    professional_situation: pick(rng, PROFESSIONAL_SITUATIONS),
    smoker: weighted<string>(rng, [["nao", 60], ["sim", 20], ["ex fumador", 20]]),
    alcohol: chance(rng, 0.15),
    drugs: chance(rng, 0.05),
    vaccination_plan: ageUnit !== "years" || age < 18 ? chance(rng, 0.95) : chance(rng, 0.85),
    problems: codes(rng, 1, 2),
    diagnosis: codes(rng, 1, 2),
  };
  // Adult BMI, 1 decimal, filled on ~70% of rows
  if (ageUnit === "years" && age >= 18 && chance(rng, 0.7)) {
    details.imc = Math.round((18.5 + rng() * 21.5) * 10) / 10;
  }
  if (!ownList) details.other_list = `Lista ${int(rng, 2, 6)}`;
  if (chance(rng, 0.3)) details.new_diagnosis = codes(rng, 1, 1);
  if (chance(rng, 0.2)) {
    details.referrence = [{ [pick(rng, REFERRAL_SPECIALTIES)]: codes(rng, 1, 1) }];
  }
  if (sex !== "m" && (type === "PF" || chance(rng, 0.05))) {
    details.contraceptive = pick(rng, CONTRACEPTIVES);
    if (chance(rng, 0.3)) details.new_contraceptive = pick(rng, NEW_CONTRACEPTIVES);
    // Cytology: filled on ~70% of rows; "up to date" is only meaningful when known
    if (chance(rng, 0.7)) {
      details.cytology_done = chance(rng, 0.4);
      details.cytology_up_to_date = weighted<string>(rng, [["sim", 50], ["nao", 35], ["N/A", 15]]);
    }
  }
  // Cancer screening: only for patients aged 40-76 years, filled on ~60% of them
  if (ageUnit === "years" && age >= 40 && age <= 76 && chance(rng, 0.6)) {
    const options: Array<[string, number]> = [["sim", 55], ["nao", 35], ["N/A", 10]];
    details.colorectal_screening = weighted<string>(rng, options);
    details.breast_screening = weighted<string>(rng, options);
  }
  // Idosos ≥ 65 card: only for patients aged 65+ years, filled on ~60% of them
  if (ageUnit === "years" && age >= 65 && chance(rng, 0.6)) {
    details.functional_dependency = weighted<string>(rng, [
      ["autonomo", 45], ["dep_ligeira", 25], ["dep_moderada", 15], ["dep_grave", 10], ["desconhecido", 5],
    ]);
    details.housing_context = weighted<string>(rng, [
      ["sozinho", 25], ["conjuge", 35], ["familiares", 28], ["institucionalizado", 8], ["outro", 2], ["desconhecido", 2],
    ]);
    details.caregiver = weighted<string>(rng, [
      ["informal", 35], ["formal", 10], ["nao_necessita", 40], ["necessita_sem", 10], ["desconhecido", 5],
    ]);
    details.polypharmacy = weighted<string>(rng, [
      ["nao", 35], ["polimedicacao", 45], ["hiperpolimedicacao", 20],
    ]);
    if (chance(rng, 0.4)) {
      details.social_vulnerability = sample(rng, SOCIAL_VULNERABILITIES, int(rng, 1, 2));
    }
  }
  Object.assign(details, typeSpecificDetails(rng, type, age, ageUnit, patient));
  return details;
}

function unitConsultations(rng: Rng, year: number, calendarYear: number, today: string): Draft[] {
  const drafts: Draft[] = [];
  const pool: Patient[] = [];
  for (const week of weekdaysByWeek(calendarYear, today)) {
    // Roughly half the weeks have unit activity, on 3–4 days.
    if (week.length < 3 || !chance(rng, 0.55)) continue;
    // Chronological, so a patient's visits are generated in order.
    const dates = sample(rng, week, Math.min(week.length, int(rng, 3, 4))).sort();
    for (const date of dates) {
      for (let n = int(rng, 1, 2); n > 0; n -= 1) {
        const type = weighted(rng, UNIT_TYPES);
        const dateMs = Date.parse(date);

        // A returning patient of this type, not already seen today.
        const returning = chance(rng, REVISIT_CHANCE[type] ?? 0)
          ? pool.filter((p) => p.type === type && p.lastDate < date)
          : [];
        let patientState: Patient;
        let age: number;
        let ageUnit = "years";
        if (returning.length > 0) {
          patientState = pick(rng, returning);
          age = patientState.baseAge + Math.floor((dateMs - patientState.baseMs) / (365.25 * DAY_MS));
        } else {
          const fresh = patient(rng, type);
          age = fresh.age;
          ageUnit = fresh.age_unit;
          patientState = {
            key: `${year}:${drafts.length}`,
            type,
            sex: fresh.sex,
            baseAge: age,
            baseMs: dateMs,
            visits: 0,
            lastDate: "",
            stable: {},
            firstWeeks: int(rng, 6, 20),
            surveillance: 0,
          };
          // Ages in months/weeks are not tracked across visits.
          if (ageUnit === "years") pool.push(patientState);
        }
        patientState.visits += 1;
        patientState.lastDate = date;

        const sex = patientState.sex;
        const details = unitDetails(rng, type, sex, age, ageUnit, patientState);
        if (patientState.visits === 1) {
          for (const key of STABLE_KEYS) patientState.stable[key] = details[key];
        } else {
          Object.assign(details, patientState.stable);
        }
        drafts.push({
          age,
          age_unit: ageUnit,
          autonomy: weighted(rng, AUTONOMY_BY_YEAR[year]),
          date,
          details,
          location: "unidade",
          patientKey: patientState.key,
          sex,
          specialty_year: year,
        });
      }
    }
  }
  return drafts;
}

function outsideUnitDraft(
  rng: Rng,
  year: number,
  date: string,
  location: string,
  internship: string
): Draft {
  const { sex, age, age_unit } = patient(rng);
  return {
    age,
    age_unit,
    autonomy: weighted(rng, AUTONOMY_BY_YEAR[year]),
    date,
    details: {
      internship,
      presential: true,
      problems: codes(rng, 1, 2),
      diagnosis: codes(rng, 1, 1),
    },
    location,
    sex,
    specialty_year: year,
  };
}

function urgencyConsultations(rng: Rng, year: number, calendarYear: number, today: string): Draft[] {
  const days = weekdaysByWeek(calendarYear, today).flat();
  const drafts: Draft[] = [];
  for (const internship of URGENCY_BY_YEAR[year]) {
    // Three urgency days per internship, a few consultations each.
    for (const date of sample(rng, days, Math.min(3, days.length))) {
      for (let n = int(rng, 3, 5); n > 0; n -= 1) {
        drafts.push(outsideUnitDraft(rng, year, date, "urgência", internship));
      }
    }
  }
  return drafts;
}

function complementaryConsultations(rng: Rng, year: number, calendarYear: number, today: string): Draft[] {
  if (!COMPLEMENTARY_YEARS.includes(year)) return [];
  const fullWeeks = weekdaysByWeek(calendarYear, today).filter((week) => week.length >= 3);
  const drafts: Draft[] = [];
  for (const internship of COMPLEMENTARY_INTERNSHIPS) {
    // Two internship weeks, three days each.
    for (const week of sample(rng, fullWeeks, Math.min(2, fullWeeks.length))) {
      for (const date of week.slice(0, 3)) {
        for (let n = 2; n > 0; n -= 1) {
          drafts.push(outsideUnitDraft(rng, year, date, "complementar", internship));
        }
      }
    }
  }
  return drafts;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Builds sample consultations for specialty years 1–4. Year 4 ends in the
 * calendar year of `today`; earlier years fall in the preceding years.
 */
export function generateSeedConsultations(params: SeedParams): SeedConsultation[] {
  const today = params.today ?? new Date().toISOString().slice(0, 10);
  const rng = createRng(params.seed ?? 20260101);
  const lastYear = Number(today.slice(0, 4));

  const drafts: Draft[] = [];
  for (const year of YEARS) {
    const calendarYear = lastYear - (YEARS.length - year);
    drafts.push(
      ...unitConsultations(rng, year, calendarYear, today),
      ...urgencyConsultations(rng, year, calendarYear, today),
      ...complementaryConsultations(rng, year, calendarYear, today)
    );
  }

  // Chronological order, then process numbers (3–9 digits): one per patient,
  // so a returning patient keeps their NOC. (user, date, process) is unique in
  // the database; a patient is never seen twice on the same date.
  drafts.sort((a, b) => a.date.localeCompare(b.date));
  const numbers = new Map<string, number>();
  let next = FIRST_PROCESS_NUMBER;
  return drafts.map(({ patientKey, ...draft }) => {
    let processNumber = patientKey ? numbers.get(patientKey) : undefined;
    if (processNumber === undefined) {
      processNumber = next++;
      if (patientKey) numbers.set(patientKey, processNumber);
    }
    return {
      ...draft,
      process_number: processNumber,
      specialty_id: params.specialtyId,
      user_id: params.userId,
    };
  });
}
