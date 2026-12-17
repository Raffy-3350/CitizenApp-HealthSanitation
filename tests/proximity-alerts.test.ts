import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateDistanceMeters,
  evaluateNearbyWarningZones,
  formatDistance,
} from '../src/utils/proximity-alerts';

const SAMPLE_ZONES = [
  {
    id: 'far-zone',
    name: 'Leptospirosis Risk',
    barangay: 'Far Barangay',
    latitude: 14.75,
    longitude: 121.05,
    risk: 'High' as const,
    casesCount: 8,
  },
  {
    id: 'near-zone-2',
    name: 'Rabies Risk',
    barangay: 'Barangay 8',
    latitude: 14.66,
    longitude: 120.97,
    risk: 'Moderate' as const,
    casesCount: 3,
  },
  {
    id: 'near-zone-1',
    name: 'Dengue Fever Risk',
    barangay: 'San Jose',
    latitude: 14.6515,
    longitude: 120.9685,
    risk: 'High' as const,
    casesCount: 10,
  },
];

test('calculateDistanceMeters computes accurate Haversine distance and formatDistance formats m/km', () => {
  const zero = calculateDistanceMeters(14.6507, 120.9679, 14.6507, 120.9679);
  assert.equal(Math.round(zero), 0);

  const dist = calculateDistanceMeters(14.6507, 120.9679, 14.6515, 120.9685);
  assert.ok(dist > 80 && dist < 150, `Expected ~110m, got ${dist}`);

  assert.equal(formatDistance(350), '350 m');
  assert.equal(formatDistance(1450), '1.5 km');
});

test('evaluateNearbyWarningZones filters to zones within radius, sorted closest-first', () => {
  const result = evaluateNearbyWarningZones(
    { latitude: 14.6507, longitude: 120.9679 },
    SAMPLE_ZONES,
    2000
  );

  assert.equal(result.isNearWarningZone, true);
  assert.equal(result.nearbyZones.length, 2);
  assert.equal(result.nearbyZones[0].id, 'near-zone-1');
  assert.equal(result.nearbyZones[1].id, 'near-zone-2');
  assert.equal(result.nearestZone?.id, 'near-zone-1');
  assert.ok(result.nearbyZones[0].distanceMeters < result.nearbyZones[1].distanceMeters);
});

test('evaluateNearbyWarningZones reports clear area when all zones are outside radius', () => {
  const result = evaluateNearbyWarningZones(
    { latitude: 14.55, longitude: 120.98 },
    SAMPLE_ZONES,
    2000
  );

  assert.equal(result.isNearWarningZone, false);
  assert.equal(result.nearbyZones.length, 0);
  assert.ok(result.nearestZone !== null);
  assert.ok(result.nearestZone.distanceMeters > 2000);
});

test('evaluateNearbyWarningZones handles missing user coordinates safely', () => {
  const result = evaluateNearbyWarningZones(null, SAMPLE_ZONES, 2000);
  assert.equal(result.isNearWarningZone, false);
  assert.equal(result.nearbyZones.length, 0);
  assert.equal(result.nearestZone, null);
});

test('parseMapPinMessage validates tap-to-pin payloads from WebView and web iframe', async () => {
  const mod = await import('../src/utils/proximity-alerts');
  assert.equal(typeof mod.parseMapPinMessage, 'function');

  assert.deepEqual(
    mod.parseMapPinMessage(JSON.stringify({ type: 'pin_location', latitude: 14.6589, longitude: 120.9732 })),
    { latitude: 14.6589, longitude: 120.9732 }
  );
  assert.deepEqual(
    mod.parseMapPinMessage({ type: 'pin_location', latitude: 14.7497, longitude: 121.0372 }),
    { latitude: 14.7497, longitude: 121.0372 }
  );
  assert.equal(mod.parseMapPinMessage({ type: 'other', latitude: 14.6, longitude: 120.9 }), null);
  assert.equal(mod.parseMapPinMessage({ type: 'pin_location', latitude: 999, longitude: 120.9 }), null);
  assert.equal(mod.parseMapPinMessage('invalid-json'), null);
});

test('shouldAcceptGpsUpdate ignores GPS updates while manual pin is active and prefers tighter accuracy', async () => {
  const mod = await import('../src/utils/proximity-alerts');
  assert.equal(typeof mod.shouldAcceptGpsUpdate, 'function');

  assert.equal(mod.shouldAcceptGpsUpdate(null, 500, false), true);
  assert.equal(mod.shouldAcceptGpsUpdate(500, 15, false), true);
  assert.equal(mod.shouldAcceptGpsUpdate(15, 800, false), false);
  assert.equal(mod.shouldAcceptGpsUpdate(500, 10, true), false);
});

test('formatAccuracyLabel formats manual pin, GPS precision, and coarse IP estimates clearly', async () => {
  const mod = await import('../src/utils/proximity-alerts');
  assert.equal(typeof mod.formatAccuracyLabel, 'function');

  assert.equal(mod.formatAccuracyLabel(12, true), 'Pinned manually');
  assert.equal(mod.formatAccuracyLabel(12, false), 'GPS ±12 m');
  assert.equal(mod.formatAccuracyLabel(450, false), 'Approx ±450 m');
  assert.equal(mod.formatAccuracyLabel(1850, false), 'Approx ±1.9 km');
});
