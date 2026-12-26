import crypto from 'node:crypto';
import { Report } from '../models/Report.js';
import { AnalysisSession } from '../models/AnalysisSession.js';
import { getOwnedDatasetDoc } from './dataset.service.js';
import { generateJsonWithGemini, isGeminiConfigured } from '../agents/geminiClient.js';
import { AppError } from '../middleware/errorHandler.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildChartsFromDataset(dataset, session) {
  const charts = [];

  // Prefer charts produced during the linked Agent Studio session
  if (session?.messages?.length) {
    for (const msg of session.messages) {
      if (msg.role === 'assistant' && msg.chart?.data?.length) {
        charts.push(msg.chart);
      }
      if (charts.length >= 3) break;
    }
  }

  // Add top numeric histogram if room
  if (charts.length < 4) {
    const numCol = dataset.columns.find(
      (c) => c.inferredType === 'numeric' && c.stats?.histogram?.length
    );
    if (numCol) {
      charts.push({
        type: 'bar',
        title: `Distribution of ${numCol.name}`,
        xKey: 'name',
        yKey: 'value',
        summary: `Min ${numCol.stats.min} · Median ${numCol.stats.median} · Max ${numCol.stats.max}`,
        data: numCol.stats.histogram.map((b) => ({ name: b.label, value: b.count })),
      });
    }
  }

  // Add top categorical breakdown if room
  if (charts.length < 4) {
    const catCol = dataset.columns.find(
      (c) => c.inferredType === 'categorical' && c.stats?.topValues?.length
    );
    if (catCol) {
      const top = catCol.stats.topValues.slice(0, 6);
      charts.push({
        type: top.length <= 5 ? 'pie' : 'bar',
        title: `Breakdown by ${catCol.name}`,
        xKey: 'name',
        yKey: 'value',
        summary: `${catCol.uniqueCount} unique value(s) detected.`,
        data: top.map((tv) => ({ name: tv.value, value: tv.count })),
      });
    }
  }

  // Add missing values overview if any
  const missingCols = dataset.columns.filter((c) => c.nullCount > 0);
  if (missingCols.length > 0 && charts.length < 4) {
    charts.push({
      type: 'bar',
      title: 'Missing Values by Column',
      xKey: 'name',
      yKey: 'value',
      summary: `${dataset.quality.totalNullCells} total missing cell(s).`,
      data: missingCols.map((c) => ({ name: c.name, value: c.nullCount })),
    });
  }

  return charts.slice(0, 4);
}

function buildDeterministicContent(dataset, session) {
  const q = dataset.quality;
  const numericCols = dataset.columns.filter((c) => c.inferredType === 'numeric');
  const catCols = dataset.columns.filter((c) => c.inferredType === 'categorical');
  const dateCols = dataset.columns.filter((c) => c.inferredType === 'date');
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
    keyInsights.push(
      `Strongest numeric correlation: ${topCorr.colA} ↔ ${topCorr.colB} (Pearson r = ${topCorr.value}).`
    );
  }
  if (catCols.length > 0 && catCols[0].stats?.topValues?.length) {
    const top = catCols[0].stats.topValues[0];
    keyInsights.push(
      `Dominant "${catCols[0].name}" segment: "${top.value}" accounts for ${top.percent}% (${top.count} rows).`
    );
  }
  keyInsights.push(
    `Overall Data Quality Score stands at ${q.score}/100 (Completeness ${q.completeness}%, Uniqueness ${q.uniqueness}%, Validity ${q.validity}%).`
  );

  for (const issue of (q.issues || []).slice(0, 3)) {
    recommendations.push(issue.recommendation);
  }
  if (q.totalOutliers > 0) {
    recommendations.push('Use median-based KPIs when reporting skewed metrics with statistical outliers.');
  }
  if (recommendations.length === 0) {
    recommendations.push('Dataset is clean and well-structured; proceed to regular trend monitoring and stakeholder review.');
  }

  const executiveSummary =
    `This executive report analyzes "${dataset.name}" (v${dataset.version}), containing ` +
    `${dataset.rowCount.toLocaleString()} rows across ${dataset.columnCount} columns ` +
    `(${numericCols.length} numeric, ${catCols.length} categorical, ${dateCols.length} date). ` +
    `Data quality scored ${q.score}/100 with ${q.duplicateRows} duplicate row(s), ` +
    `${q.totalNullCells} missing cell(s), and ${q.totalOutliers} IQR outlier(s).` +
    (session ? ` Includes findings synthesized from Agent Studio session "${session.title}".` : '');

  const sections = [
    {
      heading: 'Dataset Schema & Coverage',
      body: `The dataset comprises ${dataset.columnCount} profiled columns with ${dataset.rowCount.toLocaleString()} records stored in MongoDB (original raw file archived in GridFS).`,
      bullets: dataset.columns.slice(0, 12).map(
        (c) =>
          `${c.name} (${c.inferredType}): ${c.uniqueCount} unique, ${c.nullCount} missing (${c.nullPercent}%)`
      ),
    },
    {
      heading: 'Data Quality & Risk Audit',
      body: `Quality scoring evaluates completeness (50%), uniqueness (30%), and outlier validity (20%).`,
      bullets:
        q.issues?.length > 0
          ? q.issues.slice(0, 6).map((i) => `[${i.severity.toUpperCase()}] ${i.message}`)
          : ['No critical or medium data quality issues detected.'],
    },
  ];

  if (dataset.correlations?.topPairs?.length > 0) {
    sections.push({
      heading: 'Statistical Relationships',
      body: 'Top numeric pairs ranked by absolute Pearson correlation coefficient.',
      bullets: dataset.correlations.topPairs
        .slice(0, 5)
        .map((p) => `${p.colA} ↔ ${p.colB}: r = ${p.value}`),
    });
  }

  if (session?.messages?.length) {
    const assistantAnswers = session.messages.filter((m) => m.role === 'assistant');
    if (assistantAnswers.length > 0) {
      sections.push({
        heading: `AI Agent Analysis Highlights (${session.title})`,
        body: `Key verified answers produced by the 6-agent orchestrator during interactive analysis.`,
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

export async function generateReport({ ownerId, datasetId, sessionId, title }) {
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

  // Optionally polish narrative with Gemini if available & billed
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

  const charts = buildChartsFromDataset(dataset, session);
  const reportTitle =
    (title && title.trim()) ||
    `${dataset.name} — Executive Analysis Report (v${dataset.version})`;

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

  return report.toJSON();
}

export async function listUserReports(ownerId) {
  const reports = await Report.find({ ownerId })
    .sort({ createdAt: -1 })
    .select('title datasetId datasetSnapshot isPublic shareToken viewCount mode createdAt updatedAt')
    .lean();

  return reports.map((r) => ({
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
}

export async function getOwnedReportDoc(reportId, ownerId) {
  const report = await Report.findOne({ _id: reportId, ownerId });
  if (!report) throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
  return report;
}

export async function toggleReportSharing(reportId, ownerId, isPublic) {
  const report = await getOwnedReportDoc(reportId, ownerId);
  report.isPublic = Boolean(isPublic);
  if (report.isPublic && !report.shareToken) {
    report.shareToken = crypto.randomBytes(24).toString('hex');
  }
  await report.save();
  return report.toJSON();
}

export async function getPublicSharedReport(token) {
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
  // Strip private internal owner metadata from public view
  delete data.ownerId;
  delete data.datasetId;
  delete data.sessionId;
  return data;
}

export function renderReportMarkdown(report) {
  const snap = report.datasetSnapshot || {};
  const lines = [
    `# ${report.title}`,
    '',
    `> Generated by **InsightAgent AI** on ${new Date(report.createdAt).toLocaleString()} · Dataset: \`${snap.name}\` (v${snap.version})`,
    '',
    `## Executive Summary`,
    report.executiveSummary,
    '',
    `## Dataset Snapshot`,
    `| Metric | Value |`,
    `|---|---|`,
    `| Rows | ${snap.rowCount ?? 0} |`,
    `| Columns | ${snap.columnCount ?? 0} |`,
    `| Quality Score | ${snap.qualityScore ?? 0}/100 |`,
    `| Completeness | ${snap.completeness ?? 0}% |`,
    `| Uniqueness | ${snap.uniqueness ?? 0}% |`,
    `| Duplicates | ${snap.duplicateRows ?? 0} |`,
    `| Missing Cells | ${snap.totalNullCells ?? 0} |`,
    `| Outliers (IQR) | ${snap.totalOutliers ?? 0} |`,
    '',
    `## Key Insights`,
    ...(report.keyInsights || []).map((ins) => `- ${ins}`),
    '',
    `## Recommendations`,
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

export function renderReportHtml(report) {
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

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif; color: #0f172a; max-width: 860px; margin: 0 auto; padding: 36px 28px; line-height: 1.55; }
    header { border-bottom: 2px solid #4f46e5; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { margin: 0 0 6px; font-size: 26px; color: #0f172a; }
    .meta { color: #64748b; font-size: 12px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 20px 0 28px; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
    .kpi .label { font-size: 11px; color: #64748b; text-transform: uppercase; }
    .kpi .val { font-size: 20px; font-weight: 700; color: #1e293b; margin-top: 4px; }
    h2 { font-size: 16px; color: #312e81; margin: 24px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    ul { margin: 8px 0; padding-left: 20px; }
    li { margin-bottom: 5px; font-size: 14px; }
    p { font-size: 14px; margin: 6px 0; }
    .box { background: #eef2ff; border-left: 4px solid #4f46e5; padding: 12px 16px; border-radius: 6px; margin: 14px 0; }
    footer { margin-top: 36px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 11px; color: #94a3b8; }
    @media print { body { padding: 12px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(report.title)}</h1>
    <div class="meta">InsightAgent AI · Dataset: ${escapeHtml(snap.name)} (v${snap.version}) · Generated ${escapeHtml(new Date(report.createdAt).toLocaleString())}</div>
  </header>

  <div class="box"><strong>Executive Summary:</strong> ${escapeHtml(report.executiveSummary)}</div>

  <div class="kpis">
    <div class="kpi"><div class="label">Quality Score</div><div class="val">${snap.qualityScore ?? 0}/100</div></div>
    <div class="kpi"><div class="label">Rows</div><div class="val">${snap.rowCount ?? 0}</div></div>
    <div class="kpi"><div class="label">Columns</div><div class="val">${snap.columnCount ?? 0}</div></div>
    <div class="kpi"><div class="label">Outliers</div><div class="val">${snap.totalOutliers ?? 0}</div></div>
  </div>

  <section><h2>Key Insights</h2><ul>${insightsHtml}</ul></section>
  <section><h2>Recommendations</h2><ul>${recsHtml}</ul></section>
  ${sectionsHtml}

  <footer>Generated by InsightAgent AI · Use browser Print → Save as PDF to export.</footer>
</body>
</html>`;
}
