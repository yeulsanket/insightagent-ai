import Papa from 'papaparse';
import ExcelJS from 'exceljs';
import { AppError } from '../middleware/errorHandler.js';

export const MAX_STORED_ROWS = 50000;

export function isNullish(val) {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  if (typeof val === 'string') {
    const t = val.trim().toLowerCase();
    return t === '' || t === 'null' || t === 'nan' || t === 'n/a' || t === 'na' || t === 'undefined';
  }
  return false;
}

function round(num, digits = 4) {
  if (!Number.isFinite(num)) return 0;
  const factor = 10 ** digits;
  return Math.round(num * factor) / factor;
}

const FORBIDDEN_HEADER_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeHeaders(rawHeaders) {
  const seen = new Map();
  return rawHeaders.map((h, idx) => {
    const base = String(h ?? '').replace(/^\uFEFF/, '').trim() || `column_${idx + 1}`;
    let clean = base.replace(/[.$]/g, '_'); // MongoDB safe field names
    if (FORBIDDEN_HEADER_KEYS.has(clean.toLowerCase())) {
      clean = `col_${clean}`;
    }
    const count = seen.get(clean) || 0;
    seen.set(clean, count + 1);
    return count === 0 ? clean : `${clean}_${count + 1}`;
  });
}

function coercePrimitive(val) {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString();
  if (typeof val === 'object') {
    // Handle ExcelJS formula/hyperlink/richText cell objects gracefully
    if ('result' in val && val.result !== undefined) return coercePrimitive(val.result);
    if ('text' in val && typeof val.text === 'string') return val.text;
    if (Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || '').join('');
    }
    return JSON.stringify(val);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (isNullish(trimmed)) return null;
    if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === 'true';
    // Numeric coercion (handles optional commas like 1,200.50)
    const stripped = trimmed.replace(/,/g, '');
    if (/^-?\d+(\.\d+)?$/.test(stripped) && stripped.length < 18) {
      const n = Number(stripped);
      if (Number.isFinite(n)) return n;
    }
    return trimmed;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  return val;
}

function normalizeRecords(rawRows) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new AppError('Uploaded file contains no data rows.', 400, 'EMPTY_DATASET');
  }

  const keySet = new Set();
  for (const row of rawRows.slice(0, 500)) {
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      for (const k of Object.keys(row)) keySet.add(k);
    }
  }
  const originalKeys = [...keySet];
  if (originalKeys.length === 0) {
    throw new AppError('Could not detect any columns in the uploaded file.', 400, 'NO_COLUMNS');
  }

  const safeHeaders = sanitizeHeaders(originalKeys);
  const keyMap = originalKeys.map((orig, i) => ({ orig, safe: safeHeaders[i] }));

  const truncated = rawRows.length > MAX_STORED_ROWS;
  const slice = truncated ? rawRows.slice(0, MAX_STORED_ROWS) : rawRows;

  const rows = [];
  for (const raw of slice) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const obj = {};
    let hasValue = false;
    for (const { orig, safe } of keyMap) {
      const v = coercePrimitive(raw[orig]);
      obj[safe] = v;
      if (v !== null) hasValue = true;
    }
    if (hasValue) rows.push(obj);
  }

  if (rows.length === 0) {
    throw new AppError('All rows in the uploaded file appear to be empty.', 400, 'EMPTY_DATASET');
  }

  return { headers: safeHeaders, rows, truncated };
}

export async function parseDatasetBuffer(buffer, fileType) {
  if (fileType === 'csv') {
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    const parsed = Papa.parse(text, {
      header: true,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
    });
    if (parsed.errors.length > 0 && (!parsed.data || parsed.data.length === 0)) {
      throw new AppError(
        `Failed to parse CSV: ${parsed.errors[0].message}`,
        400,
        'CSV_PARSE_ERROR'
      );
    }
    return normalizeRecords(parsed.data);
  }

  if (fileType === 'json') {
    let json;
    try {
      json = JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/, ''));
    } catch {
      throw new AppError('Invalid JSON file. Could not parse content.', 400, 'JSON_PARSE_ERROR');
    }
    let records = json;
    if (!Array.isArray(records) && records && typeof records === 'object') {
      const firstArrayKey = Object.keys(records).find((k) => Array.isArray(records[k]));
      if (firstArrayKey) records = records[firstArrayKey];
      else records = [records];
    }
    return normalizeRecords(records);
  }

  if (fileType === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer);
    } catch {
      throw new AppError('Invalid Excel (.xlsx) file.', 400, 'XLSX_PARSE_ERROR');
    }
    const worksheet = workbook.worksheets[0];
    if (!worksheet || worksheet.rowCount < 2) {
      throw new AppError(
        'Excel workbook must contain a header row and at least one data row.',
        400,
        'EMPTY_DATASET'
      );
    }
    const rawHeaders = [];
    const headerRow = worksheet.getRow(1);
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      rawHeaders[colNumber - 1] = cell.value ?? `column_${colNumber}`;
    });
    const safeHeaders = sanitizeHeaders(rawHeaders);

    const rows = [];
    let truncated = false;
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      if (rows.length >= MAX_STORED_ROWS) {
        truncated = true;
        return;
      }
      const obj = {};
      let hasValue = false;
      for (let i = 0; i < safeHeaders.length; i += 1) {
        const val = coercePrimitive(row.getCell(i + 1).value);
        obj[safeHeaders[i]] = val;
        if (val !== null) hasValue = true;
      }
      if (hasValue) rows.push(obj);
    });

    if (rows.length === 0) {
      throw new AppError('Excel sheet contains no non-empty data rows.', 400, 'EMPTY_DATASET');
    }
    return { headers: safeHeaders, rows, truncated };
  }

  throw new AppError(`Unsupported file type: ${fileType}`, 400, 'UNSUPPORTED_FILE_TYPE');
}

function isLikelyDateString(val) {
  if (typeof val !== 'string') return false;
  if (val.length < 6 || val.length > 35) return false;
  // Require date-like separators to avoid matching plain words/numbers
  if (!/[-/T:]/.test(val) || !/\d/.test(val)) return false;
  const ts = Date.parse(val);
  return Number.isFinite(ts);
}

function inferColumnType(nonNullValues) {
  if (nonNullValues.length === 0) return 'text';
  const sample = nonNullValues.slice(0, 500);
  const total = sample.length;

  let numCount = 0;
  let boolCount = 0;
  let dateCount = 0;

  for (const v of sample) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      numCount += 1;
    } else if (typeof v === 'boolean') {
      boolCount += 1;
    } else if (isLikelyDateString(v)) {
      dateCount += 1;
    }
  }

  if (numCount / total >= 0.85) return 'numeric';
  if (boolCount / total >= 0.9) return 'boolean';
  if (dateCount / total >= 0.8) return 'date';

  const uniqueRatio = new Set(nonNullValues.map((v) => String(v))).size / nonNullValues.length;
  const uniqueCount = new Set(nonNullValues.map((v) => String(v))).size;
  if (uniqueCount <= 30 || uniqueRatio <= 0.25) return 'categorical';

  return 'text';
}

function quantile(sorted, p) {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function buildHistogram(values, min, max, binCount = 8) {
  if (values.length === 0) return [];
  if (min === max) {
    return [{ label: String(round(min, 2)), min, max, count: values.length }];
  }
  const width = (max - min) / binCount;
  const bins = Array.from({ length: binCount }, (_, i) => {
    const bMin = min + i * width;
    const bMax = i === binCount - 1 ? max : min + (i + 1) * width;
    return {
      label: `${round(bMin, 1)}–${round(bMax, 1)}`,
      min: round(bMin, 2),
      max: round(bMax, 2),
      count: 0,
    };
  });

  for (const v of values) {
    let idx = Math.floor((v - min) / width);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx].count += 1;
  }
  return bins;
}

function pearsonCorrelation(pairs) {
  const n = pairs.length;
  if (n < 3) return 0;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  let sumY2 = 0;

  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
    sumY2 += y * y;
  }

  const num = n * sumXY - sumX * sumY;
  const den = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  if (den === 0 || !Number.isFinite(den)) return 0;
  return round(num / den, 4);
}

export function computeTopValues(nonNullValues, totalNonNull, limit = 10) {
  const counts = new Map();
  for (const v of nonNullValues) {
    const key = String(v);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([value, count]) => ({
      value,
      count,
      percent: totalNonNull > 0 ? round((count / totalNonNull) * 100, 1) : 0,
    }));
}

export function profileDataset(headers, rows) {
  const rowCount = rows.length;
  const columnCount = headers.length;
  const totalCells = Math.max(1, rowCount * columnCount);

  let totalNullCells = 0;
  let totalOutliers = 0;
  const issues = [];
  const numericColumns = [];

  // Duplicate row detection via canonical row signature
  const seenRowSigs = new Set();
  let duplicateRows = 0;
  for (const row of rows) {
    const sig = headers.map((h) => String(row[h] ?? '__NULL__')).join('\u0001');
    if (seenRowSigs.has(sig)) duplicateRows += 1;
    else seenRowSigs.add(sig);
  }

  if (duplicateRows > 0) {
    const dupPct = round((duplicateRows / Math.max(1, rowCount)) * 100, 1);
    issues.push({
      severity: dupPct >= 5 ? 'high' : 'medium',
      column: null,
      message: `${duplicateRows} duplicate rows detected (${dupPct}% of dataset).`,
      recommendation: 'Run "Drop Duplicates" to avoid double-counting in metrics and AI insights.',
    });
  }

  const columns = headers.map((name) => {
    const nonNullValues = [];
    let nullCount = 0;

    for (const row of rows) {
      const val = row[name];
      if (isNullish(val)) nullCount += 1;
      else nonNullValues.push(val);
    }

    totalNullCells += nullCount;
    const nullPercent = round((nullCount / Math.max(1, rowCount)) * 100, 2);
    const uniqueValues = new Set(nonNullValues.map((v) => String(v)));
    const uniqueCount = uniqueValues.size;
    const inferredType = inferColumnType(nonNullValues);
    const sampleValues = nonNullValues.slice(0, 5);

    if (nullPercent > 0) {
      issues.push({
        severity: nullPercent >= 20 ? 'high' : nullPercent >= 5 ? 'medium' : 'low',
        column: name,
        message: `"${name}" has ${nullCount} missing values (${nullPercent}%).`,
        recommendation:
          inferredType === 'numeric'
            ? `Impute missing values in "${name}" using median or mean.`
            : `Fill missing values in "${name}" using mode or drop incomplete rows.`,
      });
    }

    if (uniqueCount <= 1 && nonNullValues.length > 1) {
      issues.push({
        severity: 'low',
        column: name,
        message: `"${name}" has constant values (zero variance).`,
        recommendation: 'Constant columns rarely add predictive value during analysis.',
      });
    }

    const stats = {};

    if (inferredType === 'numeric') {
      const nums = nonNullValues
        .map((v) => (typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''))))
        .filter((n) => Number.isFinite(n));

      if (nums.length > 0) {
        const sorted = [...nums].sort((a, b) => a - b);
        const min = sorted[0];
        const max = sorted[sorted.length - 1];
        const sum = nums.reduce((acc, n) => acc + n, 0);
        const mean = sum / nums.length;
        const median = quantile(sorted, 0.5);
        const q1 = quantile(sorted, 0.25);
        const q3 = quantile(sorted, 0.75);
        const iqr = q3 - q1;

        const variance =
          nums.length > 1
            ? nums.reduce((acc, n) => acc + (n - mean) ** 2, 0) / (nums.length - 1)
            : 0;
        const stdDev = Math.sqrt(variance);

        const lowerBound = q1 - 1.5 * iqr;
        const upperBound = q3 + 1.5 * iqr;
        const outlierCount =
          iqr > 0 ? nums.filter((n) => n < lowerBound || n > upperBound).length : 0;

        totalOutliers += outlierCount;
        if (outlierCount > 0) {
          const outPct = round((outlierCount / nums.length) * 100, 1);
          issues.push({
            severity: outPct >= 5 ? 'medium' : 'low',
            column: name,
            message: `"${name}" has ${outlierCount} statistical outliers (${outPct}% via IQR rule).`,
            recommendation: `Review extreme values in "${name}" before averaging; median is safer than mean.`,
          });
        }

        stats.min = round(min, 4);
        stats.max = round(max, 4);
        stats.mean = round(mean, 4);
        stats.median = round(median, 4);
        stats.stdDev = round(stdDev, 4);
        stats.q1 = round(q1, 4);
        stats.q3 = round(q3, 4);
        stats.iqr = round(iqr, 4);
        stats.outlierCount = outlierCount;
        stats.histogram = buildHistogram(nums, min, max, 8);
        numericColumns.push(name);
      }
    } else if (inferredType === 'categorical' || inferredType === 'boolean') {
      stats.topValues = computeTopValues(nonNullValues, nonNullValues.length, 10);
    } else {
      stats.topValues = computeTopValues(nonNullValues, nonNullValues.length, 5);
    }

    return {
      name,
      inferredType,
      nullCount,
      nullPercent,
      uniqueCount,
      sampleValues,
      stats,
    };
  });

  // Correlation matrix for up to top 10 numeric columns
  const corrLabels = numericColumns.slice(0, 10);
  const matrix = [];
  const topPairs = [];

  for (let i = 0; i < corrLabels.length; i += 1) {
    const rowArr = [];
    for (let j = 0; j < corrLabels.length; j += 1) {
      if (i === j) {
        rowArr.push(1);
        continue;
      }
      const colA = corrLabels[i];
      const colB = corrLabels[j];
      const pairs = [];
      for (const r of rows) {
        const a = r[colA];
        const b = r[colB];
        if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b)) {
          pairs.push([a, b]);
        }
      }
      const corr = pearsonCorrelation(pairs);
      rowArr.push(corr);
      if (j > i) {
        topPairs.push({ colA, colB, value: corr });
      }
    }
    matrix.push(rowArr);
  }

  topPairs.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));

  // Deterministic Data Quality Score (0–100)
  const completeness = round(Math.max(0, 100 - (totalNullCells / totalCells) * 100), 1);
  const uniqueness = round(Math.max(0, 100 - (duplicateRows / Math.max(1, rowCount)) * 100), 1);
  const numericCellCount = Math.max(1, numericColumns.length * rowCount);
  const validity = round(
    numericColumns.length > 0
      ? Math.max(0, 100 - Math.min(100, (totalOutliers / numericCellCount) * 200))
      : 100,
    1
  );
  const score = round(completeness * 0.5 + uniqueness * 0.3 + validity * 0.2, 1);

  const severityOrder = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return {
    rowCount,
    columnCount,
    columns,
    quality: {
      score,
      completeness,
      uniqueness,
      validity,
      duplicateRows,
      totalNullCells,
      totalOutliers,
      issues: issues.slice(0, 25),
    },
    correlations: {
      labels: corrLabels,
      matrix,
      topPairs: topPairs.slice(0, 10),
    },
  };
}

export function applyCleaningAction(headers, rows, columnProfiles, { action, column, value }) {
  let affectedRows = 0;
  let updatedRows = rows.map((r) => ({ ...r }));
  let note = '';

  const targetColumns = column ? [column] : headers;
  if (column && !headers.includes(column)) {
    throw new AppError(`Column "${column}" does not exist in this dataset.`, 400, 'INVALID_COLUMN');
  }

  if (action === 'drop_duplicates') {
    const seen = new Set();
    const kept = [];
    for (const row of updatedRows) {
      const sig = headers.map((h) => String(row[h] ?? '__NULL__')).join('\u0001');
      if (seen.has(sig)) {
        affectedRows += 1;
      } else {
        seen.add(sig);
        kept.push(row);
      }
    }
    updatedRows = kept;
    note = `Removed ${affectedRows} duplicate row(s).`;
  } else if (action === 'trim_strings') {
    for (const row of updatedRows) {
      let rowChanged = false;
      for (const col of targetColumns) {
        if (typeof row[col] === 'string') {
          const trimmed = row[col].trim().replace(/\s+/g, ' ');
          if (trimmed !== row[col]) {
            row[col] = trimmed;
            rowChanged = true;
          }
        }
      }
      if (rowChanged) affectedRows += 1;
    }
    note = `Normalized whitespace in ${affectedRows} row(s).`;
  } else if (action === 'drop_null_rows') {
    const kept = updatedRows.filter((row) => {
      const hasNull = targetColumns.some((col) => isNullish(row[col]));
      if (hasNull) affectedRows += 1;
      return !hasNull;
    });
    if (kept.length === 0) {
      throw new AppError(
        'Cannot drop rows because it would leave the dataset empty.',
        400,
        'CLEAN_WOULD_EMPTY_DATASET'
      );
    }
    updatedRows = kept;
    note = column
      ? `Dropped ${affectedRows} row(s) missing "${column}".`
      : `Dropped ${affectedRows} incomplete row(s).`;
  } else if (action === 'fill_nulls_mean' || action === 'fill_nulls_median') {
    const metric = action === 'fill_nulls_mean' ? 'mean' : 'median';
    const numericCols = columnProfiles.filter(
      (c) => targetColumns.includes(c.name) && c.inferredType === 'numeric' && c.stats?.[metric] !== undefined
    );
    if (numericCols.length === 0) {
      throw new AppError(
        `No numeric column found to impute with ${metric}.`,
        400,
        'NO_NUMERIC_COLUMN'
      );
    }
    for (const colProfile of numericCols) {
      const fillVal = colProfile.stats[metric];
      for (const row of updatedRows) {
        if (isNullish(row[colProfile.name])) {
          row[colProfile.name] = fillVal;
          affectedRows += 1;
        }
      }
    }
    note = `Filled ${affectedRows} missing cell(s) using ${metric}.`;
  } else if (action === 'fill_nulls_mode') {
    for (const col of targetColumns) {
      const counts = new Map();
      for (const row of updatedRows) {
        if (!isNullish(row[col])) {
          const key = String(row[col]);
          counts.set(key, { raw: row[col], count: (counts.get(key)?.count || 0) + 1 });
        }
      }
      if (counts.size === 0) continue;
      const modeEntry = [...counts.values()].sort((a, b) => b.count - a.count)[0];
      for (const row of updatedRows) {
        if (isNullish(row[col])) {
          row[col] = modeEntry.raw;
          affectedRows += 1;
        }
      }
    }
    note = `Filled ${affectedRows} missing cell(s) using column mode.`;
  } else if (action === 'fill_nulls_value') {
    if (value === undefined) {
      throw new AppError('Provide a replacement value for fill_nulls_value.', 400, 'MISSING_VALUE');
    }
    for (const col of targetColumns) {
      for (const row of updatedRows) {
        if (isNullish(row[col])) {
          row[col] = value;
          affectedRows += 1;
        }
      }
    }
    note = `Filled ${affectedRows} missing cell(s) with "${value}".`;
  }

  return { updatedRows, affectedRows, note };
}

function escapeCsvFormula(val) {
  if (typeof val === 'string' && /^[=+\-@\t\r]/.test(val)) {
    return `'${val}`;
  }
  return val ?? '';
}

export function rowsToCsv(headers, rows) {
  const safeRows = rows.map((row) => {
    const out = {};
    for (const h of headers) {
      out[h] = escapeCsvFormula(row[h]);
    }
    return out;
  });
  return Papa.unparse({ fields: headers, data: safeRows });
}
