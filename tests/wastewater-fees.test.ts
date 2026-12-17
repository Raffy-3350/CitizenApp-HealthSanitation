import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  calculateWastewaterFee,
  CITIZEN_WASTEWATER_SERVICES,
  WASTEWATER_FEE_SCHEDULE,
} from '../src/utils/wastewater-fees';

test('WASTEWATER_FEE_SCHEDULE matches /opt/lampp/htdocs/capstone/config/fee_structure.json 1-to-1', () => {
  const capstoneFees = JSON.parse(
    fs.readFileSync('/opt/lampp/htdocs/capstone/config/fee_structure.json', 'utf8')
  ) as Array<{ category: string; base_fee: number }>;

  assert.equal(WASTEWATER_FEE_SCHEDULE.length, capstoneFees.length);
  for (const capFee of capstoneFees) {
    const match = WASTEWATER_FEE_SCHEDULE.find((f) => f.category === capFee.category);
    assert.ok(match, `Missing Capstone category "${capFee.category}"`);
    assert.equal(match.baseFee, capFee.base_fee, `Base fee mismatch for "${capFee.category}"`);
  }
});

test('calculateWastewaterFee computes exact Capstone Revenue Code base_fee + 6% municipal tax = total', () => {
  const res = calculateWastewaterFee('Septic Tank Desludging (Residential)');
  assert.equal(res.baseFee, 1500);
  assert.equal(res.tax, 90);
  assert.equal(res.total, 1590);

  const comm = calculateWastewaterFee('Septic Tank Desludging (Commercial/Industrial)');
  assert.equal(comm.baseFee, 3500);
  assert.equal(comm.tax, 210);
  assert.equal(comm.total, 3710);

  const ind = calculateWastewaterFee('Industrial');
  assert.equal(ind.baseFee, 6000);
  assert.equal(ind.tax, 360);
  assert.equal(ind.total, 6360);

  const insp = calculateWastewaterFee('Septic Tank Compliance Inspection');
  assert.equal(insp.baseFee, 800);
  assert.equal(insp.tax, 48);
  assert.equal(insp.total, 848);

  const exempt = calculateWastewaterFee('Institutional (Public/LGU)');
  assert.equal(exempt.baseFee, 0);
  assert.equal(exempt.tax, 0);
  assert.equal(exempt.total, 0);
});

test('CITIZEN_WASTEWATER_SERVICES exposes only the 3 clean end-user options without internal LGU categories', () => {
  assert.deepEqual(
    CITIZEN_WASTEWATER_SERVICES.map((s) => s.category),
    [
      'Septic Tank Desludging (Residential)',
      'Septic Tank Desludging (Commercial/Industrial)',
      'Septic Tank Compliance Inspection',
    ]
  );
});
