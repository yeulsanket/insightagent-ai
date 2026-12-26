import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDaxMeasure } from '../src/services/powerbi.service.js';

const rows = [
  { region: 'South', revenue: 1000, profit: 300, order_id: 'O1' },
  { region: 'West', revenue: 2000, profit: 500, order_id: 'O2' },
  { region: 'South', revenue: 1000, profit: 200, order_id: 'O3' },
];

test('evaluateDaxMeasure computes SUM, AVERAGE, COUNT, DISTINCTCOUNT accurately', () => {
  assert.equal(evaluateDaxMeasure('SUM(revenue)', rows).value, 4000);
  assert.equal(evaluateDaxMeasure('AVERAGE(profit)', rows).value, 333.3333);
  assert.equal(evaluateDaxMeasure('COUNT(order_id)', rows).value, 3);
  assert.equal(evaluateDaxMeasure('DISTINCTCOUNT(region)', rows).value, 2);
});

test('evaluateDaxMeasure handles DIVIDE and nested arithmetic safely', () => {
  const margin = evaluateDaxMeasure('DIVIDE(SUM(profit), SUM(revenue)) * 100', rows);
  assert.equal(margin.error, null);
  assert.equal(margin.value, 25);

  // Division by zero must safely return 0
  const zero = evaluateDaxMeasure('DIVIDE(SUM(profit), 0)', rows);
  assert.equal(zero.value, 0);
});

test('evaluateDaxMeasure blocks unsafe injection strings', () => {
  const bad = evaluateDaxMeasure('process.exit(1)', rows);
  assert.ok(bad.error !== null);
});
