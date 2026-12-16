import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CitizenHealthTokenPayload,
  signCitizenHealthToken,
  verifyCitizenHealthToken,
} from '../supabase/functions/citizen-health/token';

const SECRET = 'test-super-secret-signing-key-32bytes!';

const SAMPLE_CLAIMS: Omit<CitizenHealthTokenPayload, 'iat' | 'exp'> = {
  citizen_user_id: 102,
  first_name: 'Joshua',
  last_name: 'Suruiz',
  full_name: 'Joshua Suruiz',
  email: 'suzzyjoshh@gmail.com',
  phone: '+639665553838',
  address: '1234 maligaya',
  barangay: 'Barangay 8',
  birth_date: '1990-11-20',
  gender: 'Male',
  citizen_id_number: 'CAL-2026-000007',
};

test('signs and verifies a valid citizen health token round-trip', async () => {
  const nowSec = 1_700_000_000;
  const token = await signCitizenHealthToken(SAMPLE_CLAIMS, SECRET, {
    nowSec,
    ttlSeconds: 3600,
  });

  assert.equal(token.split('.').length, 3);

  const verified = await verifyCitizenHealthToken(token, SECRET, { nowSec: nowSec + 60 });
  assert.ok(verified);
  assert.equal(verified.citizen_user_id, 102);
  assert.equal(verified.email, 'suzzyjoshh@gmail.com');
  assert.equal(verified.citizen_id_number, 'CAL-2026-000007');
  assert.equal(verified.exp, nowSec + 3600);
});

test('rejects tampered payload (e.g. spoofed citizen_user_id)', async () => {
  const nowSec = 1_700_000_000;
  const token = await signCitizenHealthToken(SAMPLE_CLAIMS, SECRET, { nowSec, ttlSeconds: 3600 });
  const [header, payload, sig] = token.split('.');

  const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  decoded.citizen_user_id = 9999; // attacker tries to impersonate another citizen
  const tamperedPayload = Buffer.from(JSON.stringify(decoded)).toString('base64url');
  const tamperedToken = `${header}.${tamperedPayload}.${sig}`;

  const verified = await verifyCitizenHealthToken(tamperedToken, SECRET, { nowSec: nowSec + 10 });
  assert.equal(verified, null);
});

test('rejects token signed with a different secret', async () => {
  const nowSec = 1_700_000_000;
  const token = await signCitizenHealthToken(SAMPLE_CLAIMS, SECRET, { nowSec, ttlSeconds: 3600 });
  const verified = await verifyCitizenHealthToken(token, 'wrong-secret-key', { nowSec: nowSec + 10 });
  assert.equal(verified, null);
});

test('rejects expired token', async () => {
  const nowSec = 1_700_000_000;
  const token = await signCitizenHealthToken(SAMPLE_CLAIMS, SECRET, { nowSec, ttlSeconds: 60 });
  const verified = await verifyCitizenHealthToken(token, SECRET, { nowSec: nowSec + 61 });
  assert.equal(verified, null);
});

test('rejects malformed tokens and empty secret', async () => {
  assert.equal(await verifyCitizenHealthToken('not-a-jwt', SECRET), null);
  assert.equal(await verifyCitizenHealthToken('a.b.c', SECRET), null);
  assert.equal(await verifyCitizenHealthToken('', SECRET), null);
  assert.equal(await verifyCitizenHealthToken('a.b.c', ''), null);
  await assert.rejects(() => signCitizenHealthToken(SAMPLE_CLAIMS, ''));
});
