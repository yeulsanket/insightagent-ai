function isNullish(val) {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  if (typeof val === 'string') {
    const t = val.trim().toLowerCase();
    return t === '' || t === 'null' || t === 'nan' || t === 'n/a' || t === 'na' || t === 'undefined';
  }
  return false;
}

function round(num, digits = 2) {
  if (!Number.isFinite(num)) return 0;
  const f = 10 ** digits;
  return Math.round(num * f) / f;
}

function toNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const n = Number(val.replace(/,/g, '').trim());
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function computeAgg(values, agg) {
  if (agg === 'count') return values.length;
  const nums = values.map(toNumber).filter((n) => n !== null);
  if (nums.length === 0) return 0;
  if (agg === 'sum') return round(nums.reduce((a, b) => a + b, 0));
  if (agg === 'avg') return round(nums.reduce((a, b) => a + b, 0) / nums.length);
  if (agg === 'min') return round(Math.min(...nums));
  if (agg === 'max') return round(Math.max(...nums));
  return round(nums.reduce((a, b) => a + b, 0));
}

function findColumn(dataset, name) {
  if (!name) return null;
  const exact = dataset.columns.find((c) => c.name === name);
  if (exact) return exact;
  const lower = String(name).toLowerCase();
  return dataset.columns.find((c) => c.name.toLowerCase() === lower) || null;
}

export const TOOL_CATALOG = [
  {
    name: 'get_dataset_summary',
    description:
      'Returns high-level overview of the dataset: row count, column types, quality score, issues, and top correlations.',
    parameters: {},
  },
  {
    name: 'group_by_aggregate',
    description:
      'Groups rows by a categorical/date/text column and computes sum, avg, count, min, or max of a numeric metric column.',
    parameters: {
      groupBy: 'string (column name)',
      metric: 'string (numeric column name, optional for count)',
      agg: "'sum' | 'avg' | 'count' | 'min' | 'max'",
      sortDir: "'desc' | 'asc' (default 'desc')",
      limit: 'number (default 10, max 20)',
    },
  },
  {
    name: 'top_or_bottom_rows',
    description: 'Returns top N or bottom N rows ordered by a numeric column.',
    parameters: {
      column: 'string (numeric column name)',
      direction: "'top' | 'bottom'",
      limit: 'number (default 5, max 15)',
    },
  },
  {
    name: 'filter_and_aggregate',
    description: 'Filters rows matching a condition and computes an aggregate metric on them.',
    parameters: {
      filterColumn: 'string',
      operator: "'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains'",
      value: 'string | number',
      metric: 'string (optional)',
      agg: "'sum' | 'avg' | 'count' | 'min' | 'max'",
    },
  },
  {
    name: 'compute_correlation',
    description: 'Computes exact Pearson correlation between two numeric columns.',
    parameters: {
      colA: 'string (numeric column)',
      colB: 'string (numeric column)',
    },
  },
  {
    name: 'detect_anomalies',
    description: 'Detects statistical outliers in a numeric column using the 1.5x IQR rule.',
    parameters: {
      column: 'string (numeric column)',
      limit: 'number (default 8)',
    },
  },
  {
    name: 'time_trend',
    description: 'Aggregates a metric over time using a date column grouped by day or month.',
    parameters: {
      dateColumn: 'string (date column)',
      metric: 'string (numeric column)',
      granularity: "'day' | 'month'",
      agg: "'sum' | 'avg' | 'count'",
    },
  },
  {
    name: 'value_distribution',
    description: 'Returns top category counts or histogram bins for a single column.',
    parameters: {
      column: 'string',
      limit: 'number (default 10)',
    },
  },
  {
    name: 'recommend_cleaning',
    description: 'Lists exact data quality issues (nulls, duplicates, outliers) and recommended cleaning actions.',
    parameters: {},
  },
];

export function executeTool(toolName, input = {}, dataset, rows) {
  switch (toolName) {
    case 'get_dataset_summary': {
      const numericCols = dataset.columns
        .filter((c) => c.inferredType === 'numeric')
        .map((c) => ({
          name: c.name,
          min: c.stats?.min,
          max: c.stats?.max,
          mean: c.stats?.mean,
          median: c.stats?.median,
          sum: round(
            rows.reduce((acc, r) => acc + (toNumber(r[c.name]) ?? 0), 0)
          ),
          outliers: c.stats?.outlierCount ?? 0,
        }));
      return {
        tool: toolName,
        rowCount: dataset.rowCount,
        columnCount: dataset.columnCount,
        version: dataset.version,
        qualityScore: dataset.quality.score,
        completeness: dataset.quality.completeness,
        uniqueness: dataset.quality.uniqueness,
        duplicateRows: dataset.quality.duplicateRows,
        totalNullCells: dataset.quality.totalNullCells,
        totalOutliers: dataset.quality.totalOutliers,
        numericSummary: numericCols,
        topCorrelations: (dataset.correlations?.topPairs || []).slice(0, 5),
        issues: (dataset.quality?.issues || []).slice(0, 5),
      };
    }

    case 'group_by_aggregate': {
      const groupCol =
        findColumn(dataset, input.groupBy) ||
        dataset.columns.find((c) => c.inferredType === 'categorical') ||
        dataset.columns[0];
      const metricCol =
        findColumn(dataset, input.metric) ||
        dataset.columns.find((c) => c.inferredType === 'numeric');
      const agg = ['sum', 'avg', 'count', 'min', 'max'].includes(input.agg)
        ? input.agg
        : metricCol
          ? 'sum'
          : 'count';
      const limit = Math.min(20, Math.max(1, Number(input.limit) || 10));
      const sortDir = input.sortDir === 'asc' ? 'asc' : 'desc';

      if (!groupCol) {
        return { tool: toolName, error: 'No valid groupBy column found.' };
      }

      const groups = new Map();
      for (const row of rows) {
        const key = isNullish(row[groupCol.name]) ? '(Missing)' : String(row[groupCol.name]);
        if (!groups.has(key)) groups.set(key, []);
        if (agg === 'count' || !metricCol) {
          groups.get(key).push(1);
        } else {
          const val = toNumber(row[metricCol.name]);
          if (val !== null) groups.get(key).push(val);
        }
      }

      const aggregated = [...groups.entries()].map(([label, vals]) => ({
        [groupCol.name]: label,
        value: agg === 'count' || !metricCol ? vals.length : computeAgg(vals, agg),
        rowCount: vals.length,
      }));

      aggregated.sort((a, b) => (sortDir === 'asc' ? a.value - b.value : b.value - a.value));
      const results = aggregated.slice(0, limit);
      const total = round(aggregated.reduce((acc, g) => acc + g.value, 0));

      return {
        tool: toolName,
        groupBy: groupCol.name,
        metric: metricCol?.name || 'rows',
        agg,
        totalAcrossGroups: total,
        groupCount: aggregated.length,
        results,
      };
    }

    case 'top_or_bottom_rows': {
      const col =
        findColumn(dataset, input.column) ||
        dataset.columns.find((c) => c.inferredType === 'numeric');
      if (!col) return { tool: toolName, error: 'No numeric column found for ranking.' };
      const direction = input.direction === 'bottom' ? 'bottom' : 'top';
      const limit = Math.min(15, Math.max(1, Number(input.limit) || 5));

      const valid = rows.filter((r) => toNumber(r[col.name]) !== null);
      valid.sort((a, b) => {
        const diff = toNumber(a[col.name]) - toNumber(b[col.name]);
        return direction === 'bottom' ? diff : -diff;
      });

      const pickCols = dataset.columns.slice(0, 6).map((c) => c.name);
      if (!pickCols.includes(col.name)) pickCols.push(col.name);

      const selected = valid.slice(0, limit).map((row) => {
        const obj = {};
        for (const c of pickCols) obj[c] = row[c] ?? null;
        return obj;
      });

      return {
        tool: toolName,
        column: col.name,
        direction,
        limit,
        results: selected,
      };
    }

    case 'filter_and_aggregate': {
      const filterCol = findColumn(dataset, input.filterColumn);
      if (!filterCol) return { tool: toolName, error: 'Filter column not found.' };
      const metricCol =
        findColumn(dataset, input.metric) ||
        dataset.columns.find((c) => c.inferredType === 'numeric');
      const agg = ['sum', 'avg', 'count', 'min', 'max'].includes(input.agg) ? input.agg : 'count';
      const op = input.operator || 'eq';
      const target = input.value;

      const matched = rows.filter((row) => {
        const cell = row[filterCol.name];
        if (isNullish(cell)) return false;
        const nCell = toNumber(cell);
        const nTarget = toNumber(target);
        if (op === 'contains') {
          return String(cell).toLowerCase().includes(String(target).toLowerCase());
        }
        if (nCell !== null && nTarget !== null) {
          if (op === 'eq') return nCell === nTarget;
          if (op === 'neq') return nCell !== nTarget;
          if (op === 'gt') return nCell > nTarget;
          if (op === 'gte') return nCell >= nTarget;
          if (op === 'lt') return nCell < nTarget;
          if (op === 'lte') return nCell <= nTarget;
        }
        if (op === 'eq') return String(cell).toLowerCase() === String(target).toLowerCase();
        if (op === 'neq') return String(cell).toLowerCase() !== String(target).toLowerCase();
        return false;
      });

      const vals = metricCol ? matched.map((r) => r[metricCol.name]).filter((v) => !isNullish(v)) : matched;
      return {
        tool: toolName,
        filterColumn: filterCol.name,
        operator: op,
        value: target,
        matchedRows: matched.length,
        matchPercent: round((matched.length / Math.max(1, rows.length)) * 100, 1),
        metric: metricCol?.name || 'rows',
        agg,
        result: metricCol && agg !== 'count' ? computeAgg(vals, agg) : matched.length,
      };
    }

    case 'compute_correlation': {
      const numericCols = dataset.columns.filter((c) => c.inferredType === 'numeric');
      const colA = findColumn(dataset, input.colA) || numericCols[0];
      const colB = findColumn(dataset, input.colB) || numericCols[1];
      if (!colA || !colB || colA.name === colB.name) {
        return { tool: toolName, error: 'Need two distinct numeric columns for correlation.' };
      }

      const pairs = [];
      for (const r of rows) {
        const a = toNumber(r[colA.name]);
        const b = toNumber(r[colB.name]);
        if (a !== null && b !== null) pairs.push([a, b]);
      }

      const n = pairs.length;
      if (n < 3) return { tool: toolName, error: 'Not enough paired numeric values.' };

      let sx = 0, sy = 0, sxy = 0, sx2 = 0, sy2 = 0;
      for (const [x, y] of pairs) {
        sx += x; sy += y; sxy += x * y; sx2 += x * x; sy2 += y * y;
      }
      const den = Math.sqrt((n * sx2 - sx * sx) * (n * sy2 - sy * sy));
      const rVal = den === 0 ? 0 : round((n * sxy - sx * sy) / den, 4);
      const abs = Math.abs(rVal);
      const strength =
        abs >= 0.7 ? 'strong' : abs >= 0.4 ? 'moderate' : abs >= 0.2 ? 'weak' : 'negligible';

      return {
        tool: toolName,
        colA: colA.name,
        colB: colB.name,
        pearsonR: rVal,
        direction: rVal >= 0 ? 'positive' : 'negative',
        strength,
        pairedRows: n,
        samplePoints: pairs.slice(0, 60).map(([x, y]) => ({ x, y })),
      };
    }

    case 'detect_anomalies': {
      const col =
        findColumn(dataset, input.column) ||
        dataset.columns.find((c) => c.inferredType === 'numeric' && (c.stats?.outlierCount || 0) > 0) ||
        dataset.columns.find((c) => c.inferredType === 'numeric');
      if (!col || !col.stats || col.stats.q1 === undefined) {
        return { tool: toolName, error: 'No numeric column available for outlier detection.' };
      }

      const limit = Math.min(15, Math.max(1, Number(input.limit) || 8));
      const { q1, q3, iqr } = col.stats;
      const lower = round(q1 - 1.5 * iqr);
      const upper = round(q3 + 1.5 * iqr);

      const outliers = [];
      for (let i = 0; i < rows.length; i += 1) {
        const val = toNumber(rows[i][col.name]);
        if (val !== null && iqr > 0 && (val < lower || val > upper)) {
          const labelCol = dataset.columns.find((c) => c.inferredType === 'categorical' || c.inferredType === 'text');
          outliers.push({
            rowNumber: i + 1,
            label: labelCol ? String(rows[i][labelCol.name] ?? `Row ${i + 1}`) : `Row ${i + 1}`,
            value: val,
            side: val > upper ? 'high' : 'low',
          });
        }
      }

      return {
        tool: toolName,
        column: col.name,
        q1,
        q3,
        iqr,
        lowerBound: lower,
        upperBound: upper,
        outlierCount: outliers.length,
        outliers: outliers.slice(0, limit),
      };
    }

    case 'time_trend': {
      const dateCol =
        findColumn(dataset, input.dateColumn) ||
        dataset.columns.find((c) => c.inferredType === 'date');
      const metricCol =
        findColumn(dataset, input.metric) ||
        dataset.columns.find((c) => c.inferredType === 'numeric');
      const agg = ['sum', 'avg', 'count'].includes(input.agg) ? input.agg : 'sum';
      const granularity = input.granularity === 'month' ? 'month' : 'day';

      if (!dateCol) return { tool: toolName, error: 'No date column detected in this dataset.' };

      const buckets = new Map();
      for (const row of rows) {
        const rawDate = row[dateCol.name];
        const ts = Date.parse(String(rawDate || ''));
        if (!Number.isFinite(ts)) continue;
        const iso = new Date(ts).toISOString();
        const key = granularity === 'month' ? iso.slice(0, 7) : iso.slice(0, 10);
        if (!buckets.has(key)) buckets.set(key, []);
        if (agg === 'count' || !metricCol) buckets.get(key).push(1);
        else {
          const val = toNumber(row[metricCol.name]);
          if (val !== null) buckets.get(key).push(val);
        }
      }

      const points = [...buckets.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([period, vals]) => ({
          period,
          value: agg === 'count' || !metricCol ? vals.length : computeAgg(vals, agg),
        }));

      const peak = points.reduce(
        (best, p) => (!best || p.value > best.value ? p : best),
        null
      );

      return {
        tool: toolName,
        dateColumn: dateCol.name,
        metric: metricCol?.name || 'rows',
        granularity,
        agg,
        periodCount: points.length,
        peakPeriod: peak,
        points: points.slice(0, 40),
      };
    }

    case 'value_distribution': {
      const col = findColumn(dataset, input.column) || dataset.columns[0];
      if (!col) return { tool: toolName, error: 'Column not found.' };
      if (col.inferredType === 'numeric' && col.stats?.histogram) {
        return {
          tool: toolName,
          column: col.name,
          type: 'numeric',
          min: col.stats.min,
          max: col.stats.max,
          mean: col.stats.mean,
          median: col.stats.median,
          bins: col.stats.histogram,
        };
      }
      return {
        tool: toolName,
        column: col.name,
        type: col.inferredType,
        uniqueCount: col.uniqueCount,
        topValues: (col.stats?.topValues || []).slice(0, Math.min(20, Number(input.limit) || 10)),
      };
    }

    case 'recommend_cleaning': {
      return {
        tool: toolName,
        qualityScore: dataset.quality.score,
        duplicateRows: dataset.quality.duplicateRows,
        totalNullCells: dataset.quality.totalNullCells,
        totalOutliers: dataset.quality.totalOutliers,
        issues: dataset.quality.issues,
      };
    }

    default:
      return { tool: toolName, error: `Unknown tool: ${toolName}` };
  }
}
