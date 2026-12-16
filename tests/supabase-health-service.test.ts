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
