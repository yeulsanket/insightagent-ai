import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Dataset } from '../models/Dataset.js';
import { DatasetRow } from '../models/DatasetRow.js';
import { DataModel } from '../models/DataModel.js';
import { AppError } from '../middleware/errorHandler.js';

const tableNodeSchema = z.object({
  datasetId: z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid datasetId'),
  alias: z.string().trim().min(1).max(120),
  posX: z.number().finite().min(0).max(10000),
  posY: z.number().finite().min(0).max(10000),
});

const relationshipSchema = z.object({
  id: z.string().min(1).max(80),
  fromTableId: z.string().min(1).max(80),
  fromColumn: z.string().min(1).max(120),
  toTableId: z.string().min(1).max(80),
  toColumn: z.string().min(1).max(120),
  cardinality: z.enum(['1:1', '1:*', '*:1', '*:*']),
  crossFilter: z.enum(['single', 'both']),
  isActive: z.boolean(),
});

const measureSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  tableId: z.string().min(1).max(80),
  expression: z.string().min(1).max(400),
  format: z.enum(['number', 'currency', 'percent']),
});

const calcColSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  tableId: z.string().min(1).max(80),
  expression: z.string().min(1).max(400),
});

const visualSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(['kpi', 'column', 'bar', 'area', 'line', 'pie', 'scatter', 'table', 'bar3d']),
  title: z.string().trim().min(1).max(140),
  tableId: z.string().min(1).max(80),
  xField: z.string().max(120).optional().default(''),
  yField: z.string().max(120).optional().default(''),
  agg: z.enum(['sum', 'avg', 'count', 'min', 'max']).optional().default('sum'),
  span: z.number().int().min(1).max(3).optional().default(1),
});

const pageSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  slicers: z.array(z.string().max(120)).max(8).default([]),
  visuals: z.array(visualSchema).max(24).default([]),
});

const updateModelSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  tables: z.array(tableNodeSchema).max(30).optional(),
  relationships: z.array(relationshipSchema).max(80).optional(),
  measures: z.array(measureSchema).max(60).optional(),
  calculatedColumns: z.array(calcColSchema).max(60).optional(),
  pages: z.array(pageSchema).max(20).optional(),
});

const evaluateSchema = z.object({
  datasetId: z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid datasetId'),
  expression: z.string().min(1).max(400),
});

function toNum(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/,/g, '').trim());
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/**
 * Safe arithmetic expression parser (recursive descent, ZERO eval()).
 */
function evalArithmetic(expr) {
  const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens || tokens.length === 0) return 0;
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parsePrimary() {
    const tok = peek();
    if (tok === '(') {
      consume();
      const val = parseExpr();
      if (peek() === ')') consume();
      return val;
    }
    if (tok === '-') {
      consume();
      return -parsePrimary();
    }
    if (tok === '+') {
      consume();
      return parsePrimary();
    }
    const n = Number(consume());
    return Number.isFinite(n) ? n : 0;
  }

  function parseTerm() {
    let left = parsePrimary();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePrimary();
      left = op === '*' ? left * right : right === 0 ? 0 : left / right;
    }
    return left;
  }

  function parseExpr() {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  const result = parseExpr();
  return Number.isFinite(result) ? Math.round(result * 10000) / 10000 : 0;
}

function aggColumn(rows, colName, fn) {
  const key = colName.replace(/^\[|\]$/g, '').trim();
  if (fn === 'COUNT') {
    return rows.filter((r) => r[key] !== null && r[key] !== undefined && r[key] !== '').length;
  }
  if (fn === 'DISTINCTCOUNT') {
    return new Set(
      rows
        .map((r) => r[key])
        .filter((v) => v !== null && v !== undefined && v !== '')
        .map(String)
    ).size;
  }
  const nums = rows.map((r) => toNum(r[key])).filter((n) => n !== null);
  if (nums.length === 0) return 0;
  if (fn === 'SUM') return nums.reduce((a, b) => a + b, 0);
  if (fn === 'AVERAGE' || fn === 'AVG') return nums.reduce((a, b) => a + b, 0) / nums.length;
  if (fn === 'MIN') return Math.min(...nums);
  if (fn === 'MAX') return Math.max(...nums);
  if (fn === 'MEDIAN') {
    const s = [...nums].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
  }
  return 0;
}

/**
 * Evaluates DAX-like measure expressions safely (no eval()).
 */
export function evaluateDaxMeasure(expression, rows) {
  let expr = String(expression || '').trim();
  if (!expr) return { value: 0, error: 'Empty expression' };

  try {
    for (let iter = 0; iter < 5; iter += 1) {
      const m = /DIVIDE\s*\(([^()]+|\([^()]*\))+,\s*([^()]+|\([^()]*\))+\)/i.exec(expr);
      if (!m) break;
      const inner = m[0].slice(m[0].indexOf('(') + 1, -1);
      let depth = 0;
      let commaIdx = -1;
      for (let i = 0; i < inner.length; i += 1) {
        if (inner[i] === '(') depth += 1;
        else if (inner[i] === ')') depth -= 1;
        else if (inner[i] === ',' && depth === 0) {
          commaIdx = i;
          break;
        }
      }
      if (commaIdx === -1) break;
      const numVal = evaluateDaxMeasure(inner.slice(0, commaIdx), rows).value;
      const denVal = evaluateDaxMeasure(inner.slice(commaIdx + 1), rows).value;
      const divRes = denVal === 0 ? 0 : numVal / denVal;
      expr = expr.replace(m[0], String(divRes));
    }

    const fnRegex = /(DISTINCTCOUNT|AVERAGE|MEDIAN|COUNT|SUM|AVG|MIN|MAX)\s*\(\s*([^)]+)\s*\)/gi;
    expr = expr.replace(fnRegex, (_full, fn, arg) => {
      const cleanCol = String(arg).trim().replace(/^['"\[]|['"\]]$/g, '');
      const val = aggColumn(rows, cleanCol, fn.toUpperCase());
      return String(val);
    });

    if (!/^[\d\s+\-*/().]+$/.test(expr)) {
      return { value: 0, error: 'Unsupported syntax. Use SUM(col), AVERAGE(col), COUNT(col), DIVIDE(a, b), +, -, *, /' };
    }

    return { value: evalArithmetic(expr), error: null };
  } catch (err) {
    return { value: 0, error: err.message };
  }
}

function buildDefaultPage(dataset) {
  if (!dataset) {
    return { id: crypto.randomUUID(), name: 'Page 1', slicers: [], visuals: [] };
  }
  const dsId = dataset._id ? dataset._id.toString() : dataset.id;
  const numCols = dataset.columns.filter((c) => c.inferredType === 'numeric');
  const catCols = dataset.columns.filter((c) => c.inferredType === 'categorical');
  const dateCols = dataset.columns.filter((c) => c.inferredType === 'date');

  const metric =
    numCols.find((c) => /revenue|sales|amount|total|profit/i.test(c.name)) || numCols[0];
  const profit = numCols.find(
    (c) => c.name !== metric?.name && /profit|margin|net/i.test(c.name)
  );
  const group1 =
    catCols.find((c) => /region|city|state|country/i.test(c.name)) || catCols[0];
  const group2 =
    catCols.find((c) => c.name !== group1?.name && /category|product|segment/i.test(c.name)) ||
    catCols.find((c) => c.name !== group1?.name);
  const dateCol = dateCols[0];

  const visuals = [];
  if (metric) {
    visuals.push({ id: crypto.randomUUID(), type: 'kpi', title: `Total ${metric.name}`, tableId: dsId, xField: '', yField: metric.name, agg: 'sum', span: 1 });
  }
  if (profit) {
    visuals.push({ id: crypto.randomUUID(), type: 'kpi', title: `Total ${profit.name}`, tableId: dsId, xField: '', yField: profit.name, agg: 'sum', span: 1 });
  }
  if (metric) {
    visuals.push({ id: crypto.randomUUID(), type: 'kpi', title: `Avg ${metric.name}`, tableId: dsId, xField: '', yField: metric.name, agg: 'avg', span: 1 });
  }
  if (group1 && metric) {
    visuals.push({ id: crypto.randomUUID(), type: 'bar3d', title: `3D ${metric.name} by ${group1.name}`, tableId: dsId, xField: group1.name, yField: metric.name, agg: 'sum', span: 2 });
  }
  if (group2 && metric) {
    visuals.push({ id: crypto.randomUUID(), type: 'pie', title: `${metric.name} Share by ${group2.name}`, tableId: dsId, xField: group2.name, yField: metric.name, agg: 'sum', span: 1 });
  }
  if (dateCol && metric) {
    visuals.push({ id: crypto.randomUUID(), type: 'area', title: `${metric.name} Trend Over Time`, tableId: dsId, xField: dateCol.name, yField: metric.name, agg: 'sum', span: 2 });
  }
  if (group1 && metric) {
    visuals.push({ id: crypto.randomUUID(), type: 'table', title: `${group1.name} Summary Matrix`, tableId: dsId, xField: group1.name, yField: metric.name, agg: 'sum', span: 1 });
  }

  return {
    id: crypto.randomUUID(),
    name: 'Executive Overview',
    slicers: [group1?.name, group2?.name].filter(Boolean),
    visuals,
  };
}

export const getModels = async (req, res) => {
  const ownerId = req.user._id;
  let model = await DataModel.findOne({ ownerId }).sort({ updatedAt: -1 });
  const datasets = await Dataset.find({ ownerId }).sort({ createdAt: -1 }).lean();

  if (!model) {
    const tables = datasets.slice(0, 8).map((ds, i) => ({
      datasetId: ds._id,
      alias: ds.name,
      posX: 60 + (i % 3) * 320,
      posY: 60 + Math.floor(i / 3) * 310,
    }));

    const primaryDs = datasets[0];
    const measures = [];
    if (primaryDs) {
      const dsId = primaryDs._id.toString();
      const revCol = primaryDs.columns.find((c) => /revenue|sales|amount/i.test(c.name));
      const profCol = primaryDs.columns.find((c) => /profit|margin/i.test(c.name));
      if (revCol) {
        measures.push({ id: crypto.randomUUID(), name: `Total ${revCol.name}`, tableId: dsId, expression: `SUM(${revCol.name})`, format: 'currency' });
      }
      if (revCol && profCol) {
        measures.push({ id: crypto.randomUUID(), name: 'Net Margin %', tableId: dsId, expression: `DIVIDE(SUM(${profCol.name}), SUM(${revCol.name})) * 100`, format: 'percent' });
      }
    }

    model = await DataModel.create({
      ownerId,
      name: 'Main BI Workspace',
      tables,
      relationships: [],
      measures,
      calculatedColumns: [],
      pages: [buildDefaultPage(primaryDs)],
    });
  } else {
    const existingIds = new Set(model.tables.map((t) => t.datasetId.toString()));
    let changed = false;
    for (const ds of datasets) {
      if (!existingIds.has(ds._id.toString())) {
        const idx = model.tables.length;
        model.tables.push({
          datasetId: ds._id,
          alias: ds.name,
          posX: 60 + (idx % 3) * 320,
          posY: 60 + Math.floor(idx / 3) * 310,
        });
        changed = true;
      }
    }
    if (changed) await model.save();
  }

  res.status(200).json({
    success: true,
    data: { model: model.toJSON() },
  });
};

export const getModel = async (req, res) => {
  const model = await DataModel.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!model) throw new AppError('Data model not found.', 404, 'MODEL_NOT_FOUND');
  res.status(200).json({
    success: true,
    data: { model: model.toJSON() },
  });
};

export const updateModel = async (req, res) => {
  const parsed = updateModelSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError('Invalid data model payload.', 400, 'VALIDATION_ERROR');
  }
  const model = await DataModel.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!model) throw new AppError('Data model not found.', 404, 'MODEL_NOT_FOUND');

  for (const key of ['name', 'tables', 'relationships', 'measures', 'calculatedColumns', 'pages']) {
    if (parsed.data[key] !== undefined) {
      model[key] = parsed.data[key];
    }
  }
  await model.save();

  res.status(200).json({
    success: true,
    message: 'Power BI model saved.',
    data: { model: model.toJSON() },
  });
};

export const detectRelationships = async (req, res) => {
  const model = await DataModel.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!model) throw new AppError('Data model not found.', 404, 'MODEL_NOT_FOUND');

  const dsIds = model.tables.map((t) => t.datasetId);
  const datasets = await Dataset.find({ _id: { $in: dsIds }, ownerId: req.user._id }).lean();
  const existingKeys = new Set(
    model.relationships.map(
      (r) => `${r.fromTableId}:${r.fromColumn}->${r.toTableId}:${r.toColumn}`
    )
  );
  const added = [];

  for (let i = 0; i < datasets.length; i += 1) {
    for (let j = i + 1; j < datasets.length; j += 1) {
      const a = datasets[i];
      const b = datasets[j];
      const aId = a._id.toString();
      const bId = b._id.toString();

      for (const colA of a.columns) {
        const normA = colA.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normA.length < 3) continue;
        const matchB = b.columns.find((cb) => {
          const normB = cb.name.toLowerCase().replace(/[^a-z0-9]/g, '');
          return normA === normB && cb.inferredType === colA.inferredType;
        });
        if (!matchB) continue;

        const key1 = `${aId}:${colA.name}->${bId}:${matchB.name}`;
        const key2 = `${bId}:${matchB.name}->${aId}:${colA.name}`;
        if (existingKeys.has(key1) || existingKeys.has(key2)) continue;

        const aUnique = colA.uniqueCount >= a.rowCount * 0.95;
        const bUnique = matchB.uniqueCount >= b.rowCount * 0.95;
        const cardinality =
          aUnique && bUnique ? '1:1' : aUnique ? '1:*' : bUnique ? '*:1' : '*:*';

        const rel = {
          id: crypto.randomUUID(),
          fromTableId: aId,
          fromColumn: colA.name,
          toTableId: bId,
          toColumn: matchB.name,
          cardinality,
          crossFilter: 'single',
          isActive: true,
        };
        model.relationships.push(rel);
        existingKeys.add(key1);
        added.push(rel);
      }
    }
  }

  if (added.length > 0) await model.save();

  res.status(200).json({
    success: true,
    message:
      added.length > 0
        ? `Auto-detected ${added.length} relationship(s).`
        : 'No new relationships detected between tables.',
    data: { model: model.toJSON(), addedCount: added.length, added },
  });
};

export const evaluateMeasure = async (req, res) => {
  const parsed = evaluateSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError('datasetId and expression are required.', 400, 'VALIDATION_ERROR');
  }
  const ds = await Dataset.findOne({ _id: parsed.data.datasetId, ownerId: req.user._id });
  if (!ds) throw new AppError('Dataset not found.', 404, 'DATASET_NOT_FOUND');

  const rowDocs = await DatasetRow.find({ datasetId: ds._id })
    .select('data -_id')
    .limit(5000)
    .lean();
  const rows = rowDocs.map((r) => r.data);
  const result = evaluateDaxMeasure(parsed.data.expression, rows);

  res.status(200).json({
    success: true,
    data: result,
  });
};
