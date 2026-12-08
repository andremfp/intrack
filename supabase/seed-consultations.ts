/**
 * Sample consultations for the local MGF test user, covering specialty years
 * 1–4 so every metrics tab and report has something to show.
 *
 * Plain, erasable TypeScript with no imports: `seed-users.js` loads it with
 * Node's native type stripping (it cannot resolve the app's `@/` alias).
 * Allowed option values are duplicated from `src/constants.ts`;
 * `tests/supabase/seed-consultations.test.ts` checks them against it.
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

type Draft = Omit<SeedConsultation, "process_number" | "specialty_id" | "user_id">;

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
  // Average of two rolls skews towards middle age.
  return { sex, age: Math.round((int(rng, 18, 95) + int(rng, 18, 95)) / 2), age_unit: "years" };
}

function codes(rng: Rng, min: number, max: number) {
  return sample(rng, ICPC_CODES, int(rng, min, max));
}

function unitDetails(rng: Rng, type: string, sex: string, age: number, ageUnit: string) {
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
  return details;
}

function unitConsultations(rng: Rng, year: number, calendarYear: number, today: string): Draft[] {
  const drafts: Draft[] = [];
  for (const week of weekdaysByWeek(calendarYear, today)) {
    // Roughly half the weeks have unit activity, on 3–4 days.
    if (week.length < 3 || !chance(rng, 0.55)) continue;
    for (const date of sample(rng, week, Math.min(week.length, int(rng, 3, 4)))) {
      for (let n = int(rng, 1, 2); n > 0; n -= 1) {
        const type = weighted(rng, UNIT_TYPES);
        const { sex, age, age_unit } = patient(rng, type);
        drafts.push({
          age,
          age_unit,
          autonomy: weighted(rng, AUTONOMY_BY_YEAR[year]),
          date,
          details: unitDetails(rng, type, sex, age, age_unit),
          location: "unidade",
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

  // Chronological order, then sequential process numbers: (date, process) is
  // unique in the database and numbers stay within the 3–9 digit rule.
  drafts.sort((a, b) => a.date.localeCompare(b.date));
  return drafts.map((draft, index) => ({
    ...draft,
    process_number: FIRST_PROCESS_NUMBER + index,
    specialty_id: params.specialtyId,
    user_id: params.userId,
  }));
}
