# Citizen Login Verification Gate Design

**Date:** 2026-12-16  
**Repo:** `CitizenApp-HealthSanitation` (Expo React Native)  
**Target Scope:** Mobile app authentication & verification entry flow (no changes to `/opt/lampp/htdocs/capstone` in this phase)

---

## 1. Intent & Why

Currently, any user with valid CIVentral login credentials (`login.php` or OTP verification) is immediately routed into `/(tabs)` even if their citizen identity has not been verified (`Not_Submitted`, `Pending`, `Under_Review`, `Returned_For_Correction`, or `Rejected`). Likewise, `VerifyCitizenScreen` currently sends unverified or pending users back to `/(tabs)` via its header back button, status guard, and post-submission button.

This change enforces a strict **verified-citizen-only login gate**:
- Only citizens whose Citizen API verification status is **Approved** (`is_verified === true` or approved lifecycle status) can enter the authenticated app (`/(tabs)`).
- Unverified users with valid credentials are **blocked from entering `/(tabs)` as a signed-in user** and instead offered two paths:
  1. **Verify Account Now** (`/(auth)/verify-citizen` — ID + selfie photo verification), or
  2. **Continue as Guest** (clears credentials, enters `/(tabs)` in Guest Mode).
- After submitting verification (or when leaving the verification screen while still unverified/pending), the temporary session is cleared and the user is returned to **Login** (`/(auth)`). Once approved in the Citizen API, logging in admits them straight into `/(tabs)`.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
1. Check Citizen API verification status (`GET /verification-status.php?citizen_user_id=...&email=...`) immediately after password login (`LoginScreen`) and OTP verification (`VerifyEmailScreen`, `VerifyPhoneScreen`) before allowing entry to `/(tabs)`.
2. Separate **full verified session** (persisted to `SecureStore`, allowed in `/(tabs)`) from **verification-only session** (in-memory only so `verify-citizen.php` can upload ID/selfie photos with the citizen's Bearer token, never persisted, never allowed in `/(tabs)`).
3. Present a clear unverified gate when login succeeds for an unverified user, offering **Verify Account Now** and **Continue as Guest** (plus **Back to Login**).
4. Update `VerifyCitizenScreen`, `VerificationStatusGuards`, and `VerificationSuccessStep` so unverified/pending users return to **Login** (clearing the temporary session) or switch to **Guest Mode**, never to `/(tabs)` as a logged-in user.
5. Add a defensive route guard in `app/(tabs)/_layout.tsx` so an unverified non-guest session can never enter `/(tabs)` (e.g., via deep link or stale session).
6. Fail closed: if `verification-status.php` is unreachable or returns an error during login, deny entry to `/(tabs)` and let the user retry or continue as Guest.

### Non-Goals
- Modifying `/opt/lampp/htdocs/capstone` staff portal or building a Supabase-hosted citizen verification approval queue (deferred to a separate phase).
- Changing how `verify-citizen.php` collects personal info, ID photos, or liveness selfies.
- Removing Guest Mode from `AuthEntryScreen`.

### Anti-Goals
- **Never** persist an unverified session to `SecureStore` as a logged-in session.
- **Never** fail open when the Citizen Verification API is unreachable or returns malformed data.
- **Never** allow `VerifyCitizenScreen` back/return buttons to bypass the login gate into `/(tabs)` while unverified.

---

## 3. Constraints Discovered (Verified Against Live Citizen API)

Tested live with verified account `suzzyjoshh@gmail.com`:
1. **`POST https://civentral.tech/api/citizen/login.php`** returns `HTTP 200` with `user.citizen_user_id: 102`, `user.email`, and `session.refresh_token` — it does **not** return `is_verified` or `verification_status`. Therefore, a follow-up call to `verification-status.php` is mandatory.
2. **`GET https://api-citizen.civentral.tech/api/citizen/verification-status.php?citizen_user_id=102&email=suzzyjoshh@gmail.com`** returns `HTTP 200` with `status: "success"`, `is_verified: true`, `verification_status: "Approved"`, `citizen_id_number: "CAL-2026-000007"`, and `data.citizen_user_id: 1007`.
   - Always send **both** `citizen_user_id` and `email` (when available) so accounts whose verification record is matched by email resolve reliably.
3. **`POST /verify-citizen.php`** requires the user's `citizen_user_id` and `Authorization: Bearer <token>` header to submit ID/selfie photos. That is why an unverified user choosing "Verify Account Now" needs a temporary in-memory session while on `/(auth)/verify-citizen`, which is cleared as soon as they return to Login or switch to Guest.
4. **Current `CitizenVerificationService.getVerificationStatus()` returns `status: 'success'` even on network failure** (`lines 283-298` of `src/services/citizenVerificationService.ts`). For the login gate, we must distinguish **"confirmed unverified"** from **"unable to reach verification service"** (`status: 'error'` or an explicit `reachable: false` / strict helper) so the UI can show the right message and fail closed.

---

## 4. Approaches Considered

| Approach | How It Works | Trade-offs | Decision |
|---|---|---|---|
| **A. Post-Login Verification Gate + Verification-Only Session** | Authenticate via `login.php` / `verify-otp.php`, then immediately check `verification-status.php`. Persist session and enter `/(tabs)` only if `is_verified === true` / approved. Otherwise hold token in memory only for `/(auth)/verify-citizen`, show a gate (**Verify Account Now** / **Continue as Guest**), and clear the temporary session whenever returning to Login. Add a route guard in `app/(tabs)/_layout.tsx`. | Touches `AuthService`, `CitizenVerificationService`, login/OTP screens, `VerifyCitizenScreen`, and `TabLayout`, but cleanly supports both strict blocking and in-app ID/photo verification. | **Selected** |
| **B. Hard Block at Login (No in-app verification flow)** | Check verification after login; if unverified, immediately clear session and only allow retry or Guest Mode. | Simpler, zero temporary session state, but prevents users from submitting ID/photo verification in the app. | Not chosen |
| **C. Pre-Password Check on `AuthEntryScreen`** | Call `verification-status.php?email=...` before asking for password and block unverified emails upfront. | Cannot submit ID/photo verification in-app without a token, and leaks verification status for arbitrary email addresses before authentication. | Not chosen |

---

## 5. Detailed Design

### 5.1 Verification Helper & Fail-Closed Status Check
- Add a focused, pure helper module (e.g., `src/services/citizen-verification-gate.ts`) used by `LoginScreen`, `VerifyEmailScreen`, `VerifyPhoneScreen`, and `AuthService`:
  - `checkCitizenLoginVerification(params: { citizenUserId?: number | null; email?: string | null; token?: string | null })`
  - Calls `GET ${CITIZEN_API_BASE_URL}/verification-status.php` with both `citizen_user_id` and `email` query params + Bearer token.
  - Returns a discriminated result:
    - `{ allowed: true, verificationStatus: string, citizenIdNumber?: string, data?: any }` when `res.ok` and (`json.is_verified === true` or `isApprovedVerificationStatus(json.verification_status)`).
    - `{ allowed: false, reason: 'unverified', verificationStatus: CitizenVerificationStatusType, message: string, data?: any }` when `res.ok` and not approved.
    - `{ allowed: false, reason: 'unreachable', message: string }` on network error, non-OK HTTP status, or malformed JSON (**fail closed**).

### 5.2 Session State Separation in `AuthService` (`src/services/auth-service.ts`)
- Add `private static isVerified: boolean = false;` and `private static isVerificationOnlySession: boolean = false;`.
- Update `setCurrentUser(...)` to accept optional `isVerified?: boolean` and `persist?: boolean` (defaults: `isVerified = false`, `persist = true` only when `isVerified` is explicitly `true`, or add explicit `setPendingVerificationSession(...)` and `promoteToVerifiedSession(...)` methods — **builder's call**, keeping existing callers safe).
- Add `AuthService.isCitizenVerified(): boolean` (returns `this.isVerified && !this.isGuestMode()`).
- In `loadStoredSession()`: only restore a session into an active verified state if `session.isVerified === true`; otherwise clear the stale/unverified stored session so users must re-authenticate and pass the verification check.
- In `clearCurrentUser()` and `setGuestMode(true)`: reset `isVerified = false` and `isVerificationOnlySession = false`.

### 5.3 Login & OTP Screens (`LoginScreen.tsx`, `VerifyEmailScreen.tsx`, `VerifyPhoneScreen.tsx`)
- In `AuthService.login()` and `AuthService.verifyOtp()`: do not mark `isVerified = true` or persist to `SecureStore` until the verification gate passes.
- Right after `AuthService.login()` (and `verifyOtp()` for registration/login OTP) succeeds:
  1. Run `checkCitizenLoginVerification({ citizenUserId, email, token })`.
  2. **If `allowed === true`:** mark session verified + persist to `SecureStore` → redirect to `/(tabs)`.
  3. **If `allowed === false && reason === 'unverified'`:** keep the temporary in-memory verification-only session and present a clear **Verification Required** modal/prompt showing their current status (e.g., `Not Submitted`, `Pending Review`, `Returned for Correction`, `Rejected`) with actions:
     - **Verify Account Now** (or **View Verification Status** if `Pending`/`Under_Review`) → `router.replace('/(auth)/verify-citizen')`
     - **Continue as Guest** → `AuthService.setGuestMode(true)` → `router.replace({ pathname: '/(tabs)', params: { isGuest: 'true' } })`
     - **Back to Login** → `AuthService.clearCurrentUser()` → close modal / stay on login.
  4. **If `allowed === false && reason === 'unreachable'`:** `AuthService.clearCurrentUser()`, show an error message explaining we couldn't confirm verification status right now, with **Retry** or **Continue as Guest**.

### 5.4 Verification Screen Exit Behavior (`VerifyCitizenScreen.tsx`, `VerificationStatusGuards.tsx`, `VerificationSuccessStep.tsx`)
- When `!AuthService.isCitizenVerified()`:
  - **Header Back button** on `VerifyCitizenScreen`: calls `AuthService.clearCurrentUser()` and `router.replace('/(auth)')` (Login), NOT `/(tabs)`.
  - **`VerificationStatusGuards` (`Pending` / `Under_Review`):** replace "Back to Dashboard" with **Return to Login** (clears session → `/(auth)`) plus a secondary **Continue as Guest** button (`AuthService.setGuestMode(true)` → `/(tabs)`). If the user taps **Refresh Application Status** and the API now returns `Approved`, promote the session to verified + persist it, and allow entering `/(tabs)`.
  - **`VerificationSuccessStep` (just submitted ID + selfie):** replace "Return to Dashboard" with **Return to Login** (clears temporary session → `/(auth)`) and an optional **Continue as Guest** button.

### 5.5 Defensive Tabs Route Guard (`app/(tabs)/_layout.tsx`)
- On mount / focus in `TabLayout`: if `!AuthService.isGuestMode() && !AuthService.isCitizenVerified()`, immediately call `AuthService.clearCurrentUser()` and `<Redirect href="/(auth)" />` (or `router.replace('/(auth)')`). Guest Mode (`AuthService.isGuestMode() === true`) continues to work normally.

---

## 6. What's Left to the Builder & Verification Plan

- Exact modal styling and copy for the unverified login prompt (matching existing `LoginScreen` / `VerifyCitizenScreen` design tokens).
- Unit tests (TDD) covering:
  - `checkCitizenLoginVerification`: `Approved` (`is_verified: true`) → `allowed: true`; `Not_Submitted` / `Pending` / `Under_Review` / `Rejected` → `allowed: false, reason: 'unverified'`; HTTP 500 / network error / invalid JSON → `allowed: false, reason: 'unreachable'` (fail closed); passes both `citizen_user_id` and `email` query params.
  - `AuthService` session separation: unverified/pending sessions are not persisted to `SecureStore`, `isCitizenVerified()` is `false` until promoted, `loadStoredSession()` rejects/clears unverified persisted sessions, and `setGuestMode(true)` / `clearCurrentUser()` clears temporary verification state.
- Manual end-to-end check with `suzzyjoshh@gmail.com` (verified → enters `/(tabs)`) and an unverified account (blocked → Verify Account Now / Continue as Guest → returns to Login after submitting).
