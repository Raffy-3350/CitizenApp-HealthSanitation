import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CitizenHealthDeps,
  CitizenHealthRepository,
  handleCitizenHealthRequest,
  VerifiedCitizenIdentity,
} from '../supabase/functions/citizen-health/logic';

function createMockDeps(overrides: {
  profileResponse?: { ok: boolean; status: number; body: any };
  verificationResponse?: { ok: boolean; status: number; body: any };
  repo?: Partial<CitizenHealthRepository>;
} = {}): {
  deps: CitizenHealthDeps;
  calls: {
    listCitizenId?: number;
    created: Array<{ kind: string; citizenUserId: number; payload: any }>;
  };
} {
  const calls: {
    listCitizenId?: number;
    created: Array<{ kind: string; citizenUserId: number; payload: any }>;
  } = { created: [] };

  const profileRes = overrides.profileResponse ?? {
    ok: true,
    status: 200,
    body: {
      status: 'success',
      data: {
        citizen_user_id: 42,
        first_name: 'Maria',
        last_name: 'Santos',
        email: 'maria@example.com',
        mobile_number: '09171234567',
        address: '123 Rizal Ave, Caloocan',
        barangay: 'Barangay 171',
        birth_date: '1996-05-12',
        gender: 'Female',
      },
    },
  };

  const verificationRes = overrides.verificationResponse ?? {
    ok: true,
    status: 200,
    body: {
      status: 'success',
      is_verified: true,
      verification_status: 'Approved',
      citizen_id_number: 'CAL-2026-000042',
    },
  };

  const fetchFn: typeof fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/profile') || url.includes('get-profile.php')) {
      return new Response(JSON.stringify(profileRes.body), {
        status: profileRes.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('verification-status.php')) {
      return new Response(JSON.stringify(verificationRes.body), {
        status: verificationRes.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ status: 'error', message: 'Unexpected URL' }), {
      status: 404,
    });
  }) as typeof fetch;

  const repo: CitizenHealthRepository = {
    async listOwnedRecords(citizenUserId: number) {
      calls.listCitizenId = citizenUserId;
      return {
        appointments: [
          {
            id: 10,
            appointment_id: 'APT-1001',
            service_type: 'General Checkup',
            appointment_date: '2026-12-10',
            appointment_time: '09:00:00',
            status: 'approved',
            notes: 'Annual checkup',
            created_at: '2026-12-08T10:00:00Z',
          },
        ],
        permits: [
          {
            id: 20,
            permit_id: 'PRM-2001',
            business_name: 'Maria Eatery',
            business_type: 'Food Establishment',
            address: '123 Rizal Ave',
            fee: 1200,
            status: 'under_review',
            notes: 'Annual permit',
            created_at: '2026-12-08T09:00:00Z',
          },
        ],
        serviceRequests: [],
        immunizations: [],
        reports: [],
      };
    },
    async findOrCreatePatient(citizen: VerifiedCitizenIdentity) {
      calls.created.push({ kind: 'patient', citizenUserId: citizen.citizen_user_id, payload: citizen });
      return 501;
    },
    async findDefaultActiveEmployeeId() {
      return 7;
    },
    async createAppointment(row) {
      calls.created.push({ kind: 'appointment', citizenUserId: row.citizen_user_id, payload: row });
      return {
        id: 11,
        ...row,
        created_at: '2026-12-08T12:00:00Z',
      };
    },
    async createPermit(row) {
      calls.created.push({ kind: 'permit', citizenUserId: row.citizen_user_id, payload: row });
      return {
        id: 21,
        ...row,
        created_at: '2026-12-08T12:00:00Z',
      };
    },
    async createServiceRequest(row) {
      calls.created.push({ kind: 'service_request', citizenUserId: row.citizen_user_id, payload: row });
      return {
        id: 31,
        ...row,
        created_at: '2026-12-08T12:00:00Z',
      };
    },
    async createFiledReport(row) {
      calls.created.push({ kind: 'report', citizenUserId: row.citizen_user_id, payload: row });
      return {
        id: 41,
        ...row,
        created_at: '2026-12-08T12:00:00Z',
      };
    },
    ...overrides.repo,
  };

  return {
    deps: {
      fetchFn,
      repo,
      civentralApiBaseUrl: 'https://civentral.tech/api/citizen',
      civentralCitizenApiUrl: 'https://api-citizen.civentral.tech/api/citizen',
    },
    calls,
  };
}

test('OPTIONS preflight returns 204 with CORS headers', async () => {
  const { deps } = createMockDeps();
  const req = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'OPTIONS',
  });
  const res = await handleCitizenHealthRequest(req, deps);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('missing x-citizen-token returns 401 UNAUTHENTICATED', async () => {
  const { deps } = createMockDeps();
  const req = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'GET',
  });
  const res = await handleCitizenHealthRequest(req, deps);
  const body = await res.json();
  assert.equal(res.status, 401);
  assert.equal(body.code, 'UNAUTHENTICATED');
});

test('unverified citizen returns 403 CITIZEN_NOT_VERIFIED', async () => {
  const { deps } = createMockDeps({
    verificationResponse: {
      ok: true,
      status: 200,
      body: {
        status: 'success',
        is_verified: false,
        verification_status: 'Pending',
      },
    },
  });
  const req = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'GET',
    headers: { 'x-citizen-token': 'valid-token' },
  });
  const res = await handleCitizenHealthRequest(req, deps);
  const body = await res.json();
  assert.equal(res.status, 403);
  assert.equal(body.code, 'CITIZEN_NOT_VERIFIED');
  assert.equal(body.verification_status, 'Pending');
});

test('verified citizen GET ignores spoofed citizen_user_id query param and returns only own records', async () => {
  const { deps, calls } = createMockDeps();
  const req = new Request(
    'https://example.supabase.co/functions/v1/citizen-health/records?citizen_user_id=999999',
    {
      method: 'GET',
      headers: { 'x-citizen-token': 'valid-token' },
    }
  );
  const res = await handleCitizenHealthRequest(req, deps);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(calls.listCitizenId, 42);
  assert.equal(body.records.length, 2);
  assert.equal(body.records[0].id, 'APT-1001');
  assert.equal(body.records[0].status, 'Verified');
  assert.equal(body.records[1].id, 'PRM-2001');
  assert.equal(body.records[1].status, 'Under Review');
});

test('verified citizen POST stamps verified citizen_user_id across all 4 creatable categories and ignores spoofed body ID', async () => {
  const { deps, calls } = createMockDeps();
  const payloads = [
    {
      category: 'APPOINTMENT',
      title: 'Prenatal Checkup',
      description: 'First trimester checkup',
      address: 'Barangay 171 Health Center',
      certificateDate: '2026-12-15',
      citizen_user_id: 999999,
    },
    {
      category: 'SANITATION PERMIT',
      title: 'Maria Eatery',
      description: 'Food Establishment permit',
      address: '123 Rizal Ave',
      fee: '₱1,200.00',
      certificateType: 'Food Establishment',
      citizen_user_id: 999999,
    },
    {
      category: 'WASTEWATER SERVICE',
      title: 'Septic Tank Desludging',
      description: 'Scheduled desludging',
      address: '123 Rizal Ave',
      certificateType: 'desludging',
      citizen_user_id: 999999,
    },
    {
      category: 'FILED REPORT',
      title: 'Standing Water Complaint',
      description: 'Clogged canal near corner',
      address: 'Barangay 171, Zone 4',
      citizen_user_id: 999999,
    },
  ];

  for (const payload of payloads) {
    const req = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-citizen-token': 'valid-token',
      },
      body: JSON.stringify(payload),
    });
    const res = await handleCitizenHealthRequest(req, deps);
    const body = await res.json();
    assert.equal(res.status, 201, `Expected 201 for ${payload.category}, got ${res.status}: ${JSON.stringify(body)}`);
    assert.equal(body.status, 'success');
    assert.equal(body.record.category, payload.category);
  }

  for (const call of calls.created) {
    assert.equal(call.citizenUserId, 42, `Spoofed citizen_user_id leaked into ${call.kind}`);
  }
});

test('POST APPOINTMENT returns 503 NO_STAFF_AVAILABLE when no active employee exists', async () => {
  const { deps } = createMockDeps({
    repo: {
      async findDefaultActiveEmployeeId() {
        return null;
      },
    },
  });
  const req = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-citizen-token': 'valid-token',
    },
    body: JSON.stringify({
      category: 'APPOINTMENT',
      title: 'General Checkup',
      description: 'Routine visit',
      address: 'Health Center 1',
    }),
  });
  const res = await handleCitizenHealthRequest(req, deps);
  const body = await res.json();
  assert.equal(res.status, 503);
  assert.equal(body.code, 'NO_STAFF_AVAILABLE');
});

test('POST with unsupported category returns 400 INVALID_REQUEST', async () => {
  const { deps } = createMockDeps();
  const req = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-citizen-token': 'valid-token',
    },
    body: JSON.stringify({
      category: 'IMMUNIZATION RECORD',
      title: 'Vaccine',
      description: 'Attempted client write',
      address: 'Clinic',
    }),
  });
  const res = await handleCitizenHealthRequest(req, deps);
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.code, 'INVALID_REQUEST');
});

test('verification-status upstream 500 returns 502 UPSTREAM_ERROR instead of misleading 403', async () => {
  const { deps } = createMockDeps({
    verificationResponse: {
      ok: false,
      status: 500,
      body: { status: 'error', message: 'Upstream failure' },
    },
  });
  const req = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'GET',
    headers: { 'x-citizen-token': 'valid-token' },
  });
  const res = await handleCitizenHealthRequest(req, deps);
  const body = await res.json();
  assert.equal(res.status, 502);
  assert.equal(body.code, 'UPSTREAM_ERROR');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('unexpected repository failure returns 500 JSON with CORS headers', async () => {
  const { deps } = createMockDeps({
    repo: {
      async listOwnedRecords() {
        throw new Error('Supabase REST 500');
      },
    },
  });
  const req = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'GET',
    headers: { 'x-citizen-token': 'valid-token' },
  });
  const res = await handleCitizenHealthRequest(req, deps);
  const body = await res.json();
  assert.equal(res.status, 500);
  assert.equal(body.status, 'error');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('POST APPOINTMENT preserves client-selected appointmentTime and FILED REPORT writes surveillance_cases fields', async () => {
  const { deps, calls } = createMockDeps();

  const aptReq = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-citizen-token': 'valid-token',
    },
    body: JSON.stringify({
      category: 'APPOINTMENT',
      title: 'Dental Checkup',
      description: 'Tooth cleaning',
      address: 'Barangay 171 Health Center',
      certificateDate: '2026-12-20',
      appointmentTime: '14:30:00',
    }),
  });
  const aptRes = await handleCitizenHealthRequest(aptReq, deps);
  assert.equal(aptRes.status, 201);
  const aptCall = calls.created.find((c) => c.kind === 'appointment');
  assert.equal(aptCall?.payload.appointment_time, '14:30:00');

  const rptReq = new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-citizen-token': 'valid-token',
    },
    body: JSON.stringify({
      category: 'FILED REPORT',
      title: 'Dengue Cluster Alert',
      description: 'Stagnant water behind market',
      address: 'Barangay 171',
    }),
  });
  const rptRes = await handleCitizenHealthRequest(rptReq, deps);
  assert.equal(rptRes.status, 201);
  const rptCall = calls.created.find((c) => c.kind === 'report');
  assert.equal(rptCall?.payload.disease, 'Dengue Cluster Alert');
  assert.equal(rptCall?.payload.reporting_facility, 'Citizen App');
  assert.equal(rptCall?.payload.citizen_user_id, 42);
});

test('POST /session exchanges verified CIVentral credentials for a signed health_token', async () => {
  const secret = 'edge-fn-signing-secret-123';
  const fetchFn: typeof fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/login.php')) {
      return new Response(
        JSON.stringify({
          status: 'success',
          user: {
            citizen_user_id: 102,
            first_name: 'Joshua',
            last_name: 'Suruiz',
            full_name: 'Joshua Suruiz',
            email: 'suzzyjoshh@gmail.com',
            mobile_number: '+639665553838',
          },
          session: { refresh_token: 'php-refresh-tok' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('verification-status.php')) {
      const parsed = new URL(url);
      assert.equal(parsed.searchParams.get('citizen_user_id'), '102');
      assert.equal(parsed.searchParams.get('email'), 'suzzyjoshh@gmail.com');
      return new Response(
        JSON.stringify({
          status: 'success',
          is_verified: true,
          verification_status: 'Approved',
          citizen_id_number: 'CAL-2026-000007',
          data: {
            citizen_user_id: 1007,
            sex: 'Male',
            birth_date: '1990-11-20',
            barangay: 'Barangay 8',
            street_address: '1234 maligaya',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  const { deps, calls } = createMockDeps();
  deps.fetchFn = fetchFn;
  deps.signingSecret = secret;

  const sessionRes = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'suzzyjoshh@gmail.com', password: 'secret-password' }),
    }),
    deps
  );

  assert.equal(sessionRes.status, 200);
  const sessionBody = await sessionRes.json();
  assert.equal(sessionBody.status, 'success');
  assert.equal(typeof sessionBody.health_token, 'string');
  assert.equal(sessionBody.health_token.split('.').length, 3);
  assert.equal(sessionBody.citizen.citizen_user_id, 102);

  // Use the signed health_token to GET /records with a spoofed citizen_user_id=999
  const recordsRes = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/records?citizen_user_id=999', {
      method: 'GET',
      headers: { 'x-citizen-token': sessionBody.health_token },
    }),
    deps
  );

  assert.equal(recordsRes.status, 200);
  assert.equal(calls.listCitizenId, 102);
});

test('POST /session rejects unverified citizen with 403 CITIZEN_NOT_VERIFIED and issues no token', async () => {
  const { deps } = createMockDeps();
  deps.signingSecret = 'edge-fn-signing-secret-123';
  deps.fetchFn = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/login.php')) {
      return new Response(
        JSON.stringify({
          status: 'success',
          user: { citizen_user_id: 201, email: 'unverified@example.com', first_name: 'Ana', last_name: 'Cruz' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('verification-status.php')) {
      return new Response(
        JSON.stringify({ status: 'success', is_verified: false, verification_status: 'Pending' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  const res = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'unverified@example.com', password: 'pw' }),
    }),
    deps
  );

  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.code, 'CITIZEN_NOT_VERIFIED');
  assert.equal(body.health_token, undefined);
});

test('GET /records rejects forged or tampered signed JWT with 401 UNAUTHENTICATED without calling repo', async () => {
  const { deps, calls } = createMockDeps();
  deps.signingSecret = 'edge-fn-signing-secret-123';

  const forgedJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJjaXRpemVuX3VzZXJfaWQiOjk5OSwiZXhwIjo5OTk5OTk5OTk5fQ.invalidsignature';
  const res = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
      method: 'GET',
      headers: { 'x-citizen-token': forgedJwt },
    }),
    deps
  );

  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.code, 'UNAUTHENTICATED');
  assert.equal(calls.listCitizenId, undefined);
});

test('GET /public-data returns active doctors, announcements, and anonymized surveillance summary without patient PII', async () => {
  const { deps } = createMockDeps({
    repo: {
      async listPublicData() {
        return {
          employees: [
            { id: 1, first_name: 'Elena', last_name: 'Reyes', title: 'Dr.', department: 'Health Center Services', email: 'secret@lgu.ph' },
            { id: 2, first_name: 'Marco', last_name: 'Cruz', role: 'Physician', department: 'Pediatrics' },
          ],
          surveillanceCases: [
            { disease: 'Dengue', barangay: 'Barangay 8', status: 'Confirmed', severity: 'High', patient_name: 'PRIVATE NAME', contact_number: '09170000000' },
            { disease: 'Dengue', barangay: 'Barangay 8', status: 'Suspected', severity: 'Moderate', patient_name: 'PRIVATE NAME 2' },
            { disease: 'Leptospirosis', barangay: 'Barangay 171', status: 'Confirmed', severity: 'Low', patient_name: 'PRIVATE NAME 3' },
          ],
          announcements: [
            { id: 5, title: 'Free Flu Vaccination', body: 'Available at Caloocan City Health Center.', category: 'Health Advisory', author: 'City Health Office', created_at: '2026-12-16T08:00:00Z' },
          ],
        };
      },
    },
  });

  const res = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/public-data', {
      method: 'GET',
    }),
    deps
  );

  assert.equal(res.status, 200);
  const rawText = await res.text();
  assert.equal(rawText.includes('PRIVATE NAME'), false, 'must never leak patient_name');
  assert.equal(rawText.includes('09170000000'), false, 'must never leak contact_number');
  assert.equal(rawText.includes('secret@lgu.ph'), false, 'must never leak staff email');

  const body = JSON.parse(rawText);
  assert.equal(body.status, 'success');
  assert.equal(body.doctors.length, 2);
  assert.equal(body.doctors[0].name, 'Dr. Elena Reyes');
  assert.equal(body.surveillance_summary.length, 2);
  const dengue = body.surveillance_summary.find((s: any) => s.disease === 'Dengue');
  assert.equal(dengue.cases, 2);
  assert.equal(dengue.barangay, 'Barangay 8');
  assert.equal(dengue.risk, 'High');
  assert.equal(body.announcements.length, 1);
  assert.equal(body.announcements[0].title, 'Free Flu Vaccination');
});

test('GET /public-data matches Capstone 180-day window, uses barangays lat/lng centroids, and skips unmapped barangays', async () => {
  const recentDate = new Date(Date.now() - 5 * 86400_000).toISOString().slice(0, 10);
  const oldDate = new Date(Date.now() - 250 * 86400_000).toISOString().slice(0, 10);

  const { deps } = createMockDeps({
    repo: {
      async listPublicData() {
        return {
          employees: [],
          announcements: [],
          barangays: [
            { barangay_no: 1, name: 'Barangay 1', lat: 14.6589, lng: 120.9732, landmark: 'Near UE Caloocan', district: 1, region: 'South Caloocan' },
            { barangay_no: 171, name: 'Barangay 171', lat: 14.7497, lng: 121.0372, landmark: 'Bagumbong', district: 1, region: 'North Caloocan' },
          ],
          surveillanceCases: [
            { disease: 'Dengue Fever', barangay: 'Barangay 1', status: 'Confirmed', severity: 'High', onset_date: recentDate },
            { disease: 'Dengue Fever', barangay: '1', status: 'Suspected', severity: 'Moderate', onset_date: recentDate },
            { disease: 'Dengue Fever', barangay: 'Barangay 1', status: 'Confirmed', severity: 'High', onset_date: oldDate },
            { disease: 'Dengue Fever', barangay: 'San Jose', status: 'Confirmed', severity: 'High', onset_date: recentDate },
            { disease: 'Rabies', barangay: 'Bagumbong', status: 'Confirmed', severity: 'Low', onset_date: recentDate },
          ],
        };
      },
    },
  });

  const res = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/public-data', { method: 'GET' }),
    deps
  );

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.surveillance_summary.length, 2, 'should exclude unmapped San Jose and >180-day old case');

  const brgy1 = body.surveillance_summary.find((s: any) => s.barangay === 'Barangay 1');
  assert.ok(brgy1);
  assert.equal(brgy1.cases, 2, 'should merge "Barangay 1" and "1" and exclude >180-day old case');
  assert.equal(brgy1.latitude, 14.6589);
  assert.equal(brgy1.longitude, 120.9732);

  const brgy171 = body.surveillance_summary.find((s: any) => s.barangay === 'Barangay 171');
  assert.ok(brgy171, 'should match landmark Bagumbong to Barangay 171');
  assert.equal(brgy171.latitude, 14.7497);
  assert.equal(brgy171.longitude, 121.0372);
});

test('GET /public-data uses canonical 193 Caloocan barangay centroids when barangays table is empty and merges anonymized consultation cases', async () => {
  const recentDate = new Date(Date.now() - 3 * 86400_000).toISOString().slice(0, 10);

  const { deps } = createMockDeps({
    repo: {
      async listPublicData() {
        return {
          employees: [],
          announcements: [],
          barangays: [],
          surveillanceCases: [
            { disease: 'Dengue Fever', barangay: 'Barangay 1', status: 'Confirmed', severity: 'High', onset_date: recentDate },
            { disease: 'Dengue Fever', barangay: 'Unknown Out-of-City Town', status: 'Confirmed', severity: 'High', onset_date: recentDate },
          ],
          consultations: [
            { diagnosis: 'Acute Influenza (ILI)', symptoms: 'fever cough', date: recentDate, patient_id: 50 },
            { diagnosis: 'Routine Checkup', symptoms: 'none', date: recentDate, patient_id: 50 },
          ],
          patientBarangays: [
            { id: 50, barangay: 'Barangay 82' },
          ],
        };
      },
    },
  });

  const res = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/public-data', { method: 'GET' }),
    deps
  );

  assert.equal(res.status, 200);
  const body = await res.json();

  // San Jose is unmapped (not one of Caloocan's 193 barangays) -> excluded
  // Routine Checkup is not a communicable disease -> excluded
  // Barangay 1 (Dengue Fever) + Barangay 82 (Influenza from consultation) -> 2 clusters
  assert.equal(body.surveillance_summary.length, 2);

  const brgy1 = body.surveillance_summary.find((s: any) => s.barangay === 'Barangay 1');
  assert.ok(brgy1);
  assert.equal(brgy1.latitude, 14.6589);
  assert.equal(brgy1.longitude, 120.9732);

  const brgy82 = body.surveillance_summary.find((s: any) => s.barangay === 'Barangay 82');
  assert.ok(brgy82, 'must include anonymized Influenza consultation mapped to Barangay 82');
  assert.equal(brgy82.disease, 'Influenza');
  assert.equal(brgy82.latitude, 14.6615);
  assert.equal(brgy82.longitude, 120.9798);
});

test('GET /wellness returns verified citizen own immunizations, nutrition assessments, growth measurements, and vaccination drives', async () => {
  let queriedCitizenId = 0;
  const { deps } = createMockDeps({
    repo: {
      async listOwnedWellness(citizenUserId: number) {
        queriedCitizenId = citizenUserId;
        return {
          children: [
            { id: 11, first_name: 'Lia', last_name: 'Santos', birth_date: '2024-02-10', gender: 'Female', vaccine_compliance: 85, nutrition_status: 'Normal' },
          ],
          immunizations: [
            { id: 101, child_id: 11, vaccine_name: 'Pentavalent', dose_number: 2, date_administered: '2026-11-01', next_due_date: '2027-01-15', status: 'Completed', health_center: 'Caloocan Main Health Center' },
          ],
          nutritionAssessments: [
            { id: 201, child_id: 11, assessment_date: '2026-12-01', weight: 11.4, height: 84.5, bmi: 16.0, nutrition_status: 'normal', risk_level: 'low', assessment_type: 'pediatric_who', notes: 'Healthy growth trajectory' },
          ],
          growthMeasurements: [
            { id: 301, child_id: 11, measurement_date: '2026-12-01', weight: 11.4, height: 84.5, muac: 14.8 },
          ],
          announcements: [
            { id: 7, title: 'Barangay Bakuna Day - Free Measles Vaccine', body: 'Every Wednesday 8AM-12PM', category: 'Immunization', created_at: '2026-12-15T08:00:00Z' },
            { id: 8, title: 'Road Repair Advisory', body: 'Main street closed', category: 'Traffic', created_at: '2026-12-15T08:00:00Z' },
          ],
        };
      },
    },
  });

  const res = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/wellness?citizen_user_id=9999', {
      method: 'GET',
      headers: { 'x-citizen-token': 'valid-tok' },
    }),
    deps
  );

  assert.equal(res.status, 200);
  assert.equal(queriedCitizenId, 42, 'must ignore spoofed citizen_user_id=9999 and use verified citizen 42');
  const body = await res.json();
  assert.equal(body.status, 'success');
  assert.equal(body.children.length, 1);
  assert.equal(body.immunizations.length, 1);
  assert.equal(body.immunizations[0].vaccine_name, 'Pentavalent');
  assert.equal(body.immunizations[0].next_due_date, '2027-01-15');
  assert.equal(body.nutrition_assessments.length, 1);
  assert.equal(body.nutrition_assessments[0].nutrition_status, 'normal');
  assert.equal(body.growth_measurements.length, 1);
  assert.equal(body.drives.length, 1, 'should include only immunization/nutrition/health drives');
  assert.equal(body.drives[0].title, 'Barangay Bakuna Day - Free Measles Vaccine');
});

test('POST /records returns 429 RATE_LIMITED with Retry-After when per-citizen write limit is exceeded', async () => {
  const { deps, calls } = createMockDeps();
  deps.rateLimit = { maxWritesPerWindow: 2, windowMs: 60_000 };

  const makeReq = () =>
    new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-citizen-token': 'valid-tok' },
      body: JSON.stringify({
        category: 'WASTEWATER SERVICE',
        title: 'Septic Desludging',
        description: 'Rate limit test',
        address: 'Caloocan City',
      }),
    });

  const r1 = await handleCitizenHealthRequest(makeReq(), deps);
  const r2 = await handleCitizenHealthRequest(makeReq(), deps);
  const r3 = await handleCitizenHealthRequest(makeReq(), deps);

  assert.equal(r1.status, 201);
  assert.equal(r2.status, 201);
  assert.equal(r3.status, 429);
  assert.ok(r3.headers.get('Retry-After'));
  const body = await r3.json();
  assert.equal(body.code, 'RATE_LIMITED');
  assert.equal(calls.created.length, 2, 'third rate-limited request must not write to repository');
});

test('POST /records WASTEWATER SERVICE creates pending Order of Payment in wastewater_invoices and GET /records reflects Treasury OR#', async () => {
  const createdInvoices: any[] = [];
  const { deps } = createMockDeps({
    repo: {
      async createWastewaterInvoice(row: Record<string, any>) {
        createdInvoices.push(row);
        return { id: 88, ...row, created_at: '2026-12-17T04:00:00Z' };
      },
      async listOwnedRecords(citizenUserId: number) {
        assert.equal(citizenUserId, 42);
        return {
          appointments: [],
          permits: [],
          serviceRequests: [
            {
              id: 31,
              request_id: 'WSR-900100',
              service_type: 'desludging',
              address: '123 Rizal Ave',
              preferred_date: '2026-12-20',
              status: 'pending',
              notes: 'Residential desludging',
              created_at: '2026-12-17T04:00:00Z',
            },
          ],
          wastewaterInvoices: [
            {
              id: 88,
              invoice_id: 'INV-261217-ABCD',
              service_request_id: 'WSR-900100',
              service_type: 'Desludging (Residential)',
              amount: 1200,
              tax: 72,
              total_amount: 1272,
              status: 'paid',
              or_number: 'OR-2026-00991',
            },
          ],
          immunizations: [],
          reports: [],
        };
      },
    },
  });

  // 1. POST creates service_request AND pending Order of Payment (never marks paid)
  const postRes = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-citizen-token': 'valid-tok' },
      body: JSON.stringify({
        category: 'WASTEWATER SERVICE',
        title: 'Septic Tank Desludging (Commercial/Industrial)',
        certificateType: 'Septic Tank Desludging (Commercial/Industrial)',
        description: 'Commercial grease & septic desludging',
        address: '456 Samson Rd, Caloocan',
        certificateDate: '2026-12-22',
      }),
    }),
    deps
  );

  assert.equal(postRes.status, 201);
  assert.equal(createdInvoices.length, 1, 'must generate pending Order of Payment invoice');
  assert.equal(createdInvoices[0].status, 'pending', 'Order of Payment must start pending (Treasury handles payment)');
  assert.equal(createdInvoices[0].amount, 3500);
  assert.equal(createdInvoices[0].tax, 210);
  assert.equal(createdInvoices[0].total_amount, 3710);
  assert.ok(createdInvoices[0].due_date, 'must include 14-day due_date like Capstone ServiceRequestController');
  assert.match(String(createdInvoices[0].service_request_id), /^WSR-/);

  const postBody = await postRes.json();
  assert.equal(postBody.record.fee, '₱3,710.00');

  // 2. GET merges wastewater_invoices so citizen sees real assessed fee + Treasury OR#
  const getRes = await handleCitizenHealthRequest(
    new Request('https://example.supabase.co/functions/v1/citizen-health/records', {
      method: 'GET',
      headers: { 'x-citizen-token': 'valid-tok' },
    }),
    deps
  );

  assert.equal(getRes.status, 200);
  const getBody = await getRes.json();
  assert.equal(getBody.records.length, 1);
  assert.equal(getBody.records[0].fee, '₱1,272.00');
  assert.match(getBody.records[0].certificateHint, /OR-2026-00991/);
});
