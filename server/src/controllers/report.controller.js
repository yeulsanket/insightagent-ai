import crypto from 'node:crypto';
import { z } from 'zod';
import { Report } from '../models/Report.js';
import { DatasetRow } from '../models/DatasetRow.js';
import { AnalysisSession } from '../models/AnalysisSession.js';
import { getOwnedDatasetDoc } from './dataset.controller.js';
import { generateJsonWithGemini, isGeminiConfigured } from '../agents/geminiClient.js';
import { AppError } from '../middleware/errorHandler.js';

export const generateReportSchema = z.object({
  datasetId: z.string().min(1, 'datasetId is required'),
  sessionId: z.string().optional(),
  title: z.string().trim().max(140).optional(),
});

export const shareReportSchema = z.object({
  isPublic: z.boolean(),
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function numVal(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/,/g, '').trim());
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function groupSum(rows, catCol, metricCol, limit = 7) {
  const map = new Map();
  for (const r of rows) {
    const key = r[catCol];
    if (key === null || key === undefined || key === '') continue;
    const val = metricCol ? numVal(r[metricCol]) : 1;
    if (val === null) continue;
    const label = String(key).slice(0, 22);
    map.set(label, (map.get(label) || 0) + val);
  }
  return [...map.entries()]
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

function buildChartsFromDataset(dataset, rows, session) {
  const charts = [];
  const usedTitles = new Set();
  const pushChart = (spec) => {
    if (!spec?.data?.length || usedTitles.has(spec.title)) return;
    usedTitles.add(spec.title);
    charts.push(spec);
  };

  if (session?.messages?.length) {
    for (const msg of session.messages) {
      if (msg.role === 'assistant' && msg.chart?.data?.length) {
        pushChart(msg.chart);
      }
      if (charts.length >= 2) break;
    }
  }

  const numCols = dataset.columns.filter((c) => c.inferredType === 'numeric');
  const catCols = dataset.columns.filter((c) => c.inferredType === 'categorical');
  const dateCols = dataset.columns.filter((c) => c.inferredType === 'date');

  const primaryMetric =
    numCols.find((c) => /revenue|sales|amount|total|income/i.test(c.name)) || numCols[0];
  const secondaryMetric =
    numCols.find((c) => c.name !== primaryMetric?.name && /profit|margin|units|qty|quantity|rating/i.test(c.name)) ||
    numCols.find((c) => c.name !== primaryMetric?.name);
  const primaryCat =
    catCols.find((c) => /region|area|city|state|country|segment/i.test(c.name)) || catCols[0];
  const secondaryCat =
    catCols.find((c) => c.name !== primaryCat?.name && /category|product|brand|channel|type/i.test(c.name)) ||
    catCols.find((c) => c.name !== primaryCat?.name);
  const dateCol = dateCols[0];

  if (primaryCat && primaryMetric && rows.length > 0) {
    const data = groupSum(rows, primaryCat.name, primaryMetric.name, 7);
    if (data.length >= 2) {
      pushChart({
        type: 'bar',
        title: `${primaryMetric.name} by ${primaryCat.name}`,
        xKey: 'name',
        yKey: 'value',
        summary: `Top performer: "${data[0].name}" leads with ${data[0].value.toLocaleString()}.`,
        data,
      });
    }
  }

  if (dateCol && primaryMetric && rows.length > 0) {
    const trendMap = new Map();
    for (const r of rows) {
      const dRaw = r[dateCol.name];
      const v = numVal(r[primaryMetric.name]);
      if (!dRaw || v === null) continue;
      const dt = new Date(String(dRaw));
      if (Number.isNaN(dt.getTime())) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      trendMap.set(key, (trendMap.get(key) || 0) + v);
    }
    let trend = [...trendMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }));
    if (trend.length < 2) {
      const dayMap = new Map();
      for (const r of rows) {
        const dRaw = r[dateCol.name];
        const v = numVal(r[primaryMetric.name]);
        if (!dRaw || v === null) continue;
        const dt = new Date(String(dRaw));
        if (Number.isNaN(dt.getTime())) continue;
        const key = dt.toISOString().slice(0, 10);
        dayMap.set(key, (dayMap.get(key) || 0) + v);
      }
      trend = [...dayMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-18)
        .map(([name, value]) => ({ name: name.slice(5), value: Math.round(value * 100) / 100 }));
    }
    if (trend.length >= 2) {
      pushChart({
        type: 'line',
        title: `${primaryMetric.name} Trend Over Time`,
        xKey: 'name',
        yKey: 'value',
        summary: `Tracks momentum across ${trend.length} period(s).`,
        data: trend,
      });
    }
  }

  if (secondaryCat && primaryMetric && rows.length > 0) {
    const shareData = groupSum(rows, secondaryCat.name, primaryMetric.name, 6);
    if (shareData.length >= 2) {
      const total = shareData.reduce((s, d) => s + d.value, 0) || 1;
      const topPct = Math.round((shareData[0].value / total) * 100);
      pushChart({
        type: 'pie',
        title: `Share by ${secondaryCat.name}`,
        xKey: 'name',
        yKey: 'value',
        summary: `"${shareData[0].name}" captures ${topPct}% of total ${primaryMetric.name}.`,
        data: shareData,
      });
    }
  }

  const rankCat = catCols.find(
    (c) => /product|item|customer|rep|branch|city/i.test(c.name) && c.name !== primaryCat?.name
  ) || secondaryCat || primaryCat;
  if (rankCat && primaryMetric && rows.length > 0) {
    const ranked = groupSum(rows, rankCat.name, primaryMetric.name, 6);
    if (ranked.length >= 2) {
      pushChart({
        type: 'horizontal_bar',
        title: `Top Ranked ${rankCat.name}s`,
        xKey: 'name',
        yKey: 'value',
        summary: `Ranked leaderboard by total ${primaryMetric.name}.`,
        data: ranked,
      });
    }
  }

  const topCorr = dataset.correlations?.topPairs?.[0];
  const sX = topCorr?.colA || primaryMetric?.name;
  const sY = topCorr?.colB || secondaryMetric?.name;
  if (sX && sY && sX !== sY && rows.length >= 5) {
    const pts = [];
    for (const r of rows) {
      const x = numVal(r[sX]);
      const y = numVal(r[sY]);
      if (x !== null && y !== null) pts.push({ x, y });
      if (pts.length >= 90) break;
    }
    if (pts.length >= 5) {
      pushChart({
        type: 'scatter',
        title: `${sX} vs ${sY}`,
        xKey: 'x',
        yKey: 'y',
        summary: topCorr
          ? `Shows how ${sX} and ${sY} move together across your business.`
          : `Distribution comparing ${sX} against ${sY}.`,
        data: pts,
      });
    }
  }

  if (primaryCat && primaryMetric && rows.length > 0) {
    const stats = groupSum(rows, primaryCat.name, primaryMetric.name, 6);
    const maxVal = stats[0]?.value || 1;
    if (stats.length >= 3) {
      pushChart({
        type: 'radar',
        title: `${primaryCat.name} Strength Index`,
        xKey: 'name',
        yKey: 'value',
        summary: `Relative balance scored 0–100 against your leading ${primaryCat.name}.`,
        data: stats.map((d) => ({
          name: d.name,
          value: Math.round((d.value / maxVal) * 100),
        })),
      });
    }
  }

  if (charts.length < 2 && primaryMetric?.stats?.histogram?.length) {
    pushChart({
      type: 'bar',
      title: `${primaryMetric.name} Distribution`,
      xKey: 'name',
      yKey: 'value',
      summary: `Typical value: ${primaryMetric.stats.median.toLocaleString()}.`,
      data: primaryMetric.stats.histogram.map((b) => ({ name: b.label, value: b.count })),
    });
  }

  return charts.slice(0, 6);
}

function buildDeterministicContent(dataset, session) {
  const q = dataset.quality;
  const numericCols = dataset.columns.filter((c) => c.inferredType === 'numeric');
  const catCols = dataset.columns.filter((c) => c.inferredType === 'categorical');
  const topCorr = dataset.correlations?.topPairs?.[0];

  const keyInsights = [];
  const recommendations = [];

  if (session?.messages?.length) {
    for (const msg of session.messages) {
      if (msg.role === 'assistant') {
        for (const ins of msg.insights || []) {
          if (!keyInsights.includes(ins)) keyInsights.push(ins);
        }
        for (const rec of msg.recommendations || []) {
          if (!recommendations.includes(rec)) recommendations.push(rec);
        }
      }
    }
  }

  if (numericCols.length > 0) {
    const primary = numericCols[0];
    keyInsights.push(
      `"${primary.name}" ranges from ${primary.stats?.min} to ${primary.stats?.max} with median ${primary.stats?.median} (mean ${primary.stats?.mean}).`
    );
  }
  if (topCorr) {
    const dir = topCorr.value >= 0 ? 'rise together' : 'move in opposite directions';
    keyInsights.push(`Key driver: "${topCorr.colA}" and "${topCorr.colB}" ${dir} strongly.`);
  }
  if (catCols.length > 0 && catCols[0].stats?.topValues?.length) {
    const top = catCols[0].stats.topValues[0];
    keyInsights.push(
      `Top "${catCols[0].name}" performer: "${top.value}" drives ${top.percent}% of activity (${top.count} records).`
    );
  }
  const readinessLabel = q.score >= 90 ? 'Verified & Boardroom-Ready' : q.score >= 75 ? 'Ready for Review' : 'Needs Quick Cleanup';
  keyInsights.push(`Data readiness: ${readinessLabel} (${q.score}/100 confidence score).`);

  for (const issue of (q.issues || []).slice(0, 3)) {
    recommendations.push(issue.recommendation);
  }
  if (recommendations.length === 0) {
    recommendations.push('Your data is clean and reliable — ready for executive decisions and ongoing tracking.');
  }

  const executiveSummary =
    `Executive overview of "${dataset.name}" covering ` +
    `${dataset.rowCount.toLocaleString()} business records across ${dataset.columnCount} metrics. ` +
    `Overall data confidence is ${q.score}/100 (${readinessLabel}).` +
    (session ? ` Key answers from your session "${session.title}" are included below.` : '');

  const sections = [
    {
      heading: 'Business Scope & Metrics',
      body: `Summary of the ${dataset.rowCount.toLocaleString()} records analyzed across ${dataset.columnCount} key fields.`,
      bullets: dataset.columns.slice(0, 10).map((c) =>
        c.inferredType === 'numeric' && c.stats
          ? `${c.name}: ranges ${c.stats.min} to ${c.stats.max} (typical: ${c.stats.median})`
          : `${c.name}: ${c.uniqueCount} distinct values tracked`
      ),
    },
  ];

  if (dataset.correlations?.topPairs?.length > 0) {
    sections.push({
      heading: 'Key Performance Drivers',
      body: 'Metrics that move most closely together across your business.',
      bullets: dataset.correlations.topPairs
        .slice(0, 5)
        .map((p) => `${p.colA} & ${p.colB}: ${Math.abs(p.value) >= 0.7 ? 'Strong' : 'Moderate'} ${p.value >= 0 ? 'positive' : 'inverse'} link`),
    });
  }

  if (session?.messages?.length) {
    const assistantAnswers = session.messages.filter((m) => m.role === 'assistant');
    if (assistantAnswers.length > 0) {
      sections.push({
        heading: `Key Q&A Takeaways (${session.title})`,
        body: 'Verified answers from your recent business questions.',
        bullets: assistantAnswers
          .slice(0, 5)
          .map((m) => `${m.verified ? '[Verified] ' : ''}${m.content}`),
      });
    }
  }

  return {
    executiveSummary,
    sections,
    keyInsights: [...new Set(keyInsights)].slice(0, 6),
    recommendations: [...new Set(recommendations)].slice(0, 5),
  };
}

async function getOwnedReportDoc(reportId, ownerId) {
  const report = await Report.findOne({ _id: reportId, ownerId });
  if (!report) throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
  return report;
}

function renderReportMarkdown(report) {
  const snap = report.datasetSnapshot || {};
  const lines = [
    `# ${report.title}`,
    '',
    `> Generated by **InsightAgent AI** on ${new Date(report.createdAt).toLocaleString()} · Source: \`${snap.name}\``,
    '',
    '## Executive Summary',
    report.executiveSummary,
    '',
    '## Executive Snapshot',
    '| Metric | Value |',
    '|---|---|',
    `| Records Analyzed | ${(snap.rowCount ?? 0).toLocaleString()} |`,
    `| Metrics Tracked | ${snap.columnCount ?? 0} |`,
    `| Confidence Score | ${snap.qualityScore ?? 0}/100 |`,
    `| Key Findings | ${(report.keyInsights || []).length} |`,
    '',
    '## Key Insights',
    ...(report.keyInsights || []).map((ins) => `- ${ins}`),
    '',
    '## Recommendations',
    ...(report.recommendations || []).map((rec) => `- ${rec}`),
    '',
  ];

  for (const sec of report.sections || []) {
    lines.push(`## ${sec.heading}`);
    lines.push(sec.body);
    lines.push('');
    for (const b of sec.bullets || []) {
      lines.push(`- ${b}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function renderReportHtml(report) {
  const snap = report.datasetSnapshot || {};
  const insightsHtml = (report.keyInsights || []).map((i) => `<li>${escapeHtml(i)}</li>`).join('');
  const recsHtml = (report.recommendations || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('');
  const sectionsHtml = (report.sections || [])
    .map(
      (s) => `
      <section>
        <h2>${escapeHtml(s.heading)}</h2>
        <p>${escapeHtml(s.body)}</p>
        ${s.bullets?.length ? `<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}
      </section>`
    )
    .join('');

  const chartsHtml = (report.charts || [])
    .slice(0, 4)
    .filter((c) => c.type !== 'scatter' && Array.isArray(c.data) && c.data.length > 0)
    .map((c) => {
      const items = c.data.slice(0, 6);
      const maxV = Math.max(1, ...items.map((d) => Number(d[c.yKey]) || 0));
      const bars = items
        .map((d, i) => {
          const val = Number(d[c.yKey]) || 0;
          const pct = Math.max(4, Math.round((val / maxV) * 100));
          const lbl = escapeHtml(String(d[c.xKey] ?? '').slice(0, 16));
          const color = i === 0 ? '#0071e3' : '#86868b';
          return `<div class="bar-row"><span class="bar-lbl">${lbl}</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div><span class="bar-val">${val.toLocaleString()}</span></div>`;
        })
        .join('');
      return `<div class="chart-card"><div class="chart-title">${escapeHtml(c.title)}</div>${c.summary ? `<div class="chart-sub">${escapeHtml(c.summary)}</div>` : ''}${bars}</div>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Inter, sans-serif; color: #1d1d1f; background: #f5f5f7; margin: 0; padding: 32px 18px; line-height: 1.55; }
    .sheet { max-width: 880px; margin: 0 auto; background: #fff; border: 1px solid #e5e5ea; border-radius: 24px; padding: 40px 36px; box-shadow: 0 12px 40px -20px rgba(0,0,0,0.12); }
    header { background: linear-gradient(145deg, #ffffff 0%, #f2f3f6 55%, #e5e7ec 100%); border: 1px solid #e5e5ea; border-radius: 18px; padding: 24px; margin-bottom: 24px; }
    .pill { display: inline-block; font-size: 10px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; background: #1d1d1f; color: #fff; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px; }
    h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: -0.025em; color: #1d1d1f; }
    .meta { color: #6e6e73; font-size: 12px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 20px 0 26px; }
    .kpi { background: #f5f5f7; border: 1px solid #e5e5ea; border-radius: 14px; padding: 14px; }
    .kpi .label { font-size: 10.5px; color: #6e6e73; text-transform: uppercase; font-weight: 600; letter-spacing: .04em; }
    .kpi .val { font-size: 22px; font-weight: 700; color: #1d1d1f; margin-top: 4px; }
    .charts { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; margin: 18px 0 28px; }
    .chart-card { background: #f9f9fb; border: 1px solid #e5e5ea; border-radius: 16px; padding: 16px; break-inside: avoid; }
    .chart-title { font-size: 13px; font-weight: 700; color: #1d1d1f; }
    .chart-sub { font-size: 11px; color: #6e6e73; margin: 2px 0 12px; }
    .bar-row { display: grid; grid-template-columns: 96px 1fr 68px; gap: 8px; align-items: center; margin-bottom: 7px; font-size: 11px; }
    .bar-lbl { color: #48484a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar-track { background: #e5e5ea; height: 8px; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .bar-val { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; color: #1d1d1f; }
    h2 { font-size: 15px; color: #1d1d1f; margin: 24px 0 10px; border-bottom: 1px solid #e5e5ea; padding-bottom: 6px; letter-spacing: -0.015em; }
    ul { margin: 8px 0; padding-left: 18px; }
    li { margin-bottom: 6px; font-size: 13.5px; color: #2c2c2e; }
    p { font-size: 13.5px; margin: 6px 0; color: #2c2c2e; }
    .box { background: #ebf3fc; border-left: 4px solid #0071e3; padding: 14px 18px; border-radius: 10px; margin: 16px 0; font-size: 14px; }
    footer { margin-top: 32px; border-top: 1px solid #e5e5ea; padding-top: 12px; font-size: 11px; color: #86868b; text-align: center; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: none; box-shadow: none; padding: 16px; } }
  </style>
</head>
<body>
  <div class="sheet">
    <header>
      <div class="pill">InsightAgent · Executive Brief</div>
      <h1>${escapeHtml(report.title)}</h1>
      <div class="meta">${escapeHtml(snap.name)} · Prepared ${escapeHtml(new Date(report.createdAt).toLocaleString())}</div>
    </header>
    <div class="box"><strong>Executive Summary:</strong> ${escapeHtml(report.executiveSummary)}</div>
    <div class="kpis">
      <div class="kpi"><div class="label">Confidence</div><div class="val">${snap.qualityScore ?? 0}%</div></div>
      <div class="kpi"><div class="label">Records</div><div class="val">${(snap.rowCount ?? 0).toLocaleString()}</div></div>
      <div class="kpi"><div class="label">Metrics</div><div class="val">${snap.columnCount ?? 0}</div></div>
      <div class="kpi"><div class="label">Key Findings</div><div class="val">${(report.keyInsights || []).length}</div></div>
    </div>
    ${chartsHtml ? `<section><h2>Visual Highlights</h2><div class="charts">${chartsHtml}</div></section>` : ''}
    <section><h2>Key Insights</h2><ul>${insightsHtml}</ul></section>
    <section><h2>Recommended Actions</h2><ul>${recsHtml}</ul></section>
    ${sectionsHtml}
    <footer>Prepared with InsightAgent · Intelligence, refined.</footer>
  </div>
</body>
</html>`;
}

export const createReport = async (req, res) => {
  const { datasetId, sessionId, title } = req.body;
  const ownerId = req.user._id;
  const datasetDoc = await getOwnedDatasetDoc(datasetId, ownerId);
  const dataset = datasetDoc.toJSON();

  let session = null;
  if (sessionId) {
    const sessionDoc = await AnalysisSession.findOne({ _id: sessionId, ownerId, datasetId });
    if (!sessionDoc) {
      throw new AppError('Linked analysis session not found for this dataset.', 404, 'SESSION_NOT_FOUND');
    }
    session = sessionDoc.toJSON();
  }

  const baseContent = buildDeterministicContent(dataset, session);
  let mode = 'deterministic-fallback';
  let executiveSummary = baseContent.executiveSummary;
  let keyInsights = baseContent.keyInsights;
  let recommendations = baseContent.recommendations;

  if (isGeminiConfigured()) {
    try {
      const prompt = `Polish this executive data analysis report into concise boardroom-ready prose.
Keep ALL numbers strictly identical to the input facts — do NOT invent any numbers.
Return strict JSON: { "executiveSummary": "...", "keyInsights": ["..."], "recommendations": ["..."] }

Facts:
${JSON.stringify({
  dataset: dataset.name,
  summary: baseContent.executiveSummary,
  insights: baseContent.keyInsights,
  recommendations: baseContent.recommendations,
})}`;

      const polished = await generateJsonWithGemini(prompt, 12000);
      if (typeof polished.executiveSummary === 'string' && polished.executiveSummary.trim()) {
        executiveSummary = polished.executiveSummary.trim();
        if (Array.isArray(polished.keyInsights) && polished.keyInsights.length) {
          keyInsights = polished.keyInsights.slice(0, 6);
        }
        if (Array.isArray(polished.recommendations) && polished.recommendations.length) {
          recommendations = polished.recommendations.slice(0, 5);
        }
        mode = 'gemini';
      }
    } catch {
      // Graceful fallback to deterministic report already built
    }
  }

  const rowDocs = await DatasetRow.find({ datasetId: datasetDoc._id })
    .select('data -_id')
    .limit(5000)
    .lean();
  const rows = rowDocs.map((r) => r.data);

  const charts = buildChartsFromDataset(dataset, rows, session);
  const reportTitle =
    (title && title.trim()) ||
    `${dataset.name} — Executive Analysis Report`;

  const report = await Report.create({
    ownerId,
    datasetId: datasetDoc._id,
    sessionId: session ? session.id : null,
    title: reportTitle.slice(0, 140),
    executiveSummary,
    datasetSnapshot: {
      name: dataset.name,
      rowCount: dataset.rowCount,
      columnCount: dataset.columnCount,
      version: dataset.version,
      fileType: dataset.fileType,
      qualityScore: dataset.quality.score,
      completeness: dataset.quality.completeness,
      uniqueness: dataset.quality.uniqueness,
      validity: dataset.quality.validity,
      duplicateRows: dataset.quality.duplicateRows,
      totalNullCells: dataset.quality.totalNullCells,
      totalOutliers: dataset.quality.totalOutliers,
    },
    sections: baseContent.sections,
    keyInsights,
    recommendations,
    charts,
    mode,
    isPublic: false,
  });

  res.status(201).json({
    success: true,
    message: 'Executive report generated.',
    data: { report: report.toJSON() },
  });
};

export const getReports = async (req, res) => {
  const docs = await Report.find({ ownerId: req.user._id })
    .sort({ createdAt: -1 })
    .select('title datasetId datasetSnapshot isPublic shareToken viewCount mode createdAt updatedAt')
    .lean();

  const reports = docs.map((r) => ({
    id: r._id.toString(),
    datasetId: r.datasetId.toString(),
    title: r.title,
    datasetSnapshot: r.datasetSnapshot,
    isPublic: r.isPublic,
    shareToken: r.shareToken || null,
    viewCount: r.viewCount || 0,
    mode: r.mode,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));

  res.status(200).json({
    success: true,
    data: { reports },
  });
};

export const getReport = async (req, res) => {
  const report = await getOwnedReportDoc(req.params.id, req.user._id);
  res.status(200).json({
    success: true,
    data: { report: report.toJSON() },
  });
};

export const updateSharing = async (req, res) => {
  const report = await getOwnedReportDoc(req.params.id, req.user._id);
  report.isPublic = Boolean(req.body.isPublic);
  if (report.isPublic && !report.shareToken) {
    report.shareToken = crypto.randomBytes(24).toString('hex');
  }
  await report.save();

  res.status(200).json({
    success: true,
    message: report.isPublic ? 'Public read-only link enabled.' : 'Share link disabled.',
    data: { report: report.toJSON() },
  });
};

export const getSharedReport = async (req, res) => {
  const token = req.params.token;
  if (!token || token.length < 16) {
    throw new AppError('Invalid share link.', 404, 'SHARE_NOT_FOUND');
  }
  const report = await Report.findOneAndUpdate(
    { shareToken: token, isPublic: true },
    { $inc: { viewCount: 1 } },
    { new: true }
  );
  if (!report) {
    throw new AppError('This shared report is unavailable or has been revoked.', 404, 'SHARE_NOT_FOUND');
  }

  const data = report.toJSON();
  delete data.ownerId;
  delete data.datasetId;
  delete data.sessionId;

  res.status(200).json({
    success: true,
    data: { report: data },
  });
};

export const exportReport = async (req, res) => {
  const reportDoc = await getOwnedReportDoc(req.params.id, req.user._id);
  const report = reportDoc.toJSON();
  const safeName = report.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'report';
  const format = String(req.query.format || 'md').toLowerCase();

  if (format === 'html') {
    const html = renderReportHtml(report);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.html"`);
    return res.status(200).send(html);
  }

  const md = renderReportMarkdown(report);
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}.md"`);
  res.status(200).send(md);
};

export const deleteReport = async (req, res) => {
  const report = await getOwnedReportDoc(req.params.id, req.user._id);
  await Report.deleteOne({ _id: report._id });

  res.status(200).json({
    success: true,
    message: 'Report deleted.',
  });
};
