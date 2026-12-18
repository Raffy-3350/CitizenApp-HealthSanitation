import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CitizenHealthRepository,
  handleCitizenHealthRequest,
  VerifiedCitizenIdentity,
} from '../supabase/functions/citizen-health/logic.ts';
import { signCitizenHealthToken } from '../supabase/functions/citizen-health/token.ts';

const ROOT = path.resolve(__dirname, '..');
const TEST_SECRET = 'fr-nfr-compliance-secret';

const VERIFIED_CITIZEN: VerifiedCitizenIdentity = {
  citizen_user_id: 102,
  first_name: 'Joshua',
  last_name: 'Sierra',
  full_name: 'Joshua Sierra',
  email: 'suzzyjoshh@gmail.com',
  phone: '09171234567',
  address: '123 Mabini St, Caloocan',
  barangay: 'Barangay 171',
  birth_date: '1999-04-06',
  gender: 'Male',
  citizen_id_number: 'CAL-2026-000007',
};

async function makeAuthHeader() {
  const token = await signCitizenHealthToken(VERIFIED_CITIZEN, TEST_SECRET);
  return { 'x-citizen-token': token };
}

function makeStubRepo(overrides: Partial<CitizenHealthRepository> = {}): CitizenHealthRepository {
  return {
    async listOwnedRecords() {
      return {
        appointments: [],
        permits: [],
        serviceRequests: [],
        wastewaterInvoices: [],
        maintenanceRecords: [],
        immunizations: [],
        reports: [],
      };
    },
    async findOrCreatePatient() {
      return 77;
    },
    async findDefaultActiveEmployeeId() {
      return 3;
    },
    async createAppointment(row) {
      return { id: 1, ...row };
    },
    async createPermit(row) {
      return { id: 1, ...row };
    },
    async createServiceRequest(row) {
      return { id: 1, ...row };
    },
    async createWastewaterInvoice(row) {
      return { id: 1, ...row };
    },
    async createFiledReport(row) {
      return { id: 1, ...row };
    },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 1. FR: APPOINTMENT CLINIC HOURS VALIDATION (CAPSTONE AM 08:00-12:00 / PM 13:00-17:00)
// ---------------------------------------------------------------------------

test('FR [Clinic Hours]: POST /records (APPOINTMENT) rejects after-hours or lunch-break times with 422', async () => {
  const headers = await makeAuthHeader();
  for (const invalidTime of ['07:30', '12:30', '17:30', '22:00']) {
    const req = new Request('https://example.test/citizen-health/records', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'APPOINTMENT',
        title: 'General Consultation',
        certificateDate: '2026-12-21',
        appointmentTime: invalidTime,
      }),
    });
    const res = await handleCitizenHealthRequest(req, {
      fetchFn: fetch,
      repo: makeStubRepo(),
      civentralApiBaseUrl: 'https://civentral.test/api/citizen',
      civentralCitizenApiUrl: 'https://api-citizen.civentral.test/api/citizen',
      signingSecret: TEST_SECRET,
    });
    assert.equal(res.status, 422, `Time ${invalidTime} should be rejected with 422 OUTSIDE_CLINIC_HOURS`);
    const body = await res.json();
    assert.equal(body.code, 'OUTSIDE_CLINIC_HOURS');
  }
});

test('FR [Clinic Hours]: BookAppointmentModal validates clinic hours (AM 08:00-12:00 / PM 13:00-17:00) before submit', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/features/services/components/HealthServiceModals.tsx'),
    'utf8'
  );
  assert.match(
    src,
    /08:00|clinic hours/i,
    'BookAppointmentModal should validate clinic session hours and show a clear message'
  );
});

// ---------------------------------------------------------------------------
// 2. FR / NFR SECURITY: RA 10173 DPA CONSENT CAPTURE & CONSENT_LOGS RECORDING
// ---------------------------------------------------------------------------

test('FR/NFR [DPA Consent Backend]: POST /records records active RA 10173 consent in consent_logs when dpaConsentAccepted is true', async () => {
  const loggedConsents: any[] = [];
  const repo = makeStubRepo({
    async createConsentLog(row) {
      loggedConsents.push(row);
      return { id: 1, ...row };
    },
  });

  const headers = await makeAuthHeader();
  const req = new Request('https://example.test/citizen-health/records', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'SANITATION PERMIT',
      title: 'Aling Nena Eatery',
      address: 'Brgy 171, Caloocan',
      dpaConsentAccepted: true,
    }),
  });
  const res = await handleCitizenHealthRequest(req, {
    fetchFn: fetch,
    repo,
    civentralApiBaseUrl: 'https://civentral.test/api/citizen',
    civentralCitizenApiUrl: 'https://api-citizen.civentral.test/api/citizen',
    signingSecret: TEST_SECRET,
  });
  assert.equal(res.status, 201);
  assert.equal(loggedConsents.length, 1, 'Consent log should be written to consent_logs');
  assert.equal(loggedConsents[0].subject_id, 'PAT-CTZ-102');
  assert.equal(loggedConsents[0].consent_type, 'registration_terms_dpa');
  assert.equal(loggedConsents[0].status, 'active');
  assert.ok(
    typeof loggedConsents[0].ip_address === 'string' && loggedConsents[0].ip_address.length > 0,
    'consent_logs.ip_address has a NOT NULL constraint in Postgres and must always be populated'
  );
});

test('FR/NFR [DPA Consent UI]: DpaConsentCheckbox exists (unchecked by default) and is wired into all 4 service submission forms', () => {
  const compPath = path.join(ROOT, 'src/components/common/DpaConsentCheckbox.tsx');
  assert.ok(fs.existsSync(compPath), 'DpaConsentCheckbox.tsx component must exist');
  const compSrc = fs.readFileSync(compPath, 'utf8');
  assert.match(compSrc, /10173|Data Privacy Act/i, 'DPA checkbox must reference RA 10173');

  for (const rel of [
    'src/features/services/components/HealthServiceModals.tsx',
    'src/features/services/RequestWastewaterServiceScreen.tsx',
    'src/features/services/ReportHealthIssueScreen.tsx',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /DpaConsentCheckbox/, `${rel} must render DpaConsentCheckbox`);
    assert.match(src, /useState\(false\)/, `${rel} must initialize DPA consent as unchecked (false)`);
    assert.match(src, /dpaConsentAccepted:\s*true/, `${rel} must pass dpaConsentAccepted: true on submit`);
  }
});

// ---------------------------------------------------------------------------
// 3. NFR USABILITY (ISO 25010 B4/B7): POST-SUBMIT CONFIRMATION WITH REFERENCE CODE
// ---------------------------------------------------------------------------

test('NFR [Usability B4/B7]: All 4 service forms show a post-submit confirmation Alert with generated reference ID', () => {
  for (const rel of [
    'src/features/services/components/HealthServiceModals.tsx',
    'src/features/services/RequestWastewaterServiceScreen.tsx',
    'src/features/services/ReportHealthIssueScreen.tsx',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(
      src,
      /const created = await addHealthRecord\([\s\S]{0,600}Alert\.alert\(/,
      `${rel} must capture created record from addHealthRecord and display a confirmation Alert with reference ID`
    );
  }
});
