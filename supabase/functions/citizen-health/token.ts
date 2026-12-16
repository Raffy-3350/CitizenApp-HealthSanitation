export interface CitizenHealthTokenPayload {
  citizen_user_id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  barangay: string;
  birth_date: string;
  gender: 'Male' | 'Female' | 'Other';
  citizen_id_number?: string;
  iat: number;
  exp: number;
}

const DEFAULT_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const binary = atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function encodeJsonBase64Url(obj: Record<string, unknown>): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
}

function decodeJsonBase64Url<T>(part: string): T | null {
  const bytes = base64UrlToBytes(part);
  if (!bytes) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function computeSignature(signingInput: string, secret: string): Promise<Uint8Array> {
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput));
  return new Uint8Array(sig);
}

export async function signCitizenHealthToken(
  claims: Omit<CitizenHealthTokenPayload, 'iat' | 'exp'>,
  secret: string,
  options: { nowSec?: number; ttlSeconds?: number } = {}
): Promise<string> {
  if (!secret || !secret.trim()) {
    throw new Error('CITIZEN_HEALTH_SIGNING_SECRET is required to sign citizen health tokens.');
  }
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const payload: CitizenHealthTokenPayload = {
    ...claims,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };

  const headerPart = encodeJsonBase64Url({ alg: 'HS256', typ: 'JWT' });
  const payloadPart = encodeJsonBase64Url(payload as unknown as Record<string, unknown>);
  const signingInput = `${headerPart}.${payloadPart}`;
  const sigBytes = await computeSignature(signingInput, secret);
  return `${signingInput}.${bytesToBase64Url(sigBytes)}`;
}

export async function verifyCitizenHealthToken(
  token: string,
  secret: string,
  options: { nowSec?: number } = {}
): Promise<CitizenHealthTokenPayload | null> {
  if (!token || !secret || !secret.trim()) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerPart, payloadPart, sigPart] = parts;
  const header = decodeJsonBase64Url<{ alg?: string; typ?: string }>(headerPart);
  if (!header || header.alg !== 'HS256') return null;

  const providedSig = base64UrlToBytes(sigPart);
  if (!providedSig) return null;

  const expectedSig = await computeSignature(`${headerPart}.${payloadPart}`, secret);
  if (!timingSafeEqual(providedSig, expectedSig)) return null;

  const payload = decodeJsonBase64Url<CitizenHealthTokenPayload>(payloadPart);
  if (!payload || typeof payload !== 'object') return null;
  if (typeof payload.citizen_user_id !== 'number' || payload.citizen_user_id <= 0) return null;

  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || nowSec >= payload.exp) return null;

  return payload;
}
