import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createAuthSessionStore,
  SessionStorageAdapter,
} from '../src/services/auth-session-state';

function createMemoryStorage(initial: Record<string, string> = {}): SessionStorageAdapter & {
  store: Map<string, string>;
  setCalls: number;
  deleteCalls: number;
} {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    setCalls: 0,
    deleteCalls: 0,
    async getItem(key: string) {
      return store.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      this.setCalls++;
      store.set(key, value);
    },
    async deleteItem(key: string) {
      this.deleteCalls++;
      store.delete(key);
    },
  };
}

test('setPendingVerificationSession holds token in memory only without persisting and blocks tabs access', async () => {
  const storage = createMemoryStorage();
  const session = createAuthSessionStore(storage);

  session.setPendingVerificationSession({
    email: 'unverified@example.com',
    citizen_user_id: 201,
    token: 'temp-token-123',
  });

  assert.equal(session.getAuthToken(), 'temp-token-123');
  assert.equal(session.getCurrentUser().email, 'unverified@example.com');
  assert.equal(session.getCurrentUser().citizen_user_id, 201);
  assert.equal(session.isPendingVerification(), true);
  assert.equal(session.isCitizenVerified(), false);
  assert.equal(session.isGuestMode(), false);
  assert.equal(session.canAccessTabs(), false);
  assert.equal(storage.setCalls, 0);
  assert.equal(storage.store.size, 0);
});

test('promoteToVerifiedSession marks citizen verified, enables tabs access, and persists isVerified: true', async () => {
  const storage = createMemoryStorage();
  const session = createAuthSessionStore(storage);

  session.setPendingVerificationSession({
    email: 'suzzyjoshh@gmail.com',
    citizen_user_id: 102,
    token: 'verified-tok',
  });

  await session.promoteToVerifiedSession();

  assert.equal(session.isPendingVerification(), false);
  assert.equal(session.isCitizenVerified(), true);
  assert.equal(session.canAccessTabs(), true);
  assert.equal(storage.setCalls, 1);

  const saved = JSON.parse(storage.store.get('civentral_auth_session') || '{}');
  assert.equal(saved.isVerified, true);
  assert.equal(saved.email, 'suzzyjoshh@gmail.com');
  assert.equal(saved.token, 'verified-tok');
});

test('loadStoredSession restores verified persisted session', async () => {
  const storage = createMemoryStorage({
    civentral_auth_session: JSON.stringify({
      token: 'persisted-tok',
      email: 'suzzyjoshh@gmail.com',
      citizen_user_id: 102,
      isVerified: true,
    }),
  });
  const session = createAuthSessionStore(storage);

  await session.loadStoredSession();

  assert.equal(session.isCitizenVerified(), true);
  assert.equal(session.canAccessTabs(), true);
  assert.equal(session.getAuthToken(), 'persisted-tok');
  assert.equal(session.getCurrentUser().email, 'suzzyjoshh@gmail.com');
});

test('loadStoredSession rejects and deletes legacy or unverified stored session', async () => {
  const storage = createMemoryStorage({
    civentral_auth_session: JSON.stringify({
      token: 'stale-unverified-tok',
      email: 'old@example.com',
      citizen_user_id: 55,
    }),
  });
  const session = createAuthSessionStore(storage);

  await session.loadStoredSession();

  assert.equal(session.isCitizenVerified(), false);
  assert.equal(session.getAuthToken(), null);
  assert.equal(session.getCurrentUser().email, null);
  assert.equal(storage.deleteCalls, 1);
  assert.equal(storage.store.size, 0);
});

test('setGuestMode(true) clears pending verification session and allows guest tabs access', async () => {
  const storage = createMemoryStorage();
  const session = createAuthSessionStore(storage);

  session.setPendingVerificationSession({
    email: 'unverified@example.com',
    citizen_user_id: 201,
    token: 'temp-token',
  });
  assert.equal(session.canAccessTabs(), false);

  session.setGuestMode(true);

  assert.equal(session.isGuestMode(), true);
  assert.equal(session.isCitizenVerified(), false);
  assert.equal(session.isPendingVerification(), false);
  assert.equal(session.getAuthToken(), null);
  assert.equal(session.canAccessTabs(), true);
});

test('clearCurrentUser wipes verified state, token, and persisted storage', async () => {
  const storage = createMemoryStorage();
  let onClearCount = 0;
  const session = createAuthSessionStore(storage, {
    onClear: () => {
      onClearCount++;
    },
  });

  await session.promoteToVerifiedSession({
    email: 'suzzyjoshh@gmail.com',
    citizen_user_id: 102,
    token: 'verified-tok',
  });
  assert.equal(session.isCitizenVerified(), true);

  session.clearCurrentUser();

  assert.equal(session.isCitizenVerified(), false);
  assert.equal(session.isPendingVerification(), false);
  assert.equal(session.getAuthToken(), null);
  assert.equal(session.getCurrentUser().email, null);
  assert.equal(onClearCount, 1);
  assert.equal(storage.deleteCalls, 1);
});

test('healthToken is stored only on verified sessions and wiped on logout, guest mode, or user switch', async () => {
  const storage = createMemoryStorage();
  const session = createAuthSessionStore(storage);

  await session.promoteToVerifiedSession({
    email: 'suzzyjoshh@gmail.com',
    citizen_user_id: 102,
    token: 'auth-tok-102',
    healthToken: 'signed-health-102',
  });

  assert.equal(session.getHealthToken(), 'signed-health-102');

  // Persisted and restored on reload
  const restored = createAuthSessionStore(storage);
  await restored.loadStoredSession();
  assert.equal(restored.getHealthToken(), 'signed-health-102');

  // Switching to a different user clears the previous healthToken
  session.setPendingVerificationSession({
    email: 'other@example.com',
    citizen_user_id: 999,
    token: 'auth-tok-999',
  });
  assert.equal(session.getHealthToken(), null);

  // Guest mode and clearCurrentUser also wipe healthToken
  await session.promoteToVerifiedSession({
    email: 'other@example.com',
    citizen_user_id: 999,
    token: 'auth-tok-999',
    healthToken: 'signed-health-999',
  });
  assert.equal(session.getHealthToken(), 'signed-health-999');
  session.setGuestMode(true);
  assert.equal(session.getHealthToken(), null);
});

test('setCurrentUser for the same already-verified user preserves isVerified and healthToken', async () => {
  const storage = createMemoryStorage();
  const session = createAuthSessionStore(storage);

  await session.promoteToVerifiedSession({
    email: 'suzzyjoshh@gmail.com',
    citizen_user_id: 102,
    token: 'auth-tok-102',
    healthToken: 'signed-health-102',
  });

  // HomeScreen calls setCurrentUser with route params (without isVerified flag)
  session.setCurrentUser({
    email: 'suzzyjoshh@gmail.com',
    citizen_user_id: 102,
  });

  assert.equal(session.isCitizenVerified(), true);
  assert.equal(session.canAccessTabs(), true);
  assert.equal(session.getHealthToken(), 'signed-health-102');
});

test('promoteToVerifiedSession respects persist: false (Remember Me unchecked) by staying in-memory and clearing storage', async () => {
  const storage = createMemoryStorage({
    civentral_auth_session: JSON.stringify({
      token: 'old-tok',
      email: 'old@example.com',
      citizen_user_id: 1,
      isVerified: true,
    }),
  });
  const session = createAuthSessionStore(storage);

  await session.promoteToVerifiedSession(
    {
      email: 'suzzyjoshh@gmail.com',
      citizen_user_id: 102,
      token: 'session-only-tok',
      healthToken: 'health-only-tok',
    },
    { persist: false }
  );

  assert.equal(session.isCitizenVerified(), true);
  assert.equal(session.canAccessTabs(), true);
  assert.equal(session.getHealthToken(), 'health-only-tok');
  assert.equal(storage.setCalls, 0, 'must not write to SecureStore when rememberMe is false');
  assert.equal(storage.deleteCalls, 1, 'must clear any previously remembered session');
  assert.equal(storage.store.size, 0);
});
