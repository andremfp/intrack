# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Project Overview

InTrack is a Portuguese medical residency consultation tracking app for Family Medicine (MGF) residents. **The UI is intentionally in Portuguese** — all user-facing strings use official Portuguese health terminology.

## Architecture

**Stack:** React 19 + TypeScript + Vite (frontend), Supabase/PostgreSQL (backend), Vercel (hosting)

**Key directories:**

- `src/app/` — Page components (landing, login, register, dashboard, forgot-password, reset-password)
- `src/components/` — UI components; `components/ui/` contains shadcn/ui primitives
- `src/hooks/` — Custom hooks organized by domain (consultations, filters, metrics, modals, reports, user, theme)
- `src/lib/api/` — Supabase API client functions: `consultations.ts` (CRUD), `consultation-filters.ts` (filter logic), `consultation-metrics.ts` (metrics/aggregations), `users.ts`, `specialties.ts`, `reports.ts`, `rate-limit.ts`, `bulk-delete-rate-limit.ts`, `helpers.ts`
- `src/lib/query/` — React Query configuration
- `src/utils/` — Shared utilities (`utils.ts`, `toasts.ts`, `tab-parsing.ts`, `user-cache.ts`)
- `src/imports/` and `src/exports/` — Excel/CSV import and PDF/Excel export logic
- `src/reports/` — Report generation, with `reports/mgf/` for MGF-specific reports
- `supabase/migrations/` — PostgreSQL migration files
- `supabase/functions/` — Supabase Edge Functions (Deno-based)
- `supabase/seed-users.js` — local seed (`npm run sb:local:db:seed:users`): creates the MGF test user (`test@example.com`) plus sample consultations for specialty years 1–4, generated deterministically by `supabase/seed-consultations.ts` (patients return, so one NOC has several consultations; HTA, DM, SM and some SA rows carry the `hta`/`dm`/`sm`/`sa` blocks the metrics read) (erasable TS loaded via Node type stripping; option values are checked against `src/constants.ts` in `tests/supabase/`)
- `tests/` — Vitest unit tests
  - `tests/lib/api/` — API layer tests (consultations, filters, metrics, reports, specialties, users)
  - `tests/lib/query/` — React Query key and serialization tests
  - `tests/imports/` and `tests/exports/` — import/export helper and mapping tests
  - `tests/reports/` — report generation tests (including MGF-specific)
  - `tests/factories/` — test data factories
  - `tests/components/` — component smoke tests
  - `tests/hooks/` — hook tests
  - `tests/setup.ts` — shared Vitest setup
- `e2e/` — Playwright end-to-end tests

**Database design:**

- `consultations` table stores all consultation data; specialty-specific fields live in a `details` JSONB column
- `consultations_mgf` is a Postgres view that denormalizes MGF-specific fields from the JSONB
- `consultations_mgf` also exposes `diagnosis_codes`, `new_diagnosis_codes` and `problems_codes` (`text[]`, bare ICPC-2 codes like `K86`, normalized from the `"K86 - Description"` / bare entries in `details`). The ICPC filters (`ICPC_FILTER_KEYS` in `src/constants.ts`: diagnosis, new_diagnosis, problems; multi-select, enabled on the consultations table and the Unidade de Saúde metrics tab) use array containment on them, so a consultation must carry all selected codes; fields combine with AND. With a code filter, patient-level metrics use each NOC's latest *matching* consultation.
- Row-Level Security (RLS) policies enforce per-user data isolation
- `rate_limits` table tracks API usage per user/operation with time windows

**Metrics semantics:** `calculateMetrics` (`src/lib/api/consultation-metrics.ts`) runs client-side over the rows already filtered in SQL. Consultation-level metrics (total, type, presential, location, autonomy, own list, diagnoses, problems, referrals) count every consultation. Patient-level metrics (sex, age, demographics, habits, IMC, cancer screenings, planeamento familiar, Idosos) count each NOC (`process_number`) once, using its latest consultation in the filtered window via `latestPerNoc` (`consultation-metrics-latest.ts`). Deduped cards use `METRICS_INFO.unitPatientField(title)` in their tooltip (it names the field); tooltips list rules as "• " lines, which `InfoTooltip` renders as bullets. The Unidade de Saúde tab states its scope once as muted text (`METRICS_INFO.unitScope`), like Geral, so card tooltips only say what the card counts. IMC uses WHO buckets (`under|normal|over|obese`). HTA metrics (`consultation-metrics-hta.ts`, tab section "Hipertensão Arterial") dedupe per NOC over the consultations that carry a non-empty HTA history block (`hta.history`, `sa.hta_history`, `dm.hta_history` with `hta_` keys); a NOC whose latest such consultation lacks a value is left out of that metric, and a NOC on no medication is left out of the HTA medication count (no medication = not treated for HTA; the diabetes count keeps its 0 bucket). Medication and complication cards are ordered highest first. Blood pressure: controlada PAS ≤120 and PAD ≤70, não controlada PAS ≥140 or PAD ≥90, else elevada (one value alone decides). Diabetes metrics (`consultation-metrics-dm.ts`, section "Diabetes") dedupe the same way over consultations with a non-empty `dm.history` or `dm.dm_exams` block (the `dm.hta_history` block belongs to HTA); HbA1c buckets ≤6.5, >6.5–≤8, >8. Saúde Materna metrics (`consultation-metrics-sm.ts`, section "Saúde Materna") dedupe the same way over consultations with a non-empty `sm.history` block: IG at the first consultation (`ig_primeira_consulta`, "w+d") ≤12+6 vs ≥13+0 (invalid strings left out), surveillance visits 0 / 1–3 / 4–5 / 6+, plus trimestre (counts every consultation with `sm.history`, not deduped), gravidez planeada, consulta pré-concepcional and alto risco. The SM filters (`SM_FILTER_KEYS` in `src/constants.ts`: trimestre, gravidez planeada, consulta pré-concepcional, alto risco) filter in SQL on `details->sm->history->>key`, are enabled on the Unidade de Saúde metrics tab and have their own "Saúde Materna" filter section; IG is not a filter. On the Geral tab the first donut is "Utentes" (`totalPatients` = distinct NOCs) and "Total Consultas" is a separate stat (`totalConsultations`); the Excel export labels sex/age sheets as patients.

**Row cap:** the Supabase API truncates any response at `max_rows` (1000) with no error and `.limit()` cannot raise it, so queries that need every row (metrics, timeseries, export) read through `fetchAllRows` in `consultations.ts` (pages of 1000, ordered with an `id` tiebreaker).

**Consultation limit:** `CONSULTATION_LIMIT` (5000 per user and specialty, `src/constants.ts`) is enforced by the `enforce_consultation_limit` trigger, which raises `consultation_limit_exceeded` (mapped to `ErrorMessages.CONSULTATION_LIMIT`). `createConsultationsBatch` pre-counts the remaining quota and reports overflow rows as limit errors without sending them; the trigger stays the authoritative guard.

**Data flow:** React components → custom hooks → `src/lib/api/` functions → Supabase client (`src/supabase.ts`) → PostgreSQL

**Path alias:** `@/*` maps to `src/*`

**Key data files:** `src/constants.ts` (app-wide constants and field definitions), `src/errors.ts` (app error types), `src/icpc2-codes.ts` (ICPC-2 medical classification codes), `src/professions.ts` (professions list), `src/schema.ts` (auto-generated Supabase types — do not edit manually)

**Never read these files in full — they are large and auto-generated or static data:** `src/schema.ts`, `src/icpc2-codes.ts`, `src/professions.ts`, `package-lock.json`

## Commands

- `npm run build` — build for production
- `npm run lint` — run ESLint
- `npm run test:unit` — run Vitest unit tests
- `npm run test:e2e` — run Playwright e2e tests
- `npm run test` — run all tests
- `npm run test:quiet` — same as `test`, printing failures only (agents)
- `npm run test:rate-limit:lock` — refresh `deno.lock` after a dependency bump (the Deno tests run frozen)

## Git Workflow

**Branch flow:** `feature → staging → main` (production). Feature and Dependabot PRs into `staging` are squash-merged; `staging → main` is promoted with a **merge commit** (never squash), so `staging` stays an ancestor of `main` and needs no back-merge, and release notes list each PR. Bump `package.json` version on `staging` (`npm version patch|minor|major --no-git-tag-version`) after the last merge and before PRing `staging → main`; CI fails unless it is newer than `main`'s. CI runs build, lint, and tests on all PRs. Required checks: `test` (both branches) and `deploy-staging` (`main`); keep those job ids.

**Default branch:** `staging` is the GitHub default branch on purpose. The repository deletes head branches on merge, but GitHub never deletes the default branch, so merging the `staging → main` promotion PR cannot remove `staging` (it did while `main` was the default). Keep the Vercel production branch set to `main`.

**Dependabot:** PRs target `staging`. `.github/workflows/dependabot-ready.yml` adds a `ready-to-merge` label and pings once when all checks are green (it runs from the default branch, `staging`); it never checks out PR code.

**Node.js:** pinned to a single major (`26.x`) in `package.json` `engines` and `.nvmrc` (used by CI). Vercel prefers `engines` over the dashboard setting, so an open range like `>=22` resolves to the newest runtime. The `@types/node` major must match too, and Dependabot ignores `@types/node` major bumps. Bump all of them together (`tests/config/node-version.test.ts` enforces it).

**Install scripts:** npm 11.20+ (bundled with Node 26) skips dependency install scripts unless listed in `package.json` `allowScripts`. `esbuild` and `fsevents` are denied (not needed). A new dependency with an install script fails `tests/config/install-scripts.test.ts` until you decide with `npm install-scripts approve|deny <pkg>`.

**Deno lockfile:** `deno.lock` pins what the Deno edge-function tests resolve, and Dependabot does not update it. The Deno tests (`test:rate-limit`, `test`, `test:quiet`) run with `--frozen`, so a stale lock fails the test run and CI (`tests/config/deno-lock.test.ts` keeps the flag in place) instead of being rewritten silently. After any dependency bump (including on Dependabot PR branches, i.e. `/deps`) run `npm run test:rate-limit:lock` and commit the updated `deno.lock`.

**Deno end of life:** Deno announced (Oct 2026) that its team joined Cloudflare, Deno Deploy shuts down around Apr 2027 and runtime development ends around Oct 2027 (open source, community may continue). The only Deno dependencies are the `rate-limit` edge function (Supabase's Deno-based runtime, `deno_version = 2` in `supabase/config.toml`) and its tests/CI (`deno` pinned in `ci.yml`); Deno Deploy is not used. No action while Supabase supports the runtime; track Supabase's announced Deno/Node successor. If that is not clear by mid-2027, move the rate limit into Postgres (SQL function/RPC) and drop the Deno tests, lockfile and CI step.

**Supabase CLI:** pinned to the same version in `ci.yml`, `staging.yml` and `production.yml` (never `latest`); `supabase/config.toml` must stay valid for that version. Bump all three together with the `supabase` devDependency. `tests/config/ci-workflow.test.ts` enforces that the pins equal the locked version. The CLI emits unformatted types, so `sb:local:generate:schema` pipes `src/schema.ts` through `oxfmt` (config in `.oxfmtrc.json`); CI's Verify Types step diffs the result against the committed file, so regenerate it (with the local stack running) whenever the CLI or the schema changes.

## Conventions

shadcn/ui (New York) + Tailwind CSS, TanStack Query (server state) + Table, Tabler Icons, Zod validation, Sonner toasts, TypeScript strict mode (`noUnusedLocals`, `noUnusedParameters`).
