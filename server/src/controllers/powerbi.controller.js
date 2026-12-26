import { z } from 'zod';
import { DataModel } from '../models/DataModel.js';
import {
  autoDetectRelationships,
  evaluateMeasureForTable,
  getOrCreateDefaultModel,
} from '../services/powerbi.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';

const updateModelSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  tables: z.array(z.any()).optional(),
  relationships: z.array(z.any()).optional(),
  measures: z.array(z.any()).optional(),
  calculatedColumns: z.array(z.any()).optional(),
  pages: z.array(z.any()).optional(),
});

const evaluateSchema = z.object({
  datasetId: z.string().min(1),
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
