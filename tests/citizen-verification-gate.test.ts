import assert from 'node:assert/strict';
import test from 'node:test';

import {
  checkCitizenLoginVerification,
  isApprovedCitizenVerificationStatus,
} from '../src/services/citizen-verification-gate';

const TEST_BASE_URL = 'https://api-citizen.civentral.tech/api/citizen';

test('allows approved citizen and sends both citizen_user_id, email, and Bearer token', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};

  const result = await checkCitizenLoginVerification({
    citizenUserId: 102,
    email: 'suzzyjoshh@gmail.com',
    token: 'tok-abc-123',
    baseUrl: TEST_BASE_URL,
    fetchFn: (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers as Record<string, string>) || {};
      return new Response(
        JSON.stringify({
          status: 'success',
          is_verified: true,
          verification_status: 'Approved',
          citizen_id_number: 'CAL-2026-000007',
          data: { citizen_user_id: 1007, first_name: 'Joshua', last_name: 'Suruiz' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch,
  });

  const parsed = new URL(capturedUrl);
  assert.equal(parsed.origin + parsed.pathname, `${TEST_BASE_URL}/verification-status.php`);
  assert.equal(parsed.searchParams.get('citizen_user_id'), '102');
  assert.equal(parsed.searchParams.get('email'), 'suzzyjoshh@gmail.com');
  assert.equal(capturedHeaders.Authorization, 'Bearer tok-abc-123');
  assert.equal(result.allowed, true);
  if (result.allowed) {
    assert.equal(result.verificationStatus, 'Approved');
    assert.equal(result.citizenIdNumber, 'CAL-2026-000007');
  }
});

test('allows approved lifecycle statuses even when is_verified boolean is omitted', async () => {
  assert.equal(isApprovedCitizenVerificationStatus('Approved'), true);
  assert.equal(isApprovedCitizenVerificationStatus('Ready for Release'), true);
  assert.equal(isApprovedCitizenVerificationStatus('Pending'), false);
  assert.equal(isApprovedCitizenVerificationStatus('Not_Submitted'), false);

  const result = await checkCitizenLoginVerification({
    email: 'verified@example.com',
    baseUrl: TEST_BASE_URL,
    fetchFn: (async () =>
      new Response(
        JSON.stringify({
          status: 'success',
          verification_status: 'Ready for Release',
          citizen_id_number: 'CAL-2026-000099',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch,
  });

  assert.equal(result.allowed, true);
});

test('blocks Not_Submitted citizen as unverified', async () => {
  const result = await checkCitizenLoginVerification({
    citizenUserId: 205,
    email: 'newuser@example.com',
    baseUrl: TEST_BASE_URL,
    fetchFn: (async () =>
      new Response(
        JSON.stringify({
          status: 'success',
          is_verified: false,
          verification_status: 'Not_Submitted',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch,
  });

  assert.equal(result.allowed, false);
  if (!result.allowed) {
    assert.equal(result.reason, 'unverified');
    assert.equal(result.verificationStatus, 'Not_Submitted');
  }
});

test('blocks Pending, Under_Review, Returned_For_Correction, and Rejected citizens as unverified', async () => {
  for (const status of ['Pending', 'Under_Review', 'Returned_For_Correction', 'Rejected']) {
    const result = await checkCitizenLoginVerification({
      citizenUserId: 206,
      email: 'pending@example.com',
      baseUrl: TEST_BASE_URL,
      fetchFn: (async () =>
        new Response(
          JSON.stringify({
            status: 'success',
            is_verified: false,
            verification_status: status,
            rejection_reason: status === 'Rejected' ? 'Blurry ID photo' : null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch,
    });

    assert.equal(result.allowed, false);
    if (!result.allowed) {
      assert.equal(result.reason, 'unverified');
      assert.equal(result.verificationStatus, status);
    }
  }
});

test('fails closed as unreachable on HTTP 500, network error, invalid JSON, or missing identifiers', async () => {
  const http500 = await checkCitizenLoginVerification({
    citizenUserId: 102,
    email: 'test@example.com',
    baseUrl: TEST_BASE_URL,
    fetchFn: (async () => new Response('Server Error', { status: 500 })) as typeof fetch,
  });
  assert.equal(http500.allowed, false);
  if (!http500.allowed) assert.equal(http500.reason, 'unreachable');

  const netErr = await checkCitizenLoginVerification({
    citizenUserId: 102,
    email: 'test@example.com',
    baseUrl: TEST_BASE_URL,
    fetchFn: (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch,
  });
  assert.equal(netErr.allowed, false);
  if (!netErr.allowed) assert.equal(netErr.reason, 'unreachable');

  const badJson = await checkCitizenLoginVerification({
    citizenUserId: 102,
    email: 'test@example.com',
    baseUrl: TEST_BASE_URL,
    fetchFn: (async () => new Response('<html>502</html>', { status: 200 })) as typeof fetch,
  });
  assert.equal(badJson.allowed, false);
  if (!badJson.allowed) assert.equal(badJson.reason, 'unreachable');

  const missingIds = await checkCitizenLoginVerification({
    citizenUserId: null,
    email: '',
    baseUrl: TEST_BASE_URL,
  });
  assert.equal(missingIds.allowed, false);
  if (!missingIds.allowed) assert.equal(missingIds.reason, 'unreachable');
});
