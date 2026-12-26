import type { DatasetDetail } from '../types/dataset';
import type { Bar3DItem, Bubble3DPoint } from '../components/Interactive3DChart';

export interface PlaybookAction {
  priority: 'HIGH' | 'OPPORTUNITY' | 'WATCH';
  title: string;
  impact: string;
  action: string;
}

export interface BusinessSnapshot {
  primaryMetricName: string;
  profitMetricName: string | null;
  volumeMetricName: string | null;
  groupColName: string | null;
  secondaryGroupName: string | null;
  dateColName: string | null;
  isCurrency: boolean;
  totalPrimary: number;
  totalProfit: number | null;
  profitMarginPct: number | null;
  avgOrderValue: number;
  momGrowthPct: number | null;
  topSegment: { name: string; value: number; sharePct: number } | null;
  segmentBars3D: Bar3DItem[];
  productTop: Array<{ name: string; primary: number; profit: number; sharePct: number }>;
  comboByGroup: Array<{ name: string; primary: number; secondary: number; sharePct: number }>;
  radarData: Array<{ subject: string; score: number; volume: number }>;
  monthlyTrend: Array<{ period: string; primary: number; secondary: number }>;
  bubble3D: Bubble3DPoint[];
  bubbleLabels: { x: string; y: string; z: string };
  playbook: PlaybookAction[];
}

function toNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/,/g, '').trim());
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function round(n: number, d = 1) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

export function buildBusinessSnapshot(
  dataset: DatasetDetail,
  rows: Array<Record<string, unknown>>
): BusinessSnapshot {
  const numCols = dataset.columns.filter((c) => c.inferredType === 'numeric');
  const catCols = dataset.columns.filter((c) => c.inferredType === 'categorical');
  const dateCols = dataset.columns.filter((c) => c.inferredType === 'date');

  const primaryCol =
    numCols.find((c) => /revenue|sales|amount|gmv|turnover|income|total/i.test(c.name)) ||
    numCols[0];
  const profitCol =
    numCols.find((c) => c.name !== primaryCol?.name && /profit|margin|net|ebitda|earning/i.test(c.name)) ||
    null;
  const volumeCol =
    numCols.find((c) => c.name !== primaryCol?.name && c.name !== profitCol?.name && /units|qty|quantity|orders|count|price/i.test(c.name)) ||
    numCols.find((c) => c.name !== primaryCol?.name && c.name !== profitCol?.name) ||
    null;
  const discountCol = numCols.find((c) => /discount/i.test(c.name)) || null;
  const ratingCol = numCols.find((c) => /rating|score|nps/i.test(c.name)) || null;

  const primaryGroup =
    catCols.find((c) => /region|city|zone|state|country|area|territory|branch/i.test(c.name)) ||
    catCols[0] ||
    null;
  const secondaryGroup =
    catCols.find((c) => c.name !== primaryGroup?.name && /category|product|segment|channel|department/i.test(c.name)) ||
    catCols.find((c) => c.name !== primaryGroup?.name) ||
    null;
  const dateCol = dateCols[0] || null;

  const primaryName = primaryCol?.name || 'Records';
  const isCurrency = Boolean(
    primaryCol && /revenue|sales|amount|profit|price|cost|gmv|income|total/i.test(primaryName)
  );

  const totalPrimary = primaryCol
    ? round(rows.reduce((acc, r) => acc + (toNum(r[primaryCol.name]) ?? 0), 0), 2)
    : rows.length;
  const totalProfit = profitCol
    ? round(rows.reduce((acc, r) => acc + (toNum(r[profitCol.name]) ?? 0), 0), 2)
    : null;
  const profitMarginPct =
    totalProfit !== null && totalPrimary > 0 ? round((totalProfit / totalPrimary) * 100, 1) : null;
  const avgOrderValue = rows.length > 0 ? round(totalPrimary / rows.length, 2) : 0;

  // Group by primary segment
  const grpMap = new Map<string, { primary: number; secondary: number; volume: number; ratingSum: number; ratingCount: number }>();
  if (primaryGroup) {
    for (const r of rows) {
      const key = String(r[primaryGroup.name] ?? 'Other');
      const cur = grpMap.get(key) || { primary: 0, secondary: 0, volume: 0, ratingSum: 0, ratingCount: 0 };
      cur.primary += primaryCol ? (toNum(r[primaryCol.name]) ?? 0) : 1;
      cur.secondary += profitCol
        ? (toNum(r[profitCol.name]) ?? 0)
        : volumeCol
          ? (toNum(r[volumeCol.name]) ?? 0)
          : 0;
      cur.volume += volumeCol ? (toNum(r[volumeCol.name]) ?? 0) : 1;
      if (ratingCol) {
        const rv = toNum(r[ratingCol.name]);
        if (rv !== null) {
          cur.ratingSum += rv;
          cur.ratingCount += 1;
        }
      }
      grpMap.set(key, cur);
    }
  }

  const comboByGroup = [...grpMap.entries()]
    .map(([name, v]) => ({
      name,
      primary: round(v.primary, 2),
      secondary: round(v.secondary, 2),
      volume: round(v.volume, 1),
      sharePct: totalPrimary > 0 ? round((v.primary / totalPrimary) * 100, 1) : 0,
    }))
    .sort((a, b) => b.primary - a.primary)
    .slice(0, 10);

  const segmentBars3D: Bar3DItem[] = comboByGroup.map((g) => ({
    label: g.name,
    value: g.primary,
    secondary: g.sharePct,
  }));

  const maxGrpPrimary = Math.max(1, ...comboByGroup.map((g) => g.primary));
  const maxGrpVol = Math.max(1, ...comboByGroup.map((g) => g.volume));
  const radarData = comboByGroup.slice(0, 6).map((g) => ({
    subject: g.name.slice(0, 12),
    score: round((g.primary / maxGrpPrimary) * 100, 0),
    volume: round((g.volume / maxGrpVol) * 100, 0),
  }));

  // Secondary group / category breakdown (for Pareto / Top performers)
  const secMap = new Map<string, { primary: number; profit: number }>();
  if (secondaryGroup) {
    for (const r of rows) {
      const key = String(r[secondaryGroup.name] ?? 'Other');
      const cur = secMap.get(key) || { primary: 0, profit: 0 };
      cur.primary += primaryCol ? (toNum(r[primaryCol.name]) ?? 0) : 1;
      cur.profit += profitCol ? (toNum(r[profitCol.name]) ?? 0) : 0;
      secMap.set(key, cur);
    }
  }
  const productTop = [...secMap.entries()]
    .map(([name, v]) => ({
      name,
      primary: round(v.primary, 2),
      profit: round(v.profit, 2),
      sharePct: totalPrimary > 0 ? round((v.primary / totalPrimary) * 100, 1) : 0,
    }))
    .sort((a, b) => b.primary - a.primary)
    .slice(0, 8);

  // Monthly trend & MoM growth
  const monthMap = new Map<string, { primary: number; secondary: number }>();
  if (dateCol) {
    for (const r of rows) {
      const ts = Date.parse(String(r[dateCol.name] ?? ''));
      if (!Number.isFinite(ts)) continue;
      const period = new Date(ts).toISOString().slice(0, 7);
      const cur = monthMap.get(period) || { primary: 0, secondary: 0 };
      cur.primary += primaryCol ? (toNum(r[primaryCol.name]) ?? 0) : 1;
      cur.secondary += profitCol ? (toNum(r[profitCol.name]) ?? 0) : 0;
      monthMap.set(period, cur);
    }
  }
  const monthlyTrend = [...monthMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, v]) => ({
      period,
      primary: round(v.primary, 2),
      secondary: round(v.secondary, 2),
    }));

  let momGrowthPct: number | null = null;
  if (monthlyTrend.length >= 2) {
    const prev = monthlyTrend[monthlyTrend.length - 2].primary;
    const curr = monthlyTrend[monthlyTrend.length - 1].primary;
    if (prev > 0) momGrowthPct = round(((curr - prev) / prev) * 100, 1);
  }

  // 3D Bubble scatter (X = volume/col2, Y = primary/revenue, Z = profit/col3)
  const bxCol = volumeCol || numCols[1] || primaryCol;
  const byCol = primaryCol || numCols[0];
  const bzCol = profitCol || numCols[2] || volumeCol || primaryCol;
  const labelCol = catCols.find((c) => /product|name|item|title/i.test(c.name)) || primaryGroup;

  const bubble3D: Bubble3DPoint[] =
    bxCol && byCol && bzCol
      ? rows
          .map((r, i): Bubble3DPoint | null => {
            const x = toNum(r[bxCol.name]);
            const y = toNum(r[byCol.name]);
            const z = toNum(r[bzCol.name]);
            if (x === null || y === null || z === null) return null;
            return {
              label: labelCol ? String(r[labelCol.name] ?? `Row ${i + 1}`) : `Row ${i + 1}`,
              group: primaryGroup ? String(r[primaryGroup.name] ?? 'Segment') : undefined,
              x: round(x, 2),
              y: round(y, 2),
              z: round(z, 2),
            };
          })
          .filter((p): p is Bubble3DPoint => p !== null)
          .slice(0, 75)
      : [];

  // Executive Brand & Growth Action Playbook
  const playbook: PlaybookAction[] = [];
  const topSeg = comboByGroup[0] || null;
  const bottomSeg = comboByGroup.length > 1 ? comboByGroup[comboByGroup.length - 1] : null;

  if (topSeg) {
    playbook.push({
      priority: 'OPPORTUNITY',
      title: `Double down on "${topSeg.name}"`,
      impact: `Drives ${topSeg.sharePct}% of total ${primaryName}`,
      action: `Allocate promotional budget & inventory buffer toward ${topSeg.name} to compound winning momentum.`,
    });
  }
  if (bottomSeg && bottomSeg.sharePct < 20) {
    playbook.push({
      priority: 'WATCH',
      title: `Diagnose lagging segment "${bottomSeg.name}"`,
      impact: `Only ${bottomSeg.sharePct}% share of ${primaryName}`,
      action: `Review pricing, delivery speed, and product mix in ${bottomSeg.name} or reallocate spend to higher-ROI zones.`,
    });
  }
  if (dataset.quality.duplicateRows > 0 || dataset.quality.totalNullCells > 0) {
    playbook.push({
      priority: 'HIGH',
      title: 'Eliminate data leakage before board reporting',
      impact: `${dataset.quality.duplicateRows} duplicate(s), ${dataset.quality.totalNullCells} missing cell(s)`,
      action: 'Open Dataset Studio → Clean & History to remove duplicates and stabilize executive KPI accuracy.',
    });
  }
  if (discountCol && profitMarginPct !== null) {
    playbook.push({
      priority: 'WATCH',
      title: `Protect ${profitMarginPct}% margin from over-discounting`,
      impact: `Net margin across ${rows.length} analyzed orders`,
      action: `Run a correlation check between "${discountCol.name}" and profit inside Agent Studio to cap unprofitable discounts.`,
    });
  } else if (dataset.quality.totalOutliers > 0) {
    playbook.push({
      priority: 'OPPORTUNITY',
      title: `Study ${dataset.quality.totalOutliers} high-value outlier deals`,
      impact: 'Potential enterprise upsell blueprint',
      action: 'Use Agent Studio to inspect top outlier records and replicate your biggest-ticket sales motion.',
    });
  }

  return {
    primaryMetricName: primaryName,
    profitMetricName: profitCol?.name || null,
    volumeMetricName: volumeCol?.name || null,
    groupColName: primaryGroup?.name || null,
    secondaryGroupName: secondaryGroup?.name || null,
    dateColName: dateCol?.name || null,
    isCurrency,
    totalPrimary,
    totalProfit,
    profitMarginPct,
    avgOrderValue,
    momGrowthPct,
    topSegment: topSeg ? { name: topSeg.name, value: topSeg.primary, sharePct: topSeg.sharePct } : null,
    segmentBars3D,
    productTop,
    comboByGroup,
    radarData,
    monthlyTrend,
    bubble3D,
    bubbleLabels: {
      x: bxCol?.name || 'X',
      y: byCol?.name || 'Y',
      z: bzCol?.name || 'Z',
    },
    playbook: playbook.slice(0, 4),
  };
}
