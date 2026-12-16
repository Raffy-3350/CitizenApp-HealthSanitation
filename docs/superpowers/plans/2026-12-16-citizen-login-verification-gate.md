# Citizen Login Verification Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce a strict verified-citizen-only login gate in `CitizenApp-HealthSanitation` so unverified users cannot enter `/(tabs)` even with valid credentials, and instead must complete ID/photo verification (returning to Login afterwards) or continue as a Guest.

**Architecture:** Extract a pure, fail-closed verification check (`src/services/citizen-verification-gate.ts`) and a pure, testable session state store (`src/services/auth-session-state.ts`) that separates temporary in-memory verification-only sessions from persisted verified sessions. Wire `AuthService`, `LoginScreen`, `VerifyEmailScreen`, `VerifyPhoneScreen`, `VerifyCitizenScreen` (plus its status guards & success step), and `app/(tabs)/_layout.tsx` to enforce the gate on every entry and exit path.

**Tech Stack:** TypeScript, Expo React Native (Expo Router), `expo-secure-store`, Node.js `node:test` + `tsx` (`npx -y tsx --test tests/*.test.ts`).

**Spec:** `docs/superpowers/specs/2026-12-16-citizen-login-verification-gate-design.md`

## Global Constraints

- Scope is strictly `CitizenApp-HealthSanitation` (do not modify `/opt/lampp/htdocs/capstone`).
- Follow strict TDD: write failing test first, run it to verify failure, implement minimal code to pass, verify full test suite passes (`npx -y tsx --test tests/*.test.ts`).
- Fail closed: if `verification-status.php` is unreachable, times out, returns non-2xx, or returns invalid JSON, deny entry to `/(tabs)`.
- Always send both `citizen_user_id` and `email` (when available) to `verification-status.php`.
- Never persist an unverified session to `SecureStore`.
- Never ship hardcoded/mock data in production code.

## Review Focus

- **Unverified account with valid credentials:** `login.php` returns `200` without verification flags; gate must call `verification-status.php` and block entry when `is_verified !== true` and status is not approved.
- **Verification API offline / HTTP 500:** `verification-status.php` network failure must return `reason: 'unreachable'` and block login (never silently default to allowed or leave a persisted session).
- **Mismatched `citizen_user_id` vs `email`:** `login.php` may return a different `citizen_user_id` than the verification record (observed live: `102` vs `1007`), so both `citizen_user_id` and `email` must be sent.
- **Stale unverified session in `SecureStore`:** `loadStoredSession()` must reject and delete any stored session without `isVerified === true`.
- **Bypass via `VerifyCitizenScreen` or direct `/(tabs)` navigation:** Back button, Pending/Under Review card, post-submit success screen, and `TabLayout` must never let an unverified non-guest user into `/(tabs)`.

---

### Task 1: Pure Citizen Login Verification Gate (`citizen-verification-gate.ts`)

**Files:**
- Create: `src/services/citizen-verification-gate.ts`
- Test: `tests/citizen-verification-gate.test.ts`

**Interfaces:**
- Produces:
  - `isApprovedCitizenVerificationStatus(status?: string | null): boolean`
  - `export type CitizenLoginVerificationResult = { allowed: true; verificationStatus: string; citizenIdNumber?: string; data?: any } | { allowed: false; reason: 'unverified' | 'unreachable'; verificationStatus?: string; message: string; data?: any }`
  - `checkCitizenLoginVerification(params: { citizenUserId?: number | null; email?: string | null; token?: string | null; baseUrl?: string; fetchFn?: typeof fetch }): Promise<CitizenLoginVerificationResult>`

- [ ] **Step 1: Write failing tests in `tests/citizen-verification-gate.test.ts`**

Test cases:
1. Returns `{ allowed: true, verificationStatus: 'Approved', citizenIdNumber: 'CAL-2026-000007' }` when API returns `200` with `is_verified: true` and passes both `citizen_user_id` and `email` query params + `Authorization: Bearer <token>`.
2. Returns `{ allowed: true }` when `verification_status` is `'Approved'` or `'Ready for Release'` even if `is_verified` is omitted.
3. Returns `{ allowed: false, reason: 'unverified', verificationStatus: 'Not_Submitted' }` when API returns `200` with `is_verified: false` and `verification_status: 'Not_Submitted'`.
4. Returns `{ allowed: false, reason: 'unverified', verificationStatus: 'Pending' }` when status is `'Pending'` or `'Under_Review'` or `'Rejected'`.
5. Returns `{ allowed: false, reason: 'unreachable' }` (fail closed) when HTTP status is `500`, when `fetchFn` rejects with a network error, when JSON is malformed, or when neither `citizenUserId` nor `email` is provided.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx -y tsx --test tests/citizen-verification-gate.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/services/citizen-verification-gate.ts`**

Implement `isApprovedCitizenVerificationStatus` and `checkCitizenLoginVerification` using `resolveCitizenApiBaseUrl()` fallback (`process.env.EXPO_PUBLIC_CITIZEN_API_URL || process.env.EXPO_PUBLIC_API_BASE_URL || 'https://api-citizen.civentral.tech/api/citizen'`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx -y tsx --test tests/citizen-verification-gate.test.ts`
Expected: PASS (all 5 tests).

---

### Task 2: Verification-Only vs. Verified Session State (`auth-session-state.ts` + `auth-service.ts`)

**Files:**
- Create: `src/services/auth-session-state.ts`
- Modify: `src/services/auth-service.ts`
- Test: `tests/auth-session-state.test.ts`

**Interfaces:**
- Produces (`src/services/auth-session-state.ts`):
  - `export interface SessionStorageAdapter { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; deleteItem(key: string): Promise<void>; }`
  - `createAuthSessionStore(storage: SessionStorageAdapter, options?: { storageKey?: string; onClear?: () => void })` returning methods:
    - `setPendingVerificationSession(data)` — stores credentials/token in memory only, `isVerified = false`, does NOT call `storage.setItem`.
    - `promoteToVerifiedSession(data?)` — sets `isVerified = true`, persists `{ ...session, isVerified: true }` to `storage.setItem`.
    - `setGuestMode(guest)` — resets `isVerified = false`, clears storage when `true`.
    - `clearCurrentUser()` — resets all fields including `isVerified = false`, deletes storage.
    - `loadStoredSession()` — restores session ONLY if `parsed.isVerified === true`; otherwise deletes storage and leaves unauthenticated.
    - `isGuestMode(): boolean`
    - `isCitizenVerified(): boolean`
    - `isPendingVerification(): boolean`
    - `canAccessTabs(): boolean` (`isGuestMode() || isCitizenVerified()`)
    - `getCurrentUser()` and `getAuthToken()`
- Produces (`src/services/auth-service.ts`):
  - Exposes `AuthService.setPendingVerificationSession`, `AuthService.promoteToVerifiedSession`, `AuthService.isCitizenVerified`, `AuthService.isPendingVerification`, `AuthService.canAccessTabs`.
  - `AuthService.login()` and `AuthService.verifyOtp()` store the returned credentials via `setPendingVerificationSession(...)` (not persisted until promoted after verification gate passes).

- [ ] **Step 1: Write failing tests in `tests/auth-session-state.test.ts`**

Test cases:
1. `setPendingVerificationSession` keeps token and user in memory, `isPendingVerification() === true`, `isCitizenVerified() === false`, `canAccessTabs() === false`, and does NOT write to storage.
2. `promoteToVerifiedSession` sets `isCitizenVerified() === true`, `canAccessTabs() === true`, and persists `isVerified: true` to storage.
3. `loadStoredSession` restores a stored session when `isVerified === true`.
4. `loadStoredSession` rejects and deletes a legacy/unverified stored session (`isVerified` missing or `false`) and leaves `canAccessTabs() === false` (unauthenticated, not verified).
5. `setGuestMode(true)` clears any pending verification token/user and allows `canAccessTabs() === true` as guest (`isGuestMode() === true`, `isCitizenVerified() === false`).
6. `clearCurrentUser()` clears token, user, `isVerified`, and calls `storage.deleteItem`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx -y tsx --test tests/auth-session-state.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/services/auth-session-state.ts` and wire `src/services/auth-service.ts`**

Delegate `AuthService` state methods to `createAuthSessionStore` backed by `SecureStore`. Update `AuthService.login()`, `AuthService.register()`, and `AuthService.verifyOtp()` to call `setPendingVerificationSession(...)` instead of persisting unverified sessions.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx -y tsx --test tests/auth-session-state.test.ts`
Expected: PASS (all 6 tests).

---

### Task 3: Verification Required Gate Modal & Auth Screens (`LoginScreen`, `VerifyEmailScreen`, `VerifyPhoneScreen`)

**Files:**
- Create: `src/features/auth/components/VerificationRequiredModal.tsx`
- Modify: `src/features/auth/screens/LoginScreen.tsx`
- Modify: `src/features/auth/screens/VerifyEmailScreen.tsx`
- Modify: `src/features/auth/screens/VerifyPhoneScreen.tsx`

**Interfaces:**
- Consumes: `checkCitizenLoginVerification` (Task 1), `AuthService.promoteToVerifiedSession`, `AuthService.setGuestMode`, `AuthService.clearCurrentUser` (Task 2).
- Produces: `VerificationRequiredModal` props `{ visible, reason: 'unverified' | 'unreachable', verificationStatus?, message, onVerifyNow, onRetry?, onContinueAsGuest, onBackToLogin }`.

- [ ] **Step 1: Create `src/features/auth/components/VerificationRequiredModal.tsx`**

Clean modal displaying:
- Shield/alert badge and status pill (`Not Submitted`, `Pending Review`, `Under Review`, `Returned for Correction`, `Rejected`, or `Verification Service Unavailable`).
- Plain explanation that citizen verification is required before logging in.
- Primary button: **Verify Account Now** (or **View Verification Status** for `Pending`/`Under_Review`, or **Try Again** for `unreachable`).
- Secondary button: **Continue as Guest**.
- Tertiary link: **Back to Login**.

- [ ] **Step 2: Wire `LoginScreen.tsx`, `VerifyEmailScreen.tsx`, and `VerifyPhoneScreen.tsx`**

After `AuthService.login()` or `AuthService.verifyOtp()` succeeds:
- Call `checkCitizenLoginVerification({ citizenUserId, email, token })`.
- If `allowed === true`: `await AuthService.promoteToVerifiedSession({ email, citizen_user_id, user, token })` → redirect to `/(tabs)`.
- If `allowed === false`:
  - If `reason === 'unreachable'`: call `AuthService.clearCurrentUser()`.
  - Open `VerificationRequiredModal` with:
    - `onVerifyNow`: `router.replace('/(auth)/verify-citizen' as any)`
    - `onContinueAsGuest`: `AuthService.setGuestMode(true); router.replace({ pathname: '/(tabs)', params: { isGuest: 'true' } } as any)`
    - `onBackToLogin`: `AuthService.clearCurrentUser();` close modal (and on OTP screens, `router.replace('/(auth)' as any)`).

---

### Task 4: Lock Down `VerifyCitizenScreen` Exit Paths & `app/(tabs)/_layout.tsx` Route Guard

**Files:**
- Modify: `src/features/identity/screens/VerifyCitizenScreen.tsx`
- Modify: `src/features/identity/verification/VerificationStatusGuards.tsx`
- Modify: `src/features/identity/verification/VerificationSuccessStep.tsx`
- Modify: `src/features/identity/verification/useCitizenVerificationWizard.ts`
- Modify: `app/(tabs)/_layout.tsx`
- Test: `tests/verification-gate-wiring.test.ts`

**Interfaces:**
- Consumes: `AuthService.isCitizenVerified`, `AuthService.promoteToVerifiedSession`, `AuthService.clearCurrentUser`, `AuthService.setGuestMode`, `AuthService.canAccessTabs` (Task 2).

- [ ] **Step 1: Write failing structural/behavior regression test in `tests/verification-gate-wiring.test.ts`**

Assert that:
1. `LoginScreen.tsx`, `VerifyEmailScreen.tsx`, and `VerifyPhoneScreen.tsx` all import and invoke `checkCitizenLoginVerification` and `promoteToVerifiedSession`.
2. `app/(tabs)/_layout.tsx` guards tabs using `AuthService.canAccessTabs()` and redirects to `/(auth)`.
3. `VerifyCitizenScreen.tsx` header back button and post-submit handler do not unconditionally navigate unverified users to `/(tabs)`.
4. `VerificationStatusGuards.tsx` Pending/Under Review card offers Return to Login (`AuthService.clearCurrentUser()` → `/(auth)`) and Continue as Guest instead of bypassing to `/(tabs)` as a signed-in user.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx -y tsx --test tests/verification-gate-wiring.test.ts`
Expected: FAIL.

- [ ] **Step 3: Update `VerifyCitizenScreen.tsx`, `VerificationStatusGuards.tsx`, `VerificationSuccessStep.tsx`, `useCitizenVerificationWizard.ts`, and `app/(tabs)/_layout.tsx`**

- `VerifyCitizenScreen.tsx`: header back button checks `AuthService.isCitizenVerified()` — if verified, `router.replace('/(tabs)')`; otherwise `AuthService.clearCurrentUser()` and `router.replace('/(auth)')`. Pass `onReturnToLogin` and `onContinueAsGuest` to `VerificationSuccessStep` and `VerificationStatusGuards`.
- `VerificationSuccessStep.tsx`: when `!AuthService.isCitizenVerified()`, primary button says **Return to Login** (clears temporary session → `/(auth)`) with secondary **Continue as Guest**.
- `VerificationStatusGuards.tsx`: in `Pending` / `Under_Review` guard, when `!AuthService.isCitizenVerified()`, replace "Back to Dashboard" with **Return to Login** + **Continue as Guest**.
- `useCitizenVerificationWizard.ts`: when `loadCitizenData` receives an approved status from `CitizenVerificationService.getVerificationStatus`, call `AuthService.promoteToVerifiedSession()` so the Approved guard's "Back to Dashboard" works immediately.
- `app/(tabs)/_layout.tsx`: if `!AuthService.canAccessTabs()`, clear current user and return `<Redirect href={'/(auth)' as any} />`.

- [ ] **Step 4: Run full test suite & TypeScript typecheck**

Run:
1. `npx -y tsx --test tests/*.test.ts`
2. `npx tsc --noEmit`

Expected: All unit tests PASS (existing 24 + new tests) and `tsc --noEmit` exits cleanly with 0 errors.
