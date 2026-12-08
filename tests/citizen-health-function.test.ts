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
