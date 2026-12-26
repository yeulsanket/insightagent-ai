import { env } from '../config/env.js';
import { generateJsonWithGemini, isGeminiConfigured } from './geminiClient.js';
import { executeTool, TOOL_CATALOG } from './tools.js';

function previewOutput(output) {
  if (!output) return null;
  const clone = { ...output };
  if (Array.isArray(clone.results) && clone.results.length > 5) {
    clone.results = clone.results.slice(0, 5);
  }
  if (Array.isArray(clone.points) && clone.points.length > 6) {
    clone.points = clone.points.slice(0, 6);
  }
  if (Array.isArray(clone.samplePoints)) {
    clone.samplePoints = `${clone.samplePoints.length} point(s)`;
  }
  return clone;
}

function matchColumnFromPrompt(promptLower, columns, allowedTypes = null) {
  const candidates = allowedTypes
    ? columns.filter((c) => allowedTypes.includes(c.inferredType))
    : columns;

  // Prefer exact or underscore-split match
  for (const col of candidates) {
    const nameLower = col.name.toLowerCase();
    if (promptLower.includes(nameLower)) return col;
    const parts = nameLower.split(/[_\s-]+/).filter((p) => p.length >= 3);
    if (parts.some((p) => promptLower.includes(p))) return col;
  }
  return null;
}

function buildDeterministicPlan(prompt, dataset) {
  const p = prompt.toLowerCase();
  const numericCols = dataset.columns.filter((c) => c.inferredType === 'numeric');
  const catCols = dataset.columns.filter((c) => c.inferredType === 'categorical');
  const dateCols = dataset.columns.filter((c) => c.inferredType === 'date');

  const mentionedNum = matchColumnFromPrompt(p, numericCols);
  const mentionedCat = matchColumnFromPrompt(p, catCols);
  const mentionedDate = matchColumnFromPrompt(p, dateCols);

  const defaultMetric =
    numericCols.find((c) => /revenue|sales|amount|profit|total|price|income/i.test(c.name)) ||
    numericCols[0];
  const defaultGroup =
    catCols.find((c) => /region|category|product|city|country|department|segment/i.test(c.name)) ||
    catCols[0];

  const agg = /avg|average|mean/i.test(p)
    ? 'avg'
    : /count|how many|kitne|kitni|number of/i.test(p)
      ? 'count'
      : /max|highest|maximum/i.test(p) && /by|per|group/i.test(p)
        ? 'max'
        : /min|lowest|minimum/i.test(p) && /by|per|group/i.test(p)
          ? 'min'
          : 'sum';

  const toolCalls = [];
  const plan = [];

  if (/clean|missing|null|duplicate|quality|issue|dirty|fix|safai/i.test(p)) {
    plan.push('Audit dataset quality, missing values, duplicates, and outliers.');
    plan.push('Summarize overall dataset metrics and suggest prioritized cleaning actions.');
    toolCalls.push({ name: 'recommend_cleaning', input: {} });
    toolCalls.push({ name: 'get_dataset_summary', input: {} });
  } else if (/outlier|anomaly|anomalies|unusual|spike|weird|extreme/i.test(p)) {
    const col = mentionedNum || defaultMetric;
    plan.push(`Run IQR anomaly detection on "${col?.name || 'numeric column'}".`);
    plan.push('Cross-check overall summary statistics and data quality.');
    toolCalls.push({ name: 'detect_anomalies', input: { column: col?.name, limit: 8 } });
    toolCalls.push({ name: 'get_dataset_summary', input: {} });
  } else if (/correlat|relationship|relation|impact|affect|vs|versus|between/i.test(p) && numericCols.length >= 2) {
    const matchedNums = numericCols.filter((c) => {
      const nl = c.name.toLowerCase();
      return p.includes(nl) || nl.split(/[_\s-]+/).some((part) => part.length >= 3 && p.includes(part));
    });
    const colA = matchedNums[0] || numericCols[0];
    const colB = matchedNums.find((c) => c.name !== colA.name) || numericCols.find((c) => c.name !== colA.name);
    plan.push(`Compute Pearson correlation between "${colA.name}" and "${colB.name}".`);
    plan.push('Collect dataset summary for broader statistical context.');
    toolCalls.push({ name: 'compute_correlation', input: { colA: colA.name, colB: colB.name } });
    toolCalls.push({ name: 'get_dataset_summary', input: {} });
  } else if (/trend|over time|daily|monthly|timeline|growth|date|month|time|quarter/i.test(p) && dateCols.length > 0) {
    const dateCol = mentionedDate || dateCols[0];
    const metricCol = mentionedNum || defaultMetric;
    const gran = /month/i.test(p) ? 'month' : 'day';
    plan.push(`Aggregate "${metricCol?.name || 'rows'}" over "${dateCol.name}" (${gran}).`);
    plan.push('Compute dataset summary to contextualize peaks.');
    toolCalls.push({
      name: 'time_trend',
      input: { dateColumn: dateCol.name, metric: metricCol?.name, granularity: gran, agg },
    });
    toolCalls.push({ name: 'get_dataset_summary', input: {} });
  } else if (/top|bottom|best|worst|highest|lowest|rank|most|least|sabse/i.test(p) && defaultMetric) {
    const isBottom = /bottom|worst|lowest|least/i.test(p);
    const limitMatch = /\b(\d{1,2})\b/.exec(p);
    const limit = limitMatch ? Math.min(10, Math.max(1, Number(limitMatch[1]))) : 5;
    const metricCol = mentionedNum || defaultMetric;
    if (mentionedCat) {
      plan.push(`Rank "${mentionedCat.name}" by ${agg} of "${metricCol.name}".`);
      plan.push('Fetch individual extreme records for reference.');
      toolCalls.push({
        name: 'group_by_aggregate',
        input: {
          groupBy: mentionedCat.name,
          metric: metricCol.name,
          agg,
          sortDir: isBottom ? 'asc' : 'desc',
          limit,
        },
      });
    } else {
      plan.push(`Retrieve ${isBottom ? 'bottom' : 'top'} ${limit} records by "${metricCol.name}".`);
      if (defaultGroup) {
        plan.push(`Compare totals grouped by "${defaultGroup.name}".`);
        toolCalls.push({
          name: 'group_by_aggregate',
          input: {
            groupBy: defaultGroup.name,
            metric: metricCol.name,
            agg: 'sum',
            sortDir: isBottom ? 'asc' : 'desc',
            limit: 8,
          },
        });
      }
    }
    toolCalls.push({
      name: 'top_or_bottom_rows',
      input: { column: metricCol.name, direction: isBottom ? 'bottom' : 'top', limit },
    });
  } else if (/distribution|histogram|spread|breakdown|frequency/i.test(p)) {
    const col = mentionedNum || mentionedCat || dataset.columns[0];
    plan.push(`Compute value distribution for "${col.name}".`);
    plan.push('Gather dataset quality and summary metrics.');
    toolCalls.push({ name: 'value_distribution', input: { column: col.name, limit: 10 } });
    toolCalls.push({ name: 'get_dataset_summary', input: {} });
  } else if (defaultGroup && defaultMetric && (/by|per|group|compare|wise|region|category|product/i.test(p) || mentionedCat)) {
    const groupCol = mentionedCat || defaultGroup;
    const metricCol = mentionedNum || defaultMetric;
    plan.push(`Group data by "${groupCol.name}" and compute ${agg} of "${metricCol.name}".`);
    plan.push('Inspect dataset summary and quality context.');
    toolCalls.push({
      name: 'group_by_aggregate',
      input: { groupBy: groupCol.name, metric: metricCol.name, agg, limit: 10, sortDir: 'desc' },
    });
    toolCalls.push({ name: 'get_dataset_summary', input: {} });
  } else {
    plan.push('Compute overall dataset profile, numeric totals, and correlations.');
    if (defaultGroup && defaultMetric) {
      plan.push(`Break down "${defaultMetric.name}" by "${defaultGroup.name}".`);
      toolCalls.push({ name: 'get_dataset_summary', input: {} });
      toolCalls.push({
        name: 'group_by_aggregate',
        input: { groupBy: defaultGroup.name, metric: defaultMetric.name, agg: 'sum', limit: 8 },
      });
    } else {
      toolCalls.push({ name: 'get_dataset_summary', input: {} });
    }
  }

  return { plan, toolCalls: toolCalls.slice(0, 4) };
}

function buildChartFromToolOutputs(toolOutputs, dataset) {
  for (const out of toolOutputs) {
    if (!out || out.error) continue;

    if (out.tool === 'group_by_aggregate' && Array.isArray(out.results) && out.results.length > 0) {
      const labelKey = out.groupBy;
      const chartType = out.results.length <= 5 && out.agg !== 'avg' ? 'pie' : 'bar';
      return {
        type: chartType,
        title: `${out.agg.toUpperCase()} of ${out.metric} by ${out.groupBy}`,
        xKey: 'name',
        yKey: 'value',
        summary: `Showing top ${out.results.length} group(s) across ${out.groupCount} unique ${out.groupBy} value(s).`,
        data: out.results.map((r) => ({ name: String(r[labelKey]), value: r.value })),
      };
    }

    if (out.tool === 'time_trend' && Array.isArray(out.points) && out.points.length > 0) {
      return {
        type: 'line',
        title: `${out.agg.toUpperCase()} of ${out.metric} over ${out.dateColumn}`,
        xKey: 'name',
        yKey: 'value',
        summary: `${out.periodCount} ${out.granularity}(s) plotted.`,
        data: out.points.map((pt) => ({ name: pt.period, value: pt.value })),
      };
    }

    if (out.tool === 'compute_correlation' && Array.isArray(out.samplePoints) && out.samplePoints.length > 0) {
      return {
        type: 'scatter',
        title: `${out.colA} vs ${out.colB} (r = ${out.pearsonR})`,
        xKey: 'x',
        yKey: 'y',
        summary: `${out.strength} ${out.direction} correlation across ${out.pairedRows} paired row(s).`,
        data: out.samplePoints,
      };
    }

    if (out.tool === 'detect_anomalies' && Array.isArray(out.outliers) && out.outliers.length > 0) {
      return {
        type: 'bar',
        title: `Outliers detected in ${out.column}`,
        xKey: 'name',
        yKey: 'value',
        summary: `IQR bounds: ${out.lowerBound} to ${out.upperBound}.`,
        data: out.outliers.map((o) => ({ name: `${o.label} (#${o.rowNumber})`, value: o.value })),
      };
    }

    if (out.tool === 'value_distribution') {
      if (out.type === 'numeric' && Array.isArray(out.bins)) {
        return {
          type: 'bar',
          title: `Distribution of ${out.column}`,
          xKey: 'name',
          yKey: 'value',
          summary: `Min ${out.min}, Median ${out.median}, Max ${out.max}.`,
          data: out.bins.map((b) => ({ name: b.label, value: b.count })),
        };
      }
      if (Array.isArray(out.topValues) && out.topValues.length > 0) {
        return {
          type: 'bar',
          title: `Top values in ${out.column}`,
          xKey: 'name',
          yKey: 'value',
          summary: `${out.uniqueCount} unique value(s).`,
          data: out.topValues.map((tv) => ({ name: tv.value, value: tv.count })),
        };
      }
    }

    if (out.tool === 'top_or_bottom_rows' && Array.isArray(out.results) && out.results.length > 0) {
      const labelCol = dataset.columns.find((c) => c.name !== out.column && (c.inferredType === 'categorical' || c.inferredType === 'text'));
      return {
        type: 'bar',
        title: `${out.direction === 'top' ? 'Top' : 'Bottom'} ${out.results.length} rows by ${out.column}`,
        xKey: 'name',
        yKey: 'value',
        summary: `Ranked by ${out.column}.`,
        data: out.results.map((r, i) => ({
          name: labelCol ? String(r[labelCol.name] ?? `Row ${i + 1}`) : `Row ${i + 1}`,
          value: Number(r[out.column]) || 0,
        })),
      };
    }
  }

  return null;
}

function buildDeterministicReport(prompt, dataset, toolOutputs) {
  const insights = [];
  const recommendations = [];
  const summaryParts = [];

  for (const out of toolOutputs) {
    if (!out || out.error) continue;

    if (out.tool === 'group_by_aggregate' && out.results?.length) {
      const top = out.results[0];
      const topLabel = top[out.groupBy];
      const share =
        out.totalAcrossGroups > 0
          ? Math.round((top.value / out.totalAcrossGroups) * 1000) / 10
          : 0;
      summaryParts.push(
        `By ${out.groupBy}, "${topLabel}" leads in ${out.agg} of ${out.metric} with ${top.value} (${share}% of total ${out.totalAcrossGroups}).`
      );
      insights.push(
        `Top ${out.groupBy}: "${topLabel}" recorded ${top.value} (${out.agg} ${out.metric}).`
      );
      if (out.results.length > 1) {
        const last = out.results[out.results.length - 1];
        insights.push(
          `Lowest in view: "${last[out.groupBy]}" at ${last.value}.`
        );
      }
      recommendations.push(
        `Investigate what drives performance in "${topLabel}" and replicate those practices across lower-performing ${out.groupBy} segments.`
      );
    }

    if (out.tool === 'time_trend' && out.points?.length) {
      summaryParts.push(
        `Across ${out.periodCount} ${out.granularity}(s), peak ${out.metric} (${out.agg}) occurred on ${out.peakPeriod?.period} at ${out.peakPeriod?.value}.`
      );
      insights.push(
        `Peak period: ${out.peakPeriod?.period} reached ${out.peakPeriod?.value}.`
      );
      const first = out.points[0];
      const last = out.points[out.points.length - 1];
      if (first && last && first.period !== last.period) {
        insights.push(
          `Range observed from ${first.period} (${first.value}) to ${last.period} (${last.value}).`
        );
      }
      recommendations.push(
        `Audit events around ${out.peakPeriod?.period} to understand the spike driver and forecast capacity.`
      );
    }

    if (out.tool === 'compute_correlation') {
      summaryParts.push(
        `"${out.colA}" and "${out.colB}" show a ${out.strength} ${out.direction} Pearson correlation (r = ${out.pearsonR}) across ${out.pairedRows} paired rows.`
      );
      insights.push(
        `Correlation r = ${out.pearsonR} (${out.strength} ${out.direction}).`
      );
      recommendations.push(
        Math.abs(out.pearsonR) >= 0.5
          ? `Correlation does not imply causation — run a controlled segment comparison between "${out.colA}" and "${out.colB}".`
          : `Linear relationship is weak; inspect segmented groups or non-linear patterns.`
      );
    }

    if (out.tool === 'detect_anomalies') {
      summaryParts.push(
        `Detected ${out.outlierCount} outlier(s) in "${out.column}" outside the IQR bounds [${out.lowerBound}, ${out.upperBound}].`
      );
      if (out.outliers?.length) {
        const topOut = out.outliers[0];
        insights.push(
          `Most notable outlier: "${topOut.label}" (row #${topOut.rowNumber}) with value ${topOut.value} (${topOut.side}).`
        );
      }
      recommendations.push(
        `Prefer median (${dataset.columns.find((c) => c.name === out.column)?.stats?.median ?? 'N/A'}) over mean when summarizing "${out.column}" to avoid outlier distortion.`
      );
    }

    if (out.tool === 'top_or_bottom_rows' && out.results?.length) {
      const first = out.results[0];
      summaryParts.push(
        `${out.direction === 'top' ? 'Top' : 'Bottom'} ${out.results.length} row(s) by "${out.column}" start at ${first[out.column]}.`
      );
      insights.push(`Extreme value in "${out.column}": ${first[out.column]}.`);
    }

    if (out.tool === 'value_distribution') {
      if (out.type === 'numeric') {
        summaryParts.push(
          `"${out.column}" ranges from ${out.min} to ${out.max}, with mean ${out.mean} and median ${out.median}.`
        );
      } else if (out.topValues?.length) {
        summaryParts.push(
          `"${out.column}" has ${out.uniqueCount} unique values; most frequent is "${out.topValues[0].value}" (${out.topValues[0].count} rows, ${out.topValues[0].percent}%).`
        );
      }
    }

    if (out.tool === 'recommend_cleaning') {
      summaryParts.push(
        `Current Data Quality Score is ${out.qualityScore}/100 with ${out.duplicateRows} duplicate row(s), ${out.totalNullCells} missing cell(s), and ${out.totalOutliers} statistical outlier(s).`
      );
      for (const issue of (out.issues || []).slice(0, 3)) {
        insights.push(issue.message);
        recommendations.push(issue.recommendation);
      }
    }

    if (out.tool === 'get_dataset_summary') {
      if (summaryParts.length === 0) {
        summaryParts.push(
          `"${dataset.name}" contains ${out.rowCount} rows across ${out.columnCount} columns (Quality Score: ${out.qualityScore}/100).`
        );
      }
      if (out.numericSummary?.length) {
        const firstNum = out.numericSummary[0];
        insights.push(
          `"${firstNum.name}" totals ${firstNum.sum} (avg ${firstNum.mean}, median ${firstNum.median}).`
        );
      }
      if (out.topCorrelations?.length) {
        const tc = out.topCorrelations[0];
        insights.push(`Strongest correlation: ${tc.colA} ↔ ${tc.colB} (r = ${tc.value}).`);
      }
    }
  }

  if (summaryParts.length === 0) {
    summaryParts.push(
      `Analyzed "${dataset.name}" (${dataset.rowCount} rows, ${dataset.columnCount} columns) for your question: "${prompt}".`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push('Use the Clean & History tab to resolve any flagged data issues before executive reporting.');
  }

  return {
    answer: summaryParts.join(' '),
    insights: [...new Set(insights)].slice(0, 5),
    recommendations: [...new Set(recommendations)].slice(0, 4),
  };
}

function collectNumbers(value, set = new Set()) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    set.add(Math.round(value * 100) / 100);
    set.add(Math.round(value));
    return set;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectNumbers(item, set);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value)) collectNumbers(v, set);
  }
  return set;
}

function verifyReportNumbers(report, toolOutputs, dataset) {
  const sourceNums = collectNumbers(toolOutputs);
  collectNumbers(dataset.rowCount, sourceNums);
  collectNumbers(dataset.columnCount, sourceNums);
  collectNumbers(dataset.quality.score, sourceNums);

  const combinedText = [report.answer, ...(report.insights || [])].join(' ');
  const matches = combinedText.match(/-?\d+(?:\.\d+)?/g) || [];
  const checked = [];
  const warnings = [];
  let matchedCount = 0;

  for (const raw of matches) {
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    // Skip years like 2026 or tiny structural integers 0, 1, 2
    if (n >= 1990 && n <= 2100 && Number.isInteger(n)) continue;
    if (Math.abs(n) <= 2 && Number.isInteger(n)) continue;
    checked.push(n);

    const rounded2 = Math.round(n * 100) / 100;
    const isMatched =
      sourceNums.has(rounded2) ||
      sourceNums.has(Math.round(n)) ||
      [...sourceNums].some((src) => Math.abs(src - n) <= Math.max(0.15, Math.abs(src) * 0.01));

    if (isMatched) {
      matchedCount += 1;
    } else if (warnings.length < 3) {
      warnings.push(`Number "${raw}" could not be directly matched to tool output.`);
    }
  }

  const ratio = checked.length === 0 ? 1 : matchedCount / checked.length;
  const passed = ratio >= 0.75;
  const confidence = ratio >= 0.9 ? 'high' : ratio >= 0.65 ? 'medium' : 'low';

  return {
    passed,
    confidence,
    checkedNumbers: checked.length,
    matchedNumbers: matchedCount,
    warnings,
  };
}

export async function runAgentPipeline({
  prompt,
  dataset,
  rows,
  history = [],
  onEvent = () => {},
}) {
  const pipelineStart = Date.now();
  const steps = [];
  let mode = isGeminiConfigured() ? 'gemini' : 'deterministic-fallback';
  let fallbackReason = isGeminiConfigured() ? null : 'GEMINI_API_KEY not configured.';
  let model = mode === 'gemini' ? env.GEMINI_MODEL || 'gemini-2.5-flash' : 'local-tool-engine';

  const recordAndEmit = (step) => {
    const full = { ...step, timestamp: new Date() };
    steps.push(full);
    onEvent('step_complete', full);
  };

  // --- STEP 1: PLANNER AGENT ---
  onEvent('step_start', { agent: 'Planner', message: 'Planning analysis steps and selecting tools...' });
  const tPlan = Date.now();
  let planResult;

  if (mode === 'gemini') {
    try {
      const schemaSummary = dataset.columns.map((c) => ({
        name: c.name,
        type: c.inferredType,
        nulls: c.nullCount,
        unique: c.uniqueCount,
      }));
      const plannerPrompt = `You are the Planner Agent for a data analysis platform.
Given the user question and dataset schema, choose 1 to 3 analytical tool calls from the catalog below.
NEVER do math yourself. Output ONLY strict JSON:
{ "plan": ["step 1", "step 2"], "toolCalls": [{ "name": "<tool_name>", "input": { ... } }] }

Dataset: "${dataset.name}" (${dataset.rowCount} rows)
Columns: ${JSON.stringify(schemaSummary)}
Recent conversation: ${JSON.stringify(history.slice(-4).map((m) => ({ role: m.role, content: m.content.slice(0, 120) })))}
Tool catalog: ${JSON.stringify(TOOL_CATALOG)}
User question: "${prompt}"`;

      const parsed = await generateJsonWithGemini(plannerPrompt);
      if (Array.isArray(parsed.toolCalls) && parsed.toolCalls.length > 0) {
        const allowed = new Set(TOOL_CATALOG.map((t) => t.name));
        planResult = {
          plan: Array.isArray(parsed.plan) && parsed.plan.length ? parsed.plan.slice(0, 4) : ['Execute selected analytical tools.'],
          toolCalls: parsed.toolCalls.filter((tc) => allowed.has(tc.name)).slice(0, 4),
        };
      }
      if (!planResult || planResult.toolCalls.length === 0) {
        throw new Error('Planner returned no valid tool calls');
      }
    } catch (err) {
      mode = 'deterministic-fallback';
      model = 'local-tool-engine';
      fallbackReason = err.message;
      planResult = buildDeterministicPlan(prompt, dataset);
    }
  } else {
    planResult = buildDeterministicPlan(prompt, dataset);
  }

  recordAndEmit({
    agent: 'Planner',
    status: 'completed',
    summary:
      mode === 'gemini'
        ? `Gemini planned ${planResult.toolCalls.length} tool call(s): ${planResult.toolCalls.map((t) => t.name).join(', ')}.`
        : `Planned ${planResult.toolCalls.length} tool call(s): ${planResult.toolCalls.map((t) => t.name).join(', ')}.`,
    toolName: null,
    toolInput: planResult.toolCalls,
    toolOutputPreview: planResult.plan,
    durationMs: Date.now() - tPlan,
  });

  // --- STEP 2: DATA QUALITY AGENT ---
  onEvent('step_start', { agent: 'Quality', message: 'Auditing data quality before computation...' });
  const tQual = Date.now();
  const q = dataset.quality;
  const caveats = [];
  if (q.duplicateRows > 0) caveats.push(`${q.duplicateRows} duplicate row(s)`);
  if (q.totalNullCells > 0) caveats.push(`${q.totalNullCells} missing cell(s)`);
  if (q.totalOutliers > 0) caveats.push(`${q.totalOutliers} outlier(s)`);

  recordAndEmit({
    agent: 'Quality',
    status: q.score < 85 ? 'warning' : 'completed',
    summary:
      caveats.length > 0
        ? `Quality Score ${q.score}/100 — watch out for ${caveats.join(', ')}.`
        : `Quality Score ${q.score}/100 — dataset is clean for analysis.`,
    toolName: 'quality_audit',
    toolInput: { datasetVersion: dataset.version },
    toolOutputPreview: { score: q.score, completeness: q.completeness, uniqueness: q.uniqueness },
    durationMs: Date.now() - tQual,
  });

  // --- STEP 3: ANALYST AGENT (REAL TOOL EXECUTION) ---
  const toolOutputs = [];
  for (const call of planResult.toolCalls) {
    onEvent('step_start', { agent: 'Analyst', message: `Running ${call.name}...` });
    const tTool = Date.now();
    const output = executeTool(call.name, call.input || {}, dataset, rows);
    toolOutputs.push(output);

    recordAndEmit({
      agent: 'Analyst',
      status: output.error ? 'warning' : 'completed',
      summary: output.error
        ? `${call.name} note: ${output.error}`
        : `Executed ${call.name} deterministically on ${rows.length} row(s).`,
      toolName: call.name,
      toolInput: call.input || {},
      toolOutputPreview: previewOutput(output),
      durationMs: Date.now() - tTool,
    });
  }

  // --- STEP 4: VISUALIZATION AGENT ---
  onEvent('step_start', { agent: 'Visualizer', message: 'Selecting best chart configuration...' });
  const tVis = Date.now();
  const chart = buildChartFromToolOutputs(toolOutputs, dataset);

  recordAndEmit({
    agent: 'Visualizer',
    status: chart ? 'completed' : 'skipped',
    summary: chart
      ? `Generated ${chart.type.toUpperCase()} chart: "${chart.title}" (${chart.data.length} data points).`
      : 'No chart required for this query.',
    toolName: 'chart_builder',
    toolInput: null,
    toolOutputPreview: chart ? { type: chart.type, title: chart.title, points: chart.data.length } : null,
    durationMs: Date.now() - tVis,
  });

  // --- STEP 5: REPORTER AGENT ---
  onEvent('step_start', { agent: 'Reporter', message: 'Synthesizing executive insights...' });
  const tRep = Date.now();
  let report;

  if (mode === 'gemini') {
    try {
      const reporterPrompt = `You are the Reporter Agent. Write a concise, accurate executive answer grounded STRICTLY in the tool outputs below.
Do NOT invent numbers. Only cite numbers present in the tool outputs or dataset summary.
Output ONLY strict JSON:
{
  "answer": "2-4 sentence direct answer with exact numbers",
  "insights": ["insight 1", "insight 2", "insight 3"],
  "recommendations": ["actionable recommendation 1", "actionable recommendation 2"]
}

User question: "${prompt}"
Data quality caveats: ${JSON.stringify(caveats)}
Tool outputs: ${JSON.stringify(toolOutputs)}`;

      const parsed = await generateJsonWithGemini(reporterPrompt);
      if (typeof parsed.answer === 'string' && parsed.answer.trim()) {
        report = {
          answer: parsed.answer.trim(),
          insights: Array.isArray(parsed.insights) ? parsed.insights.slice(0, 5) : [],
          recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.slice(0, 4) : [],
        };
      } else {
        throw new Error('Reporter returned invalid JSON');
      }
    } catch (err) {
      mode = 'deterministic-fallback';
      model = 'local-tool-engine';
      fallbackReason = fallbackReason || err.message;
      report = buildDeterministicReport(prompt, dataset, toolOutputs);
    }
  } else {
    report = buildDeterministicReport(prompt, dataset, toolOutputs);
  }

  recordAndEmit({
    agent: 'Reporter',
    status: 'completed',
    summary: `Synthesized executive answer with ${report.insights.length} insight(s) and ${report.recommendations.length} recommendation(s).`,
    toolName: null,
    toolInput: null,
    toolOutputPreview: { insightCount: report.insights.length, recommendationCount: report.recommendations.length },
    durationMs: Date.now() - tRep,
  });

  // --- STEP 6: VERIFIER / CRITIC AGENT (HALLUCINATION CONTROL) ---
  onEvent('step_start', { agent: 'Verifier', message: 'Cross-checking numbers against tool outputs...' });
  const tVer = Date.now();
  const verification = verifyReportNumbers(report, toolOutputs, dataset);

  recordAndEmit({
    agent: 'Verifier',
    status: verification.passed ? 'completed' : 'warning',
    summary: verification.passed
      ? `Verified ${verification.matchedNumbers}/${verification.checkedNumbers} numerical claim(s) — confidence: ${verification.confidence}.`
      : `Flagged ${verification.warnings.length} unverified number(s) — confidence: ${verification.confidence}.`,
    toolName: 'numeric_grounding_check',
    toolInput: null,
    toolOutputPreview: verification,
    durationMs: Date.now() - tVer,
  });

  return {
    mode,
    model,
    fallbackReason,
    plan: planResult.plan,
    steps,
    chart,
    report,
    verification,
    totalDurationMs: Date.now() - pipelineStart,
  };
}
