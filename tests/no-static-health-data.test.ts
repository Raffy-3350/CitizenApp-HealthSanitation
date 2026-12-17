import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(__dirname, '..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('HealthServiceModals has no hardcoded fake US clinics or placeholder doctors and loads live doctors', () => {
  const src = readRepoFile('src/features/services/components/HealthServiceModals.tsx');
  for (const fake of [
    'Downtown Health Clinic',
    'Westside Medical Center',
    'Northgate Hospital',
    'Dr. Smith',
    'Dr. Jones',
    'Dr. Emily Chen',
  ]) {
    assert.equal(src.includes(fake), false, `HealthServiceModals must not hardcode "${fake}"`);
  }
  assert.match(src, /fetchPublicHealthData/);
});

test('ProfileService has no hardcoded fake family members or fake health records', () => {
  const src = readRepoFile('src/services/profile-service.ts');
  for (const fake of [
    'Maria Teresa Santos',
    'Lucas Gabriel Santos',
    'COVID-19 Bivalent Booster Vaccine',
    'Dr. Maria Clara Reyes',
    'Annual Sanitary & Medical Clearance Checkup',
  ]) {
    assert.equal(src.includes(fake), false, `ProfileService must not hardcode "${fake}"`);
  }
});

test('NotificationService has no hardcoded fake fallback alerts and integrates Supabase announcements', () => {
  const src = readRepoFile('src/services/notification-service.ts');
  for (const fake of ['Typhoon Weather Advisory #2', 'Business Permit E-Clearance Ready']) {
    assert.equal(src.includes(fake), false, `NotificationService must not hardcode "${fake}"`);
  }
  assert.match(src, /fetchPublicHealthData/);
});

test('TrackerScreen and AlertsScreen load live anonymized surveillance data instead of hardcoded case counts', () => {
  const tracker = readRepoFile('src/features/tracker/TrackerScreen.tsx');
  assert.equal(tracker.includes('casesCount: 14'), false, 'TrackerScreen must not hardcode casesCount: 14');
  assert.equal(tracker.includes('casesCount: 6'), false, 'TrackerScreen must not hardcode casesCount: 6');
  assert.match(tracker, /fetchPublicHealthData/);

  const alerts = readRepoFile('src/features/alerts/AlertsScreen.tsx');
  assert.equal(alerts.includes('cases: 14'), false, 'AlertsScreen must not hardcode cases: 14');
  assert.equal(alerts.includes('cases: 6'), false, 'AlertsScreen must not hardcode cases: 6');
  assert.match(alerts, /fetchPublicHealthData/);
});
