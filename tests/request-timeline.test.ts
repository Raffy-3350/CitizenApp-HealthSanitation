import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildRequestTimeline } from '../src/features/services/request-timeline';

const ROOT = path.resolve(__dirname, '..');

test('buildRequestTimeline: unpaid pending sanitation permit highlights Treasury O.R. payment as next step', () => {
  const tl = buildRequestTimeline({
    id: 'SAN-2026-0001',
    category: 'SANITATION PERMIT',
    status: 'Pending',
    paid: false,
    certificateHint: 'Order of Payment SAN-2026-0001 (₱2,000.00) — Pay at City Treasury',
  });

  assert.equal(tl.steps.length, 4);
  assert.equal(tl.steps[0].state, 'done');
  assert.equal(tl.steps[1].state, 'current');
  assert.match(tl.nextStep, /treasury|payment|official receipt/i);
  assert.equal(tl.rejectionReason, null);
});

test('buildRequestTimeline: paid under-review sanitation permit highlights inspection step', () => {
  const tl = buildRequestTimeline({
    id: 'SAN-2026-0002',
    category: 'SANITATION PERMIT',
    status: 'Under Review',
    paid: true,
    inspectionDate: '2026-12-28',
    certificateHint: 'Paid via City Treasury (SAN-2026-0002 • OR# OR-12345)',
  });

  assert.equal(tl.steps[0].state, 'done');
  assert.equal(tl.steps[1].state, 'done');
  assert.equal(tl.steps[2].state, 'current');
  assert.match(tl.nextStep, /inspection|review/i);
});

test('buildRequestTimeline: rejected permit surfaces rejection reason and error state', () => {
  const tl = buildRequestTimeline({
    id: 'SAN-2026-0003',
    category: 'SANITATION PERMIT',
    status: 'Rejected',
    paid: true,
    rejectionReason: 'Incomplete water potability laboratory test certificate.',
    certificateHint: 'Paid via City Treasury',
  });

  const last = tl.steps[tl.steps.length - 1];
  assert.equal(last.state, 'error');
  assert.equal(tl.rejectionReason, 'Incomplete water potability laboratory test certificate.');
  assert.match(tl.nextStep, /re-apply|review the reason|new application/i);
});

test('buildRequestTimeline: completed wastewater request marks all steps done', () => {
  const tl = buildRequestTimeline({
    id: 'WW-2026-0010',
    category: 'WASTEWATER SERVICE',
    status: 'Completed',
  });

  assert.ok(tl.steps.every((s) => s.state === 'done'));
  assert.match(tl.nextStep, /completed/i);
});

test('citizen-health logic.ts includes rejectionReason and paid fields on mapped permits', () => {
  const logicSrc = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/citizen-health/logic.ts'),
    'utf8'
  );
  assert.match(logicSrc, /rejectionReason\?:/);
  assert.match(logicSrc, /rejectionReason:\s*row\.rejection_reason/);
  assert.match(logicSrc, /paid:\s*isPaid/);
});

test('details.tsx and TrackRequestsScreen.tsx wire buildRequestTimeline and rejection reason UI', () => {
  const detailsSrc = fs.readFileSync(path.join(ROOT, 'app/health/details.tsx'), 'utf8');
  const trackSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/services/TrackRequestsScreen.tsx'),
    'utf8'
  );
  assert.match(detailsSrc, /buildRequestTimeline/);
  assert.match(detailsSrc, /rejectionReason/);
  assert.match(trackSrc, /buildRequestTimeline/);
});
