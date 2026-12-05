# Profile Redesign & Header Settings — Implementation Plan

**Branch:** `chore/upgrade-expo-sdk-58` | **Target:** CitizenApp-HealthSanitation | **Reference:** civentral-apps

---

## Phase 1 — Header & `/settings` Route
- **Replace HeaderBar notification bell with Settings gear** matching `civentral-apps/src/components/common/HeaderBar.tsx:52-68` (gear icon, `router.push("/settings")`, dark-mode colors).
- **Add `/settings` route** at `app/settings.tsx` (mirroring `civentral-apps/app/settings.tsx`) that loads a dedicated Settings screen.
- **Create `SettingsScreen`** by extracting the Settings tab content from `ProfileScreen.tsx` (lines 2184–2603) into a new screen at `src/features/settings/SettingsScreen.tsx`, using `ProfileSettingsTab` pattern from civentral-apps.
- **Move all Settings tab items** to new route: Dark Mode toggle, Biometric Sign-In, Change Password, City Push Notifications, Emergency SOS, City Hall Help Desk, Privacy Policy, Language (EN/TL), Version, Logout.
- **Update `app/(tabs)/_layout.tsx`** header to use Settings gear navigation (remove `onNotificationPress` bell handler).

---

## Phase 2 — Profile UI Redesign
- **Remove `Overview | Settings` tab toggle** from `ProfileScreen.tsx` (lines 1215–1306, 556).
- **Adopt civentral-apps clean Profile layout** (`civentral-apps/src/features/identity/ProfileScreen.tsx`):
  - Centered curved hero with overlapping avatar + status badge
  - Caloocan City branding (keep existing "Caloocan Government Services" subtitle)
  - Live `getVerificationStatus()` call (already present)
  - `<OfficialCitizenCard />` component (already present at line 2608)
  - `<CitizenQrModal />` (already present)
- **Preserve** `isCitizenApproved`, `effectiveCitizenIdNumber`, `verificationData`, `verifiedPhotoUrl` logic.

---

## Phase 3 — Align Health Sections
- **Keep `Family Members & Dependents`** (ProfileScreen.tsx lines 1555–1700) and **`My Health Records & Immunizations`** (lines 1704–1850) with all modals/handlers working.
- **Restyle both sections** to match civentral-apps card/spacing system (`styles.card`, `styles.sectionStack`, `styles.settingRow`, `styles.infoDivider`).
- **Ensure accordion expand/collapse** (`isFamilyExpanded`, `isHealthExpanded`), add/edit/delete modals, and health record detail modal remain functional.
- **Position above bottom tab bar** with proper `paddingBottom: Math.max(insets.bottom + 124, 136)`.

---

## Phase 4 — Verify
- **Run `tsc --noEmit`** — zero type errors.
- **Phone test checklist:**
  - [ ] Header gear icon opens `/settings` screen
  - [ ] `/settings` contains all 10 items (Dark Mode, Biometrics, Change Password, Push, SOS, Help Desk, Privacy Policy, Language, Version, Logout)
  - [ ] Profile screen: no Overview/Settings tabs; shows hero, citizen card, QR modal
  - [ ] Family Members accordion: expand, add, edit, delete work
  - [ ] Health Records accordion: expand, view detail, add work
  - [ ] Dark/Light mode toggles persist in both screens
  - [ ] Logout from both Profile and Settings returns to `/(auth)`
  - [ ] Caloocan City branding intact throughout


---

# Bottom Nav Bar Parity, Tab Swap & Tracker Alignment — Implementation Plan

**Branch:** `chore/upgrade-expo-sdk-58` | **Target:** CitizenApp-HealthSanitation | **Reference:** civentral-apps

---

## Target 5-Tab Order & Route Mapping
1. **Tab 1 (`index`)** — **Home** (`house.fill`) -> `HomeScreen`
2. **Tab 2 (`services`)** — **Services** (`square.grid.2x2.fill`) -> `ServicesCatalogScreen`
3. **Tab 3 (`records` or `maps` — Center Red Button)** — **Public Health Map** (`map`, raised `#DC2626` circular button matching `civentral-apps` center red button) -> renders Caloocan Public Health Map / Leaflet surveillance dots & Barangay Infection Clusters (`src/features/tracker/TrackerScreen.tsx`)
4. **Tab 4 (`tracker`)** — **Tracker** (`doc.text.fill`, `labels.tabTracker` / `Transaction` or `Tracker`) -> renders unified **Tracker / Transaction Results** (Health Transaction Results: Sanitation Permits, Appointments, Wastewater Services, Immunization Records, Filed Reports + QR certificates, aligned with `civentral-apps`'s Tracker card/header/search/filter structure)
5. **Tab 5 (`profile`)** — **Profile** (`person.crop.circle.fill`) -> `ProfileScreen`

*(Note: Keeping `records` as the hidden/center route or swapping `records.tsx` <-> `tracker.tsx` screen exports keeps Expo Router file routes clean while ensuring every `/(tabs)/tracker` link lands on Tracker / Transaction Results and the center red button opens the Public Health Map.)*

---

## Phase 1 — Nav Bar Design Parity (`CustomTabBar` & `StandaloneTabBar`)
- **`src/components/navigation/CustomTabBar.tsx`:**
  - Adopt `civentral-apps` docked bottom bar layout (`bottom: 0`, `borderTopLeftRadius: 24`, `borderTopRightRadius: 24`, `height: 60 + bottomInset`, `paddingBottom: bottomInset` via `useSafeAreaInsets()`), Light/Dark surface & border colors (`#1C2541` / `#3A506B`).
  - Replace the green `#4ADE80` center circle with `civentral-apps`'s raised red `#DC2626` circular button (`top: -28`, `width: 64`, `height: 64`, `borderRadius: 32`, `borderWidth: 3.5`, `shadowColor: '#DC2626'`, `map` icon, no label underneath) pointing to **Public Health Map**.
  - Set 4th tab (`tracker`) to `doc.text.fill` icon + `Tracker` label (with optional active-count badge styling from `civentral-apps`).
- **`src/components/navigation/StandaloneTabBar.tsx`:**
  - Mirror the exact same docked bar, center red Public Health Map button, and 4th `Tracker` tab (`/(tabs)/tracker`) so department layouts (`business`, `education`, `emergency`, `health`, `housing`) stay 100% consistent.
- **`app/(tabs)/_layout.tsx`:**
  - Update tab titles/order (`index`, `services`, center `records` -> `Public Health Map`, `tracker` -> `Tracker`, `profile`).

---

## Phase 2 — Swap Center & 4th Tab Screens + Align Tracker
- **Route Swap (`app/(tabs)/records.tsx` <-> `app/(tabs)/tracker.tsx`):**
  - Move the existing **Public Health Map** (`<TrackerScreen />` from `@/src/features/tracker`) to the center red tab (`app/(tabs)/records.tsx`, or rename/alias cleanly).
  - Move the **Transaction Results** screen (currently in `app/(tabs)/records.tsx`, 688 lines) into `app/(tabs)/tracker.tsx` (or `src/features/tracker/HealthTrackerScreen.tsx`) and align its header, search/filter pills, card elevation, and Light/Dark tokens with `civentral-apps/src/features/tracker/TrackerScreen.tsx`.
- **Preserve All Health Features Untouched:**
  - Keep all 15 Health Transaction Results categories (`Appointments`, `Sanitation Permits`, `Wastewater Services`, `Immunization Records`, `Filed Reports`) and QR Certificate modals 100% intact.
  - Keep Caloocan Public Health Map (Leaflet map, surveillance dots, Barangay Infection Clusters, filters) 100% intact.

---

## Phase 3 — Internal Links, Icons & Labels
- **Verify/Update All Internal Links:**
  - `HomeScreen.tsx` (`My Civic Activity` pillars, `View all >`, `My Activity` rows -> `/(tabs)/tracker` now correctly opens **Tracker / Transaction Results**).
  - `app/facilities/index.tsx:86` and `app/transport/index.tsx:86` (`/(tabs)/tracker` — verify whether they intend Tracker or Map).
  - `app/(tabs)/alerts.tsx` (`/(tabs)/alerts` hidden route remains intact).
- **`src/components/ui/icon-symbol.tsx` & `src/context/LanguageContext.tsx`:**
  - Verify `map`, `doc.text.fill`, `house.fill`, `square.grid.2x2.fill`, `person.crop.circle.fill` exist in `icon-symbol.tsx` (all 5 already present).
  - Add/update EN/TL tab labels (`tabTracker: "Tracker"` / `"Tagasubaybay"`, `tabMaps: "Health Map"` / `"Mapa"`) in `LanguageContext.tsx`.

---

## Phase 4 — Verify & Phone Test Checklist
- Run `npx tsc --noEmit` (0 errors).
- **Phone Test Checklist:**
  - [ ] Bottom bar matches `civentral-apps` docked rounded style with raised red `#DC2626` center button
  - [ ] Center red button opens **Public Health Map** (Leaflet surveillance dots & Barangay Infection Clusters)
  - [ ] 4th tab (**Tracker**) opens unified **Tracker / Transaction Results** with all Health categories & QR certificates
  - [ ] Home `My Civic Activity` pillars & `View all >` navigate to **Tracker**
  - [ ] `StandaloneTabBar` in `/health`, `/education`, `/business`, `/emergency`, `/housing` matches `CustomTabBar`
  - [ ] Dark/Light mode & safe-area bottom inset render cleanly without clipping
