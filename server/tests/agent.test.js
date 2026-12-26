import test from 'node:test';
import assert from 'node:assert/strict';
import { executeTool } from '../src/agents/tools.js';
import { profileDataset } from '../src/services/eda.service.js';

const headers = ['order_date', 'region', 'product', 'revenue', 'units', 'rating'];
const rows = [
  { order_date: '2026-01-01', region: 'West', product: 'Mouse', revenue: 300, units: 12, rating: 4.5 },
  { order_date: '2026-01-02', region: 'East', product: 'Keyboard', revenue: 600, units: 6, rating: 4.8 },
  { order_date: '2026-01-03', region: 'South', product: 'Server', revenue: 4200, units: 1, rating: 5.0 },
  { order_date: '2026-01-04', region: 'West', product: 'Monitor', revenue: 1200, units: 4, rating: 4.7 },
  { order_date: '2026-01-05', region: 'North', product: 'Lamp', revenue: 400, units: 8, rating: 4.1 },
];
const profile = profileDataset(headers, rows);
const dataset = {
  name: 'Unit Test Sales',
  version: 1,
  ...profile,
};

test('group_by_aggregate sums revenue by region accurately', () => {
  const out = executeTool(
    'group_by_aggregate',
    { groupBy: 'region', metric: 'revenue', agg: 'sum', sortDir: 'desc' },
    dataset,
    rows
  );
  assert.equal(out.results[0].region, 'South');
  assert.equal(out.results[0].value, 4200);
  assert.equal(out.totalAcrossGroups, 6700);
});

test('filter_and_aggregate filters numeric rows and computes exact count', () => {
  const out = executeTool(
    'filter_and_aggregate',
    { filterColumn: 'revenue', operator: 'gte', value: 1000, agg: 'count' },
    dataset,
    rows
  );
  assert.equal(out.matchedRows, 2);
});

test('compute_correlation returns exact Pearson r direction', () => {
  const out = executeTool(
    'compute_correlation',
    { colA: 'units', colB: 'revenue' },
    dataset,
    rows
  );
  assert.equal(out.direction, 'negative');
  assert.ok(out.pearsonR < 0);
});

test('detect_anomalies flags high outlier accurately', () => {
  const out = executeTool('detect_anomalies', { column: 'revenue' }, dataset, rows);
  assert.ok(out.outlierCount >= 1);
  assert.equal(out.outliers[0].value, 4200);
});

test('time_trend groups daily revenue chronologically', () => {
  const out = executeTool(
    'time_trend',
    { dateColumn: 'order_date', metric: 'revenue', granularity: 'day', agg: 'sum' },
    dataset,
    rows
  );
  assert.equal(out.periodCount, 5);
  assert.equal(out.peakPeriod.period, '2026-01-03');
  assert.equal(out.peakPeriod.value, 4200);
});
