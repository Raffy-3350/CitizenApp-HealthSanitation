# Supabase Citizen Health & Sanitation Integration Design

**Date:** 2026-12-08  
**Repos:** `CitizenApp-HealthSanitation` (Expo React Native) & `/opt/lampp/htdocs/capstone` (PHP Health & Sanitation Staff Portal)  
**Supabase Project:** `https://fenezpgytgeriefzbtal.supabase.co`

---

## 1. Intent & Why

Currently, Health & Sanitation records in `CitizenApp-HealthSanitation` (appointments, sanitation permits, wastewater requests, immunization records, and filed health reports) are stored only in memory with hardcoded sample records (`src/services/health-records-store.ts`). Meanwhile, the LGU Health & Sanitation staff portal (`/opt/lampp/htdocs/capstone`) manages real records in Supabase PostgreSQL.

This integration connects the Citizen app to the shared Supabase database so:
- Citizens submit real requests that appear immediately in the Capstone staff portal.
- Staff status updates (`pending` → `under_review` / `approved` / `in_progress` / `completed` / `rejected`) flow back into the Citizen app.
- **Strict verification & ownership enforcement:** Only citizens whose CIVentral verification status is `Approved` can access or submit Health & Sanitation records, and each verified citizen can only read and create **their own** records—never the entire database.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. Connect `CitizenApp-HealthSanitation` to Supabase (`EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_KEY`) for all 5 Health & Sanitation modules:
   - Appointments (`public.appointments` + `public.patients`)
   - Sanitation Permits (`public.permits`)
   - Wastewater Service Requests (`public.service_requests`)
   - Immunization Records (`public.immunizations` via `public.children`) — read-only for citizens
   - Filed Health Reports (`public.surveillance_intel_queue`)
2. Enforce **verified-citizen-only** access both in the app UI (redirecting unverified users to `/(auth)/verify-citizen`) and **server-side** before touching Supabase.
3. Enforce **own-records-only** isolation by tagging rows with `citizen_user_id` and filtering every query server-side by the verified citizen's ID.
4. Remove all hardcoded demo records (`INITIAL_HEALTH_RECORDS`) from production code and render clean empty/verification states instead.
5. Keep existing Capstone staff views working without breaking changes.

### Non-Goals
- Migrating CIVentral citizen authentication to Supabase Auth.
- Allowing citizens to edit/delete staff-managed clinical records (`consultations`, `prescriptions`, `vaccine_inventory`, `employees`).
- Modifying Capstone's staff login or RBAC architecture.

### Anti-Goals
- **Never** expose `SUPABASE_SERVICE_ROLE_KEY` in the mobile app or `.env`.
- **Never** relax RLS on sensitive tables to allow `anon` reads/writes.
- **Never** trust a client-supplied `citizen_user_id` without verifying the citizen's CIVentral Bearer token server-side.
- **Never** fall back to static/mock records when Supabase is empty or unreachable.

---

## 3. Constraints Discovered

1. **RLS Lockdown:** `/opt/lampp/htdocs/capstone/database/migrations/2026_09_03_enable_rls_all_tables.sql` enables RLS on every `public` table and denies `anon` access to all sensitive tables (`appointments`, `permits`, `patients`, `service_requests`, `children`, `immunizations`, `surveillance_intel_queue`). Only `service_role` has full access.
2. **External Auth:** Citizens authenticate via CIVentral (`https://civentral.tech/api/citizen`) and verify identity via `https://api-citizen.civentral.tech/api/citizen/verification-status.php`. They do not hold a Supabase Auth JWT.
3. **Missing Owner Foreign Key:** Existing Supabase tables do not yet have a `citizen_user_id` column.
4. **Staff Assignment FK:** `public.appointments.employee_id` is `NOT NULL` referencing `public.employees(id)`. Citizen-created appointments must assign an active default employee (or triage officer) server-side until staff reassigns it.

---

## 4. Approaches Considered

| Approach | How It Works | Trade-offs | Decision |
|---|---|---|---|
| **1. Capstone PHP Citizen Bridge API** | Add `/api/citizen/*` endpoints inside `/opt/lampp/htdocs/capstone` using its PHP Supabase `service_role` client. | Stays inside existing PHP repo, but requires Capstone to be publicly hosted over HTTPS (or LAN/ngrok when running on XAMPP) for mobile devices to reach it. | Not chosen |
| **2. Supabase Edge Function Gateway (`citizen-health`)** | Deploy a lightweight Deno Edge Function on `fenezpgytgeriefzbtal.supabase.co/functions/v1/citizen-health`. App calls it with `EXPO_PUBLIC_SUPABASE_KEY` + CIVentral Bearer token. Function verifies token & `Approved` status with CIVentral, then queries/inserts via `SUPABASE_SERVICE_ROLE_KEY` strictly scoped to `citizen_user_id`. | Works immediately from web, emulator, and physical phones over HTTPS without needing XAMPP running; keeps table RLS 100% locked down; uses the exact `EXPO_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_KEY` provided. Requires one SQL migration + deploying the Edge Function to Supabase. | **Selected** |
| **3. Direct Supabase Client + SQL `SECURITY DEFINER` RPCs** | Call Postgres RPC functions directly from `@supabase/supabase-js` with the publishable key. | Fast setup, but Postgres cannot easily verify the CIVentral Bearer token server-side—a modified client could pass another user's `citizen_user_id`. | Rejected (violates strict ownership security) |

---

## 5. Architecture & Detailed Design

### 5.1 Database Migration (`supabase/migrations/20261208_citizen_health_integration.sql`)
Also mirrored into `/opt/lampp/htdocs/capstone/database/migrations/2026_12_08_citizen_health_integration.sql`:
- Add nullable `citizen_user_id BIGINT` + index to:
  - `public.patients`
  - `public.appointments`
  - `public.permits`
  - `public.service_requests`
  - `public.children`
  - `public.surveillance_intel_queue`
- Keep RLS **enabled** on all tables with zero new `anon` policies.

### 5.2 Supabase Edge Function (`supabase/functions/citizen-health/index.ts`)
- **CORS:** Supports web (`http://localhost:8081`) and mobile requests (`OPTIONS` preflight + JSON responses).
- **Auth & Verification Guard (runs on every request):**
  1. Reads citizen Bearer token from `x-citizen-token` (or `Authorization` header if not the publishable key).
  2. Validates the session against CIVentral (`${CIVENTRAL_API_BASE_URL}/profile.php` — verifies token is live and extracts canonical `citizen_user_id`, `email`, `full_name`, `mobile_number`, `address`, `barangay`, `birth_date`, `gender`).
  3. Checks `${CIVENTRAL_CITIZEN_API_URL}/verification-status.php?citizen_user_id=...&email=...` with the same Bearer token and confirms `is_verified === true` or `verification_status === 'Approved'`.
  4. Returns `401` if unauthenticated, `403` (`code: 'CITIZEN_NOT_VERIFIED'`) if not approved.
- **Endpoints:**
  - `GET /records` — Fetches ONLY records owned by `verifiedCitizen.citizen_user_id`:
    - `appointments` where `citizen_user_id = id`
    - `permits` where `citizen_user_id = id`
    - `service_requests` where `citizen_user_id = id`
    - `immunizations` joined with `children` where `children.citizen_user_id = id`
    - `surveillance_intel_queue` where `citizen_user_id = id`
    - Returns normalized `HealthTransaction[]` sorted newest-first.
  - `POST /records` — Validates category & payload, stamps `citizen_user_id = verifiedCitizen.citizen_user_id` server-side, and inserts into the corresponding Capstone table:
    - `APPOINTMENT`: Finds or creates the citizen's `patients` row (`citizen_user_id`), picks an active staff `employee_id`, inserts into `appointments` (`status: 'pending'`).
    - `SANITATION PERMIT`: Inserts into `permits` (`status: 'pending'`, `permit_id: 'PRM-...'`).
    - `WASTEWATER SERVICE`: Inserts into `service_requests` (`status: 'pending'`, `request_id: 'WSR-...'`).
    - `FILED REPORT`: Inserts into `surveillance_intel_queue` (`source_name: 'Citizen App'`, `status: 'pending'`).
    - Returns the created normalized `HealthTransaction`.

### 5.3 Citizen App Changes (`CitizenApp-HealthSanitation`)
1. **Environment (`.env`):** Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`.
2. **Service (`src/services/supabase-health-service.ts`):**
   - Calls `${EXPO_PUBLIC_SUPABASE_URL}/functions/v1/citizen-health/records` with `apikey: EXPO_PUBLIC_SUPABASE_KEY` and `x-citizen-token: <AuthService.getAuthToken()>`.
   - Surfaces typed errors (`UNAUTHENTICATED`, `NOT_VERIFIED`, `NETWORK_ERROR`).
3. **Store (`src/services/health-records-store.ts`):**
   - **Removes `INITIAL_HEALTH_RECORDS` mock data completely** (starts empty `[]`).
   - Tracks `records`, `loading`, `error`, `accessState` (`'idle' | 'ready' | 'unauthenticated' | 'unverified' | 'error'`).
   - `refreshHealthRecords()` checks auth & verification status and loads live records from Supabase.
   - `addHealthRecord(input)` is now `async`, submits to the Edge Function, and updates local state only with the persisted record returned from Supabase.
4. **UI Integration:**
   - `app/health/index.tsx`, `src/features/health/HealthServiceWorkspaceScreen.tsx`, `app/health/details.tsx`, `app/(tabs)/tracker.tsx`: trigger `refreshHealthRecords()`, show loading state, show clean **Verification Required** card with CTA to `/(auth)/verify-citizen` when unverified, and show clean empty state when verified with 0 records.
   - `HealthServiceModals.tsx`, `ReportHealthIssueScreen.tsx`, `RequestWastewaterServiceScreen.tsx`: await `addHealthRecord(...)`, disable submit while saving, and display server validation/verification errors cleanly.

---

## 6. Verification & Testing Plan

- Unit tests (TDD) for `supabase-health-service.ts` and `health-records-store.ts` verifying:
  - Store initializes with `[]` (zero hardcoded mock records).
  - Unauthenticated / unverified users receive `unauthenticated` / `unverified` access state and cannot submit.
  - Verified users fetch and create records through the Edge Function with proper headers and payload mapping.
- Deployment instructions for the user to run the SQL migration in Supabase SQL Editor and deploy the `citizen-health` Edge Function (`npx supabase functions deploy citizen-health --no-verify-jwt`).
