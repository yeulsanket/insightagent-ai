import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCleaningAction,
  parseDatasetBuffer,
  profileDataset,
  rowsToCsv,
} from '../src/services/eda.service.js';

const sampleCsv = [
  'region,product,units,revenue,rating',
  'West,Mouse,10,250,4.5',
  'East,Keyboard,5,425,4.8',
  'East,Keyboard,5,425,4.8',
  'North,Monitor,4,1200,',
  'South,Chair,3,780,4.6',
  'West,Server,1,9500,5.0',
  'North,Desk,6,1500,4.2',
  'South,Lamp,12,480,4.1',
].join('\n');

test('parseDatasetBuffer parses CSV and coerces types cleanly', async () => {
  const { headers, rows, truncated } = await parseDatasetBuffer(
    Buffer.from(sampleCsv, 'utf8'),
    'csv'
  );
  assert.deepEqual(headers, ['region', 'product', 'units', 'revenue', 'rating']);
  assert.equal(rows.length, 8);
  assert.equal(truncated, false);
  assert.equal(rows[0].units, 10);
  assert.equal(rows[3].rating, null);
});

test('profileDataset detects duplicates, nulls, IQR outliers, and correlations', async () => {
  const { headers, rows } = await parseDatasetBuffer(Buffer.from(sampleCsv, 'utf8'), 'csv');
  const profile = profileDataset(headers, rows);

  assert.equal(profile.rowCount, 8);
  assert.equal(profile.columnCount, 5);
  assert.equal(profile.quality.duplicateRows, 1);
  assert.equal(profile.quality.totalNullCells, 1);
  assert.ok(profile.quality.totalOutliers >= 1, 'Expected at least 1 outlier (Server revenue 9500)');
  assert.ok(profile.quality.score > 0 && profile.quality.score < 100);
  assert.ok(profile.correlations.labels.includes('revenue'));
  assert.ok(profile.correlations.topPairs.length > 0);
});

test('applyCleaningAction removes duplicates and imputes nulls accurately', async () => {
  const { headers, rows } = await parseDatasetBuffer(Buffer.from(sampleCsv, 'utf8'), 'csv');
  const initialProfile = profileDataset(headers, rows);

  const deduped = applyCleaningAction(headers, rows, initialProfile.columns, {
    action: 'drop_duplicates',
  });
  assert.equal(deduped.affectedRows, 1);
  assert.equal(deduped.updatedRows.length, 7);

  const midProfile = profileDataset(headers, deduped.updatedRows);
  const imputed = applyCleaningAction(headers, deduped.updatedRows, midProfile.columns, {
    action: 'fill_nulls_median',
    column: 'rating',
  });
  assert.equal(imputed.affectedRows, 1);

  const finalProfile = profileDataset(headers, imputed.updatedRows);
  assert.equal(finalProfile.quality.duplicateRows, 0);
  assert.equal(finalProfile.quality.totalNullCells, 0);
  assert.ok(finalProfile.quality.score > initialProfile.quality.score);
});

test('rowsToCsv neutralizes spreadsheet formula injection', () => {
  const csv = rowsToCsv(['note', 'amount'], [
    { note: '=HYPERLINK("http://evil")', amount: -25 },
    { note: 'safe text', amount: 100 },
  ]);
  assert.ok(csv.includes("'=HYPERLINK"), 'Formula cell should be prefixed with single quote');
  assert.ok(csv.includes('-25'), 'Negative numbers must remain intact');
});

test('parseDatasetBuffer sanitizes prototype-pollution and MongoDB operator headers', async () => {
  const maliciousCsv = [
    '__proto__,constructor,$ne,user.email',
    'a,b,c,d',
  ].join('\n');
  const { headers, rows } = await parseDatasetBuffer(
    Buffer.from(maliciousCsv, 'utf8'),
    'csv'
  );
  assert.ok(!headers.includes('__proto__'));
  assert.ok(!headers.includes('constructor'));
  assert.ok(headers.every((h) => !h.includes('$') && !h.includes('.')));
  assert.equal(rows.length, 1);
});
