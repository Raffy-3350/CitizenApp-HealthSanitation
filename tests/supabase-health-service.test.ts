import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createVerifiedCitizenHealthRecord,
  fetchVerifiedCitizenHealthRecords,
  HealthAccessError,
} from '../src/services/supabase-health-service';

const SAMPLE_ENV = {
  supabaseUrl: 'https://fenezpgytgeriefzbtal.supabase.co',
  supabaseKey: 'sb_publishable_test_key',
};

test('throws NOT_CONFIGURED when Supabase URL or key is missing', async () => {
  await assert.rejects(
    () =>
      fetchVerifiedCitizenHealthRecords({
        token: 'tok-123',
        supabaseUrl: '',
        supabaseKey: '',
      }),
    (err: any) => err instanceof HealthAccessError && err.code === 'NOT_CONFIGURED'
  );
});

test('throws UNAUTHENTICATED without calling fetch when token is missing', async () => {
  let called = false;
  await assert.rejects(
    () =>
      fetchVerifiedCitizenHealthRecords({
        ...SAMPLE_ENV,
        token: null,
        fetchFn: (async () => {
          called = true;
          return new Response('{}');
        }) as typeof fetch,
      }),
    (err: any) => err instanceof HealthAccessError && err.code === 'UNAUTHENTICATED'
  );
  assert.equal(called, false);
});

test('GET sends apikey and x-citizen-token headers and returns parsed records', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};

  const records = await fetchVerifiedCitizenHealthRecords({
    ...SAMPLE_ENV,
    token: 'citizen-jwt-abc',
    fetchFn: (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers as Record<string, string>) || {};
      return new Response(
        JSON.stringify({
          status: 'success',
          records: [
            {
              id: 'APT-1001',
              category: 'APPOINTMENT',
              title: 'General Checkup',
              status: 'Verified',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
  });

  assert.equal(capturedUrl, 'https://fenezpgytgeriefzbtal.supabase.co/functions/v1/citizen-health/records');
  assert.equal(capturedHeaders.apikey, 'sb_publishable_test_key');
  assert.equal(capturedHeaders['x-citizen-token'], 'citizen-jwt-abc');
  assert.equal(records.length, 1);
  assert.equal(records[0].id, 'APT-1001');
});

test('403 CITIZEN_NOT_VERIFIED throws HealthAccessError with NOT_VERIFIED and verificationStatus', async () => {
  await assert.rejects(
    () =>
      fetchVerifiedCitizenHealthRecords({
        ...SAMPLE_ENV,
        token: 'citizen-jwt-abc',
        fetchFn: (async () =>
          new Response(
            JSON.stringify({
              status: 'error',
              code: 'CITIZEN_NOT_VERIFIED',
              verification_status: 'Pending',
              message: 'Only verified citizens can access Health & Sanitation records.',
            }),
            { status: 403, headers: { 'Content-Type': 'application/json' } }
          )) as typeof fetch,
      }),
    (err: any) =>
      err instanceof HealthAccessError &&
      err.code === 'NOT_VERIFIED' &&
      err.verificationStatus === 'Pending'
  );
});

test('POST sends payload with apikey and x-citizen-token and returns created record', async () => {
  let capturedMethod = '';
  let capturedBody: any = null;

  const created = await createVerifiedCitizenHealthRecord(
    {
      category: 'SANITATION PERMIT',
      title: 'Corner Eatery',
      description: 'New food stall permit',
      address: 'Caloocan Market',
      fee: '₱1,200.00',
    },
    {
      ...SAMPLE_ENV,
      token: 'citizen-jwt-abc',
      fetchFn: (async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedMethod = init?.method || '';
        capturedBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            status: 'success',
            record: {
              id: 'PRM-9001',
              category: 'SANITATION PERMIT',
              title: 'Corner Eatery',
              status: 'Pending',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    }
  );

  assert.equal(capturedMethod, 'POST');
  assert.equal(capturedBody.category, 'SANITATION PERMIT');
  assert.equal(created.id, 'PRM-9001');
});

test('exchangeCitizenHealthSession posts credentials to /session and returns signed healthToken', async () => {
  const mod = await import('../src/services/supabase-health-service');
  assert.equal(typeof mod.exchangeCitizenHealthSession, 'function');

  let capturedUrl = '';
  let capturedApiKey = '';
  const healthToken = await mod.exchangeCitizenHealthSession('suzzyjoshh@gmail.com', 'pw123', {
    ...SAMPLE_ENV,
    fetchFn: (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedApiKey = ((init?.headers as Record<string, string>) || {}).apikey || '';
      return new Response(
        JSON.stringify({ status: 'success', health_token: 'hdr.pay.sig' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
  });

  assert.equal(
    capturedUrl,
    'https://fenezpgytgeriefzbtal.supabase.co/functions/v1/citizen-health/session'
  );
  assert.equal(capturedApiKey, 'sb_publishable_test_key');
  assert.equal(healthToken, 'hdr.pay.sig');
});

test('fetchPublicHealthData fetches doctors, surveillance_summary, and announcements from /public-data', async () => {
  const mod = await import('../src/services/supabase-health-service');
  assert.equal(typeof mod.fetchPublicHealthData, 'function');

  let capturedUrl = '';
  const data = await mod.fetchPublicHealthData({
    ...SAMPLE_ENV,
    fetchFn: (async (input: RequestInfo | URL) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          status: 'success',
          doctors: [{ id: 1, name: 'Dr. Elena Reyes', department: 'Health Center Services' }],
          health_centers: ['Caloocan City Main Health Center'],
          surveillance_summary: [
            { id: 'dengue-barangay-8', disease: 'Dengue', barangay: 'Barangay 8', cases: 2, risk: 'High', status: 'Active' },
          ],
          announcements: [
            { id: 'ANN-5', title: 'Free Flu Vaccination', body: 'Open today', category: 'Broadcast', department: 'City Health Office', timestamp: '2026-12-16' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
  });

  assert.equal(
    capturedUrl,
    'https://fenezpgytgeriefzbtal.supabase.co/functions/v1/citizen-health/public-data'
  );
  assert.equal(data.doctors.length, 1);
  assert.equal(data.surveillance_summary.length, 1);
  assert.equal(data.announcements.length, 1);
});

test('fetchVerifiedCitizenWellness sends x-citizen-token to /wellness and parses wellness bundle', async () => {
  const mod = await import('../src/services/supabase-health-service');
  assert.equal(typeof mod.fetchVerifiedCitizenWellness, 'function');

  let capturedUrl = '';
  let capturedToken = '';
  const data = await mod.fetchVerifiedCitizenWellness({
    ...SAMPLE_ENV,
    token: 'signed-tok-102',
    fetchFn: (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedToken = ((init?.headers as Record<string, string>) || {})['x-citizen-token'] || '';
      return new Response(
        JSON.stringify({
          status: 'success',
          children: [],
          immunizations: [{ id: 'IMM-1', vaccine_name: 'MMR', dose_number: 1, date_administered: '2026-12-01', next_due_date: '2027-06-01', status: 'Completed', health_center: 'Caloocan Main', subject_name: 'Self' }],
          nutrition_assessments: [{ id: 'NUT-1', assessment_date: '2026-12-01', weight: 62, height: 170, bmi: 21.5, nutrition_status: 'normal', risk_level: 'low', assessment_type: 'adult_bmi', notes: 'Normal BMI', subject_name: 'Self' }],
          growth_measurements: [],
          drives: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
  });

  assert.equal(capturedUrl, 'https://fenezpgytgeriefzbtal.supabase.co/functions/v1/citizen-health/wellness');
  assert.equal(capturedToken, 'signed-tok-102');
  assert.equal(data.immunizations.length, 1);
  assert.equal(data.nutrition_assessments.length, 1);
});
