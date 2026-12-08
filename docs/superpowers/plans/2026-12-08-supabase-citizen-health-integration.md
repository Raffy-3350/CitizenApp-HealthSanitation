# Supabase Citizen Health & Sanitation Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect `CitizenApp-HealthSanitation` to the shared Supabase PostgreSQL database (`fenezpgytgeriefzbtal.supabase.co`) used by `/opt/lampp/htdocs/capstone`, strictly enforcing CIVentral `Approved` citizen verification and own-records-only isolation while removing all hardcoded mock health records.

**Architecture:** A Supabase Edge Function (`supabase/functions/citizen-health`) acts as the verified gateway: it validates each request's CIVentral Bearer token and `Approved` verification status server-side, then uses `SUPABASE_SERVICE_ROLE_KEY` to read/write only rows tagged with that verified `citizen_user_id`. The Expo app calls the Edge Function via `src/services/supabase-health-service.ts`, removes `INITIAL_HEALTH_RECORDS` from `src/services/health-records-store.ts`, and gates Health & Sanitation screens on verified status.

**Tech Stack:** TypeScript, Expo React Native (SDK 58 / Expo Router), Supabase Edge Functions (Deno), PostgreSQL SQL migrations, Node.js `node:test` + `tsx` for unit testing.

**Spec:** [2026-12-08-supabase-citizen-health-integration-design.md](file:///home/your/CitizenApp-HealthSanitation/docs/superpowers/specs/2026-12-08-supabase-citizen-health-integration-design.md)

## Global Constraints

- Never expose `SUPABASE_SERVICE_ROLE_KEY` in the Expo app or `.env`; client uses only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`.
- Never add `anon` read/write RLS policies to sensitive health tables (`patients`, `appointments`, `permits`, `service_requests`, `children`, `immunizations`, `surveillance_intel_queue`).
- Never trust client-supplied `citizen_user_id` in the Edge Function; derive it exclusively from CIVentral token verification.
- Never ship hardcoded/mock records (`INITIAL_HEALTH_RECORDS`) in production code; initial store state must be `[]`.
- Every unit test runs via `node --test --import tsx tests/<file>.test.ts` and must pass before moving to the next task.

## Review Focus

- **Spoofed `citizen_user_id` in request body or query params:** Edge Function must ignore any client-supplied `citizen_user_id` and always stamp/filter using the CIVentral-verified ID (pinned in Task 2).
- **Unverified or pending citizen (`Pending` / `Under_Review` / `Rejected`):** Edge Function must reject with HTTP `403` (`CITIZEN_NOT_VERIFIED`), and client store must set `accessState = 'unverified'` and clear any cached records (pinned in Tasks 2 & 4).
- **Logout / account switch:** Switching from a verified user to guest or another citizen must immediately clear in-memory health records so previous user's data never leaks (pinned in Task 4).
- **Missing `appointments.employee_id` when booking:** Edge Function must pick an active staff member from `public.employees` before inserting into `public.appointments`, returning `503` with a clear message if no staff record exists (pinned in Task 2).
- **Missing `EXPO_PUBLIC_SUPABASE_URL` or `EXPO_PUBLIC_SUPABASE_KEY`:** Client service must return a typed `NOT_CONFIGURED` error without crashing or falling back to mock data (pinned in Task 3).

---

### Task 1: SQL Migration & Environment Configuration

**Files:**
- Create: `supabase/migrations/20261208_citizen_health_integration.sql`
- Create: `/opt/lampp/htdocs/capstone/database/migrations/2026_12_08_citizen_health_integration.sql`
- Modify: `.env`
- Test: `tests/supabase-migration.test.ts`

**Interfaces:**
- Produces: Idempotent SQL migration adding `citizen_user_id BIGINT` + indexes to `patients`, `appointments`, `permits`, `service_requests`, `children`, and `surveillance_intel_queue`; `.env` variables `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`.

- [ ] **Step 1: Write the failing test**

Create `tests/supabase-migration.test.ts` asserting that `supabase/migrations/20261208_citizen_health_integration.sql` exists, adds `citizen_user_id BIGINT` and an index to all 6 tables (`patients`, `appointments`, `permits`, `service_requests`, `children`, `surveillance_intel_queue`), does not create any `TO anon` policy, and matches `/opt/lampp/htdocs/capstone/database/migrations/2026_12_08_citizen_health_integration.sql`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test --import tsx tests/supabase-migration.test.ts`
Expected: FAIL with `ENOENT` on migration file.

- [ ] **Step 3: Create the SQL migration and update `.env`**

Write the idempotent SQL migration to both `supabase/migrations/20261208_citizen_health_integration.sql` and `/opt/lampp/htdocs/capstone/database/migrations/2026_12_08_citizen_health_integration.sql` using `ALTER TABLE public.<table> ADD COLUMN IF NOT EXISTS citizen_user_id BIGINT;` and `CREATE INDEX IF NOT EXISTS idx_<table>_citizen_user_id ON public.<table>(citizen_user_id);` for all 6 tables. Append `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` to `.env`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test --import tsx tests/supabase-migration.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261208_citizen_health_integration.sql tests/supabase-migration.test.ts
git commit -m "feat(db): add citizen_user_id migration for health integration"
```

---

### Task 2: Supabase Edge Function (`citizen-health`)

**Files:**
- Create: `supabase/functions/citizen-health/logic.ts`
- Create: `supabase/functions/citizen-health/index.ts`
- Test: `tests/citizen-health-function.test.ts`

**Interfaces:**
- Produces:
  - `handleCitizenHealthRequest(req: Request, deps: CitizenHealthDeps): Promise<Response>` in `supabase/functions/citizen-health/logic.ts`
  - Deno HTTP entrypoint `supabase/functions/citizen-health/index.ts`
  - JSON contract:
    - `GET /records` -> `{ status: 'success', records: HealthTransaction[] }`
    - `POST /records` -> `{ status: 'success', record: HealthTransaction }`
    - Errors: `401` `{ status: 'error', code: 'UNAUTHENTICATED', message }`, `403` `{ status: 'error', code: 'CITIZEN_NOT_VERIFIED', verification_status, message }`, `400` `{ status: 'error', code: 'INVALID_REQUEST', message }`, `503` `{ status: 'error', code: 'NO_STAFF_AVAILABLE', message }`.

- [ ] **Step 1: Write the failing tests**

Create `tests/citizen-health-function.test.ts` testing `handleCitizenHealthRequest` with mocked CIVentral `fetch` and mocked Supabase repository:
1. `OPTIONS` preflight returns `204` with CORS headers.
2. Missing `x-citizen-token` returns `401` with `code: 'UNAUTHENTICATED'`.
3. Valid token but `verification_status: 'Pending'` / `is_verified: false` returns `403` with `code: 'CITIZEN_NOT_VERIFIED'`.
4. Verified citizen `GET /records?citizen_user_id=999999` ignores query param and queries repository exclusively with verified citizen's `citizen_user_id`, returning normalized `HealthTransaction[]`.
5. Verified citizen `POST /records` for `APPOINTMENT`, `SANITATION PERMIT`, `WASTEWATER SERVICE`, and `FILED REPORT` stamps verified `citizen_user_id` (ignoring any spoofed `citizen_user_id` in body) and returns normalized created record (`201`).
6. `POST /records` for `APPOINTMENT` when no active employee exists returns `503` (`NO_STAFF_AVAILABLE`).
7. `POST /records` for unsupported category (e.g. `IMMUNIZATION RECORD`) returns `400` (`INVALID_REQUEST`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test --import tsx tests/citizen-health-function.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `supabase/functions/citizen-health/logic.ts` and `index.ts`**

Implement `logic.ts` with:
- `verifyCitizenSession(token, fetchFn, config)`: calls `${apiBaseUrl}/profile.php` and `${citizenApiUrl}/verification-status.php`, returns verified citizen profile (`citizen_user_id`, `full_name`, `email`, `phone`, `address`, `barangay`, `birth_date`, `gender`).
- Row-to-`HealthTransaction` mappers for `appointments`, `permits`, `service_requests`, `immunizations`, and `surveillance_intel_queue`.
- `handleCitizenHealthRequest(req, deps)` implementing `OPTIONS`, `GET`, and `POST`.
Implement `index.ts` wiring Deno `Deno.serve` to Supabase PostgREST (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`) via `fetch`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test --import tsx tests/citizen-health-function.test.ts`
Expected: PASS (all 7 tests passing).

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/citizen-health/ tests/citizen-health-function.test.ts
git commit -m "feat(supabase): add verified-citizen citizen-health edge function"
```

---

### Task 3: Citizen App Supabase Health Client (`src/services/supabase-health-service.ts`)

**Files:**
- Create: `src/services/supabase-health-service.ts`
- Test: `tests/supabase-health-service.test.ts`

**Interfaces:**
- Consumes: Edge Function JSON contract from Task 2.
- Produces:
  - `HealthAccessErrorCode = 'UNAUTHENTICATED' | 'NOT_VERIFIED' | 'NOT_CONFIGURED' | 'REQUEST_FAILED'`
  - `class HealthAccessError extends Error { code: HealthAccessErrorCode; verificationStatus?: string; }`
  - `fetchVerifiedCitizenHealthRecords(opts?: { token?: string | null; fetchFn?: typeof fetch }): Promise<HealthTransaction[]>`
  - `createVerifiedCitizenHealthRecord(input: NewHealthRecordInput, opts?: { token?: string | null; fetchFn?: typeof fetch }): Promise<HealthTransaction>`

- [ ] **Step 1: Write the failing tests**

Create `tests/supabase-health-service.test.ts` covering:
1. Missing `EXPO_PUBLIC_SUPABASE_URL` or `EXPO_PUBLIC_SUPABASE_KEY` throws `HealthAccessError` with `code: 'NOT_CONFIGURED'`.
2. Missing citizen token throws `HealthAccessError` with `code: 'UNAUTHENTICATED'` without calling `fetch`.
3. `GET` sends `apikey` and `x-citizen-token` headers to `${SUPABASE_URL}/functions/v1/citizen-health/records` and returns parsed `records`.
4. `403` with `CITIZEN_NOT_VERIFIED` throws `HealthAccessError` with `code: 'NOT_VERIFIED'`.
5. `POST` sends JSON body with `apikey` and `x-citizen-token` and returns created `record`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test --import tsx tests/supabase-health-service.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/services/supabase-health-service.ts`**

Implement `HealthAccessError`, `getSupabaseHealthEndpoint()`, `fetchVerifiedCitizenHealthRecords`, and `createVerifiedCitizenHealthRecord`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test --import tsx tests/supabase-health-service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/services/supabase-health-service.ts tests/supabase-health-service.test.ts
git commit -m "feat(health): add Supabase verified-citizen health service client"
```

---

### Task 4: Real Supabase-Backed `health-records-store.ts` (Remove Mock Data)

**Files:**
- Modify: `src/services/health-records-store.ts`
- Test: `tests/health-records-store.test.ts`

**Interfaces:**
- Consumes: `fetchVerifiedCitizenHealthRecords`, `createVerifiedCitizenHealthRecord`, `HealthAccessError` from Task 3.
- Produces:
  - `HealthAccessState = 'idle' | 'loading' | 'ready' | 'unauthenticated' | 'unverified' | 'error'`
  - `getHealthRecords(): HealthTransaction[]` (initially `[]`, zero hardcoded mock data)
  - `getHealthRecordsState(): { records: HealthTransaction[]; loading: boolean; accessState: HealthAccessState; error: string | null }`
  - `refreshHealthRecords(deps?): Promise<void>`
  - `clearHealthRecords(): void`
  - `addHealthRecord(input: NewHealthRecordInput, deps?): Promise<HealthTransaction>`
  - `useHealthRecords(): HealthTransaction[]`
  - `useHealthRecordsState(): { records: HealthTransaction[]; loading: boolean; accessState: HealthAccessState; error: string | null; refresh: () => Promise<void> }`

- [ ] **Step 1: Write the failing tests**

Create `tests/health-records-store.test.ts` covering:
1. Initial `getHealthRecords()` is `[]` (proves hardcoded `INITIAL_HEALTH_RECORDS` are gone).
2. `refreshHealthRecords()` when service throws `NOT_VERIFIED` sets `accessState = 'unverified'` and clears `records` to `[]`.
3. `refreshHealthRecords()` when service throws `UNAUTHENTICATED` sets `accessState = 'unauthenticated'` and clears `records` to `[]`.
4. `refreshHealthRecords()` on success sets `accessState = 'ready'` and stores returned records.
5. `addHealthRecord()` persists via service and prepends returned record to store; throws on `NOT_VERIFIED` without mutating store.
6. `clearHealthRecords()` resets records to `[]` and `accessState = 'idle'` (prevents cross-user leakage on logout).

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test --import tsx tests/health-records-store.test.ts`
Expected: FAIL because `getHealthRecords()` currently returns 6 hardcoded items and `refreshHealthRecords` does not exist.

- [ ] **Step 3: Refactor `src/services/health-records-store.ts`**

Remove `INITIAL_HEALTH_RECORDS`, implement real state + `refreshHealthRecords`, `clearHealthRecords`, async `addHealthRecord`, and `useHealthRecordsState` hook (keeping `useHealthRecords` returning `records` for existing callers). Also call `clearHealthRecords()` in `AuthService.clearCurrentUser()` and `AuthService.setGuestMode(true)`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test --import tsx tests/health-records-store.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/services/health-records-store.ts src/services/auth-service.ts tests/health-records-store.test.ts
git commit -m "feat(health): replace mock health records with verified Supabase store"
```

---

### Task 5: UI Verification Gating, Empty States & Async Form Wiring

**Files:**
- Create: `src/features/health/components/HealthVerificationGateCard.tsx`
- Modify: `app/health/index.tsx`
- Modify: `src/features/health/HealthServiceWorkspaceScreen.tsx`
- Modify: `app/health/details.tsx`
- Modify: `app/(tabs)/tracker.tsx`
- Modify: `src/features/services/components/HealthServiceModals.tsx`
- Modify: `src/features/services/ReportHealthIssueScreen.tsx`
- Modify: `src/features/services/RequestWastewaterServiceScreen.tsx`

**Interfaces:**
- Consumes: `useHealthRecordsState`, `addHealthRecord`, `HealthAccessError` from Tasks 3 & 4.
- Produces: Verification-gated Health & Sanitation screens with CTA to `/(auth)/verify-citizen`, clean empty states, and async Supabase-persisted form submissions.

- [ ] **Step 1: Create `src/features/health/components/HealthVerificationGateCard.tsx`**

Clean card component displaying either:
- Sign-in required (`accessState === 'unauthenticated'`) with button routing to `/(auth)/login`
- Citizen verification required (`accessState === 'unverified'`) with button routing to `/(auth)/verify-citizen`
- Retryable error (`accessState === 'error'`) with retry callback.

- [ ] **Step 2: Wire `useHealthRecordsState()` into Health & Tracker screens**

Update `app/health/index.tsx`, `src/features/health/HealthServiceWorkspaceScreen.tsx`, `app/health/details.tsx`, and `app/(tabs)/tracker.tsx` to trigger `refresh()` on mount/focus, show loading indicator, render `HealthVerificationGateCard` when unauthenticated/unverified, and render clean empty states when verified with 0 records.

- [ ] **Step 3: Wire async `addHealthRecord()` into submission forms**

Update `HealthServiceModals.tsx` (appointment & sanitation permit), `ReportHealthIssueScreen.tsx`, and `RequestWastewaterServiceScreen.tsx` to `await addHealthRecord(...)`, show submitting state, and show an alert/prompt to verify citizen identity if `HealthAccessError` (`NOT_VERIFIED` / `UNAUTHENTICATED`) is thrown.

- [ ] **Step 4: Run full verification suite**

Run: `node --test --import tsx tests/*.test.ts && npx tsc --noEmit`
Expected: All tests PASS and TypeScript reports 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/features/health/ src/features/services/ app/health/ app/\(tabs\)/tracker.tsx
git commit -m "feat(health): wire verification gating and live Supabase sync in UI"
```
