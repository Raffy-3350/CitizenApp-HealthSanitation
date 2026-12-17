import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('LoginScreen, VerifyEmailScreen, and VerifyPhoneScreen all enforce checkCitizenLoginVerification before tabs', () => {
  for (const screen of [
    'src/features/auth/screens/LoginScreen.tsx',
    'src/features/auth/screens/VerifyEmailScreen.tsx',
    'src/features/auth/screens/VerifyPhoneScreen.tsx',
  ]) {
    const src = readRepoFile(screen);
    assert.match(
      src,
      /checkCitizenLoginVerification/,
      `${screen} must call checkCitizenLoginVerification`
    );
    assert.match(
      src,
      /promoteToVerifiedSession/,
      `${screen} must promote session only after verification passes`
    );
    assert.match(
      src,
      /VerificationRequiredModal/,
      `${screen} must render VerificationRequiredModal when unverified or unreachable`
    );
  }
});

test('TabLayout guards /(tabs) using AuthService.canAccessTabs() and redirects unverified non-guests to /(auth)', () => {
  const src = readRepoFile('app/(tabs)/_layout.tsx');
  assert.match(src, /AuthService\.canAccessTabs\(\)/);
  assert.match(src, /Redirect/);
  assert.match(src, /\/\(auth\)/);
});

test('VerifyCitizenScreen does not unconditionally return unverified users to /(tabs)', () => {
  const src = readRepoFile('src/features/identity/screens/VerifyCitizenScreen.tsx');
  assert.match(src, /AuthService\.isCitizenVerified\(\)/);
  assert.match(src, /AuthService\.clearCurrentUser\(\)/);
  assert.match(src, /\/\(auth\)/);
});

test('VerificationStatusGuards Pending/Under_Review guard returns unverified users to login or guest mode', () => {
  const src = readRepoFile('src/features/identity/verification/VerificationStatusGuards.tsx');
  assert.match(src, /Return to Login/);
  assert.match(src, /Continue as Guest/);
});

test('VerificationSuccessStep supports returning unverified users to login instead of dashboard', () => {
  const src = readRepoFile('src/features/identity/verification/VerificationSuccessStep.tsx');
  assert.match(src, /Return to Login/);
});

test('HomeScreen routes Health and Medical directly to /health instead of UnderDevelopmentModal', () => {
  const src = readRepoFile('src/features/dashboard/HomeScreen.tsx');
  assert.equal(
    src.includes('serviceName: "Health and Medical Clinic Services"'),
    false,
    'HomeScreen must not show UnderDevelopmentModal for Health and Medical'
  );
  assert.match(src, /router\.push\(\s*['"]\/health['"]/);
});

test('ProfileService calls get-profile.php directly without wasted /profile 405 CORS preflight', () => {
  const src = readRepoFile('src/services/profile-service.ts');
  assert.equal(
    src.includes('`${API_BASE_URL}/profile?'),
    false,
    'ProfileService must not hit dead /profile? endpoint before get-profile.php'
  );
  assert.match(src, /get-profile\.php/);
});

test('LoginScreen wires rememberMe state into promoteToVerifiedSession and app/index.tsx restores remembered verified sessions', () => {
  const loginSrc = readRepoFile('src/features/auth/screens/LoginScreen.tsx');
  assert.match(loginSrc, /persist:\s*rememberMe/);

  const indexSrc = readRepoFile('app/index.tsx');
  assert.match(indexSrc, /loadStoredSession/);
  assert.match(indexSrc, /isCitizenVerified/);
});
