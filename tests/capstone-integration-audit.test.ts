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
const CAPSTONE_ROOT = '/opt/lampp/htdocs/capstone';
const TEST_SECRET = 'audit-secret-key-for-tdd';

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
// 1. APPOINTMENTS & DOCTORS (LIVE SCHEMA MISMATCH + PREFERRED DOCTOR)
// ---------------------------------------------------------------------------

test('AUDIT [Appointments/Doctors]: index.ts queries real employees.full_name column (not missing first_name/last_name)', () => {
  const indexSrc = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/citizen-health/index.ts'),
    'utf8'
  );
  assert.match(
    indexSrc,
    /select=id,full_name/,
    'employees table has full_name (NOT first_name/last_name/title); querying first_name returns HTTP 400 and empties doctors[]'
  );
  assert.doesNotMatch(
    indexSrc,
    /employees[\s\S]{0,120}first_name/,
    'employees query must not reference nonexistent column first_name'
  );
});

test('AUDIT [Appointments/Doctors]: GET /public-data maps real employees.full_name rows into doctors[]', async () => {
  const repo = makeStubRepo({
    async listPublicData() {
      return {
        // Exact shape returned by live Supabase `employees` table
        employees: [
          { id: 3, full_name: 'Juan Dela Cruz', role: 'Medical Practitioner', department: 'Health Center', status: 'Active' },
          { id: 4, full_name: 'Ana Reyes', role: 'Medical Practitioner', department: 'Health Center', status: 'Active' },
        ],
        surveillanceCases: [],
        announcements: [],
      };
    },
  });

  const req = new Request('https://example.test/citizen-health/public-data', { method: 'GET' });
  const res = await handleCitizenHealthRequest(req, {
    fetchFn: fetch,
    repo,
    civentralApiBaseUrl: 'https://civentral.test/api/citizen',
    civentralCitizenApiUrl: 'https://api-citizen.civentral.test/api/citizen',
    signingSecret: TEST_SECRET,
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.doctors.length, 2, 'Live employees rows with full_name should populate doctors[]');
  assert.equal(body.doctors[0].name, 'Juan Dela Cruz');
});

test('AUDIT [Appointments]: POST /records honors citizen-selected preferred employeeId instead of always default staff', async () => {
  let insertedEmployeeId: number | null = null;
  const repo = makeStubRepo({
    async createAppointment(row) {
      insertedEmployeeId = row.employee_id;
      return { id: 10, ...row };
    },
  });

  const headers = await makeAuthHeader();
  const req = new Request('https://example.test/citizen-health/records', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'APPOINTMENT',
      title: 'General Checkup',
      employeeId: 21,
      certificateDate: '2026-12-20',
      appointmentTime: '10:00',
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
  assert.equal(insertedEmployeeId, 21, 'Appointment should assign the selected doctor employeeId=21, not fallback default 3');
});

// ---------------------------------------------------------------------------
// 2. SANITATION PERMITS (TREASURY ORDER OF PAYMENT + NO STATIC FEE + CAPSTONE BADGE)
// ---------------------------------------------------------------------------

test('AUDIT [Sanitation Permits]: GET /records surfaces Treasury Order of Payment / OR# on permit records', async () => {
  const repo = makeStubRepo({
    async listOwnedRecords() {
      return {
        appointments: [],
        permits: [
          {
            id: 5,
            permit_id: 'PRM-2026-005',
            business_name: 'Tindahan ni Maria',
            business_type: 'Food Establishment',
            address: 'Brgy 171',
            fee: 500,
            paid: true,
            payment_reference: 'OR-998877',
            status: 'approved',
            created_at: '2026-12-16T08:00:00Z',
          },
        ],
        serviceRequests: [],
        wastewaterInvoices: [],
        immunizations: [],
        reports: [],
      };
    },
  });

  const headers = await makeAuthHeader();
  const req = new Request('https://example.test/citizen-health/records', {
    method: 'GET',
    headers,
  });
  const res = await handleCitizenHealthRequest(req, {
    fetchFn: fetch,
    repo,
    civentralApiBaseUrl: 'https://civentral.test/api/citizen',
    civentralCitizenApiUrl: 'https://api-citizen.civentral.test/api/citizen',
    signingSecret: TEST_SECRET,
  });
  const body = await res.json();
  const permit = body.records.find((r: any) => r.id === 'PRM-2026-005');
  assert.ok(permit);
  assert.match(
    permit.certificateHint,
    /OR-998877|Treasury/i,
    'Permit certificateHint should surface City Treasury payment status / OR# just like Wastewater'
  );
});

test('AUDIT [Sanitation Permits]: ApplySanitationPermitModal does not hardcode static ₱500.00 fee or fake in-app paymentMethod', () => {
  const modalSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/services/components/HealthServiceModals.tsx'),
    'utf8'
  );
  assert.doesNotMatch(
    modalSrc,
    /fee:\s*['"]₱500\.00['"]/,
    'Permit submission must not hardcode static ₱500.00 fee'
  );
  assert.doesNotMatch(
    modalSrc,
    /paymentMethod/,
    'Payments are handled externally by City Treasury (revenue.civentral.tech), not in-app paymentMethod'
  );
});

test('AUDIT [Capstone Permits]: PermitController.php wires CitizenOwnershipHelper for verified badge & ownership guard', () => {
  const ctrlSrc = fs.readFileSync(
    path.join(CAPSTONE_ROOT, 'app/Controllers/PermitController.php'),
    'utf8'
  );
  assert.match(
    ctrlSrc,
    /CitizenOwnershipHelper/,
    'Capstone PermitController should use CitizenOwnershipHelper so staff see Verified Citizen badge and cannot overwrite citizen_user_id'
  );
});

// ---------------------------------------------------------------------------
// 3. WASTEWATER SERVICES (DISPATCH SCHEDULE + CAPSTONE BADGE)
// ---------------------------------------------------------------------------

test('AUDIT [Capstone Wastewater]: ServiceRequestController.php wires CitizenOwnershipHelper for verified badge', () => {
  const ctrlSrc = fs.readFileSync(
    path.join(CAPSTONE_ROOT, 'app/Controllers/ServiceRequestController.php'),
    'utf8'
  );
  assert.match(
    ctrlSrc,
    /CitizenOwnershipHelper/,
    'Capstone ServiceRequestController should use CitizenOwnershipHelper so staff see Verified Citizen badge on citizen wastewater requests'
  );
});

test('AUDIT [Wastewater]: index.ts listOwnedRecords joins maintenance_records for staff dispatch schedule', () => {
  const indexSrc = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/citizen-health/index.ts'),
    'utf8'
  );
  assert.match(
    indexSrc,
    /maintenance_records/,
    'listOwnedRecords should join maintenance_records so citizens see scheduled_date/technician assigned by Capstone staff'
  );
});

// ---------------------------------------------------------------------------
// 4. COMMUNITY HEALTH REPORTS (REAL GPS + BARANGAY FIELD)
// ---------------------------------------------------------------------------

test('AUDIT [Health Reports]: ReportHealthIssueScreen does not use stubbed GPS placeholder string', () => {
  const reportSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/services/ReportHealthIssueScreen.tsx'),
    'utf8'
  );
  assert.doesNotMatch(
    reportSrc,
    /setIncidentLocation\(['"]Current device location['"]\)/,
    'handleUseGps() must read real device coordinates / barangay instead of hardcoded string "Current device location"'
  );
});

test('AUDIT [Health Reports]: POST /records (FILED REPORT) respects explicit barangay field from citizen report', async () => {
  let savedBarangay = '';
  const repo = makeStubRepo({
    async createFiledReport(row) {
      savedBarangay = row.barangay;
      return { id: 1, ...row };
    },
  });

  const headers = await makeAuthHeader();
  const req = new Request('https://example.test/citizen-health/records', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'FILED REPORT',
      title: 'Dengue Mosquito Breeding Site',
      description: 'Stagnant canal behind market',
      address: 'Near Grace Park Market',
      barangay: 'Barangay 56',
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
  assert.equal(
    savedBarangay,
    'Barangay 56',
    'Filed report should save the incident barangay (Barangay 56) so it pins accurately on Capstone map, not always citizen home barangay (Barangay 171)'
  );
});

// ---------------------------------------------------------------------------
// 5. IMMUNIZATION PARITY (GET /records vs GET /wellness)
// ---------------------------------------------------------------------------

test('AUDIT [Immunization]: index.ts listOwnedRecords queries adult patient_id immunizations as well as child_id', () => {
  const indexSrc = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/citizen-health/index.ts'),
    'utf8'
  );
  // Extract listOwnedRecords block
  const match = indexSrc.match(/async listOwnedRecords[\s\S]*?async listOwnedWellness/);
  assert.ok(match, 'listOwnedRecords method should exist');
  assert.match(
    match[0],
    /patient_id=in\./,
    'listOwnedRecords should also query immunizations by patient_id so Profile & Tracker history include adult vaccinations'
  );
});

// ---------------------------------------------------------------------------
// 6. WASTEWATER DISPATCH SCHEDULE MERGE (MAINTENANCE_RECORDS)
// ---------------------------------------------------------------------------

test('AUDIT [Wastewater]: GET /records merges maintenance_records scheduled_date and technician into record', async () => {
  const repo = makeStubRepo({
    async listOwnedRecords() {
      return {
        appointments: [],
        permits: [],
        serviceRequests: [
          {
            id: 9,
            request_id: 'WSR-2026-009',
            service_type: 'desludging',
            address: '123 Mabini St, Caloocan',
            preferred_date: '2026-12-20',
            status: 'scheduled',
            created_at: '2026-12-16T08:00:00Z',
          },
        ],
        wastewaterInvoices: [
          {
            invoice_id: 'INV-2026-009',
            service_request_id: 'WSR-2026-009',
            service_type: 'Septic Tank Desludging (Residential)',
            total_amount: 1590,
            status: 'paid',
            or_number: 'OR-554433',
          },
        ],
        maintenanceRecords: [
          {
            service_id: 'WSR-2026-009',
            scheduled_date: '2026-12-22',
            scheduled_time: '08:30:00',
            technician: 'Ramon Flores',
            status: 'scheduled',
          },
        ],
        immunizations: [],
        reports: [],
      };
    },
  });

  const headers = await makeAuthHeader();
  const req = new Request('https://example.test/citizen-health/records', {
    method: 'GET',
    headers,
  });
  const res = await handleCitizenHealthRequest(req, {
    fetchFn: fetch,
    repo,
    civentralApiBaseUrl: 'https://civentral.test/api/citizen',
    civentralCitizenApiUrl: 'https://api-citizen.civentral.test/api/citizen',
    signingSecret: TEST_SECRET,
  });
  const body = await res.json();
  const wsr = body.records.find((r: any) => r.id === 'WSR-2026-009');
  assert.ok(wsr);
  assert.equal(wsr.certificateDateLabel, 'Scheduled Dispatch');
  assert.equal(wsr.certificateDate, '2026-12-22 08:30');
  assert.match(wsr.certificateHint, /Ramon Flores/);
  assert.match(wsr.certificateHint, /OR-554433/);
});
