import mongoose from 'mongoose';
import { z } from 'zod';
import { DataModel } from '../models/DataModel.js';
import {
  autoDetectRelationships,
  evaluateMeasureForTable,
  getOrCreateDefaultModel,
} from '../services/powerbi.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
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

export const getModels = asyncHandler(async (req, res) => {
  const defaultModel = await getOrCreateDefaultModel(req.user._id);
  res.status(200).json({
    success: true,
    data: { model: defaultModel.toJSON() },
  });
});

export const getModel = asyncHandler(async (req, res) => {
  const model = await DataModel.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!model) throw new AppError('Data model not found.', 404, 'MODEL_NOT_FOUND');
  res.status(200).json({
    success: true,
    data: { model: model.toJSON() },
  });
});

export const updateModel = asyncHandler(async (req, res) => {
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
});

export const detectRelationships = asyncHandler(async (req, res) => {
  const result = await autoDetectRelationships(req.params.id, req.user._id);
  res.status(200).json({
    success: true,
    message:
      result.addedCount > 0
        ? `Auto-detected ${result.addedCount} relationship(s).`
        : 'No new relationships detected between tables.',
    data: result,
  });
});

export const evaluateMeasure = asyncHandler(async (req, res) => {
  const parsed = evaluateSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError('datasetId and expression are required.', 400, 'VALIDATION_ERROR');
  }
  const result = await evaluateMeasureForTable({
    ownerId: req.user._id,
    ...parsed.data,
  });
  res.status(200).json({
    success: true,
    data: result,
  });
});
