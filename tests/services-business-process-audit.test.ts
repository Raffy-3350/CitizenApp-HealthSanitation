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
const TEST_SECRET = 'business-process-audit-secret';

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
// 1. CRITICAL: NO STATIC/MOCK DATA IN SERVICES SCREENS
// ---------------------------------------------------------------------------

test('PROCESS [Critical Static Data]: TrackRequestsScreen has no hardcoded Pedro fake records and uses live health records', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/features/services/TrackRequestsScreen.tsx'),
    'utf8'
  );
  assert.doesNotMatch(src, /Pedro's Fresh Eatery|SP-1042|WW-201/, 'TrackRequestsScreen must not ship hardcoded demo requests');
  assert.match(src, /useHealthRecordsState/, 'TrackRequestsScreen must read live records from useHealthRecordsState');
});

// ---------------------------------------------------------------------------
// 2. CRITICAL WRONG BUSINESS PROCESS: DETAILS SCREEN BILLING & VERIFICATION LABELS
// ---------------------------------------------------------------------------

test('PROCESS [Billing & Verification Integrity]: app/health/details.tsx does not stamp VERIFIED or "Fee Paid:" on unpaid/pending records', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app/health/details.tsx'), 'utf8');
  assert.doesNotMatch(
    src,
    /VERIFIED - \{record\.qrId\}/,
    'Pending/Rejected/Expired records must NOT display "VERIFIED - QR-..."'
  );
  assert.doesNotMatch(
    src,
    />Fee Paid:</,
    'Unpaid Orders of Payment must NOT be hardcoded as "Fee Paid:" — label must reflect paid vs Order of Payment amount'
  );
});

// ---------------------------------------------------------------------------
// 3. WRONG BUSINESS PROCESS: REQUIRED-FIELD VALIDATION ON FORMS
// ---------------------------------------------------------------------------

test('PROCESS [Sanitation Permit Validation]: ApplySanitationPermitModal validates required businessName, businessCategory, and businessAddress before submitting', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/features/services/components/HealthServiceModals.tsx'),
    'utf8'
  );
  const permitBlock = src.slice(src.indexOf('export function ApplySanitationPermitModal'));
  assert.match(
    permitBlock,
    /!businessName\.trim\(\)[\s\S]{0,120}!businessCategory[\s\S]{0,120}!businessAddress\.trim\(\)/,
    'ApplySanitationPermitModal must validate required fields marked with * before calling addHealthRecord'
  );
});

test('PROCESS [Wastewater Validation]: RequestWastewaterServiceScreen validates required serviceType, locationAddress, and scheduleDate before submitting', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/features/services/RequestWastewaterServiceScreen.tsx'),
    'utf8'
  );
  assert.match(
    src,
    /!serviceType[\s\S]{0,120}!locationAddress\.trim\(\)[\s\S]{0,120}!scheduleDate/,
    'RequestWastewaterServiceScreen must validate required fields marked with * before calling addHealthRecord'
  );
});

test('PROCESS [Health Report Validation]: ReportHealthIssueScreen validates required issueType, barangay, incidentLocation, and description before submitting', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/features/services/ReportHealthIssueScreen.tsx'),
    'utf8'
  );
  assert.match(
    src,
    /!issueType[\s\S]{0,120}!barangay[\s\S]{0,120}!incidentLocation\.trim\(\)[\s\S]{0,120}!description\.trim\(\)/,
    'ReportHealthIssueScreen must validate required fields marked with * before calling addHealthRecord'
  );
});

// ---------------------------------------------------------------------------
// 4. DROPPED CITIZEN DATA THAT NEVER REACHES CAPSTONE STAFF
// ---------------------------------------------------------------------------

test('PROCESS [Wastewater Data Loss]: POST /records (WASTEWATER SERVICE) saves preferred_time and explicit barangay for Capstone dispatch', async () => {
  let savedRow: Record<string, any> = {};
  const repo = makeStubRepo({
    async createServiceRequest(row) {
      savedRow = row;
      return { id: 12, ...row };
    },
  });

  const headers = await makeAuthHeader();
  const req = new Request('https://example.test/citizen-health/records', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'WASTEWATER SERVICE',
      title: 'Desludging (Residential)',
      certificateType: 'Desludging (Residential)',
      address: '45 Rizal Ave, Brgy 56',
      barangay: 'Barangay 56',
      certificateDate: '2026-12-28',
      appointmentTime: '10:30:00',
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
  assert.equal(savedRow.barangay, 'Barangay 56', 'Wastewater request should save the service barangay, not always citizen home barangay');
  assert.equal(savedRow.preferred_time, '10:30:00', 'Wastewater request should persist preferred_time selected by citizen');
});

test('PROCESS [Health Report Severity]: POST /records (FILED REPORT) maps Emergency urgency to High/Critical severity instead of hardcoded Moderate', async () => {
  let savedSeverity = '';
  const repo = makeStubRepo({
    async createFiledReport(row) {
      savedSeverity = String(row.severity || '');
      return { id: 15, ...row };
    },
  });

  const headers = await makeAuthHeader();
  const req = new Request('https://example.test/citizen-health/records', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: 'FILED REPORT',
      title: 'Dengue Symptoms',
      description: 'Multiple children with high fever and rash',
      address: 'Blk 4 Lot 2, Brgy 176',
      barangay: 'Barangay 176',
      severity: 'Emergency',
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
  assert.match(
    savedSeverity,
    /^(High|Critical)$/i,
    `Emergency report must map to High/Critical severity in Capstone surveillance_cases (got "${savedSeverity}")`
  );
});

test('PROCESS [Health Report Stub Buttons]: ReportHealthIssueScreen does not have fake Take Photo / Upload File stub handlers', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/features/services/ReportHealthIssueScreen.tsx'),
    'utf8'
  );
  assert.doesNotMatch(
    src,
    /setAttachment\(['"](Photo selected|File selected)['"]\)/,
    'Take Photo / Upload File buttons must not be fake text stubs'
  );
});

// ---------------------------------------------------------------------------
// 5. SERVICES CATALOG COMPLETENESS
// ---------------------------------------------------------------------------

test('PROCESS [Services Catalog]: ServicesCatalogScreen includes Immunization & Nutrition (/health/immunizations)', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'src/features/services/ServicesCatalogScreen.tsx'),
    'utf8'
  );
  assert.match(
    src,
    /\/health\/immunizations/,
    'Services tab must list Immunization & Nutrition Records alongside the other 4 Health & Sanitation services'
  );
});

// ---------------------------------------------------------------------------
// 6. CAPSTONE STAFF WEB CONNECTION GAPS
// ---------------------------------------------------------------------------

test('PROCESS [Capstone Wastewater Dispatch Link]: logic.ts matches maintenance_records even when Capstone uses SRV-* service_id and references WSR-* in notes', async () => {
  const repo = makeStubRepo({
    async listOwnedRecords() {
      return {
        appointments: [],
        permits: [],
        serviceRequests: [
          {
            id: 20,
            request_id: 'WSR-2026-020',
            service_type: 'desludging',
            address: '45 Rizal Ave',
            preferred_date: '2026-12-28',
            status: 'scheduled',
            created_at: '2026-12-18T08:00:00Z',
          },
        ],
        wastewaterInvoices: [],
        maintenanceRecords: [
          {
            // Exact format created by Capstone ServiceRequestController.php line 215 & 226
            service_id: 'SRV-261218-451',
            scheduled_date: '2026-12-29',
            scheduled_time: '09:00 AM',
            technician: 'Ramon Flores',
            status: 'scheduled',
            notes: 'Auto-created from Service Request WSR-2026-020',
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
  const wsr = body.records.find((r: any) => r.id === 'WSR-2026-020');
  assert.ok(wsr);
  assert.equal(
    wsr.certificateDateLabel,
    'Scheduled Dispatch',
    'Must match Capstone maintenance_records linked via notes ("Auto-created from Service Request WSR-...")'
  );
  assert.match(wsr.certificateHint, /Ramon Flores/);
});

test('PROCESS [Capstone Web Staff UI]: Sanitation Permits and Wastewater Service Requests web views render Verified Citizen badge', () => {
  const permitsView = fs.readFileSync(
    path.join(CAPSTONE_ROOT, 'modules/sanitation/permit_applications.php'),
    'utf8'
  );
  const wsrView = fs.readFileSync(
    path.join(CAPSTONE_ROOT, 'modules/services/service_requests.php'),
    'utf8'
  );
  assert.match(permitsView, /is_verified_citizen|Verified Citizen/, 'Capstone sanitation permits UI should display Verified Citizen badge');
  assert.match(wsrView, /is_verified_citizen|Verified Citizen/, 'Capstone wastewater service_requests UI should display Verified Citizen badge');
});
