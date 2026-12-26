import {
  cleanDataset,
  createDatasetFromUpload,
  deleteDataset,
  exportDatasetCsv,
  getDatasetById,
  getDatasetRows,
  listUserDatasets,
} from '../services/dataset.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const uploadDataset = asyncHandler(async (req, res) => {
  const dataset = await createDatasetFromUpload({
    ownerId: req.user._id,
    file: req.file,
    customName: req.body?.name,
  });

  res.status(201).json({
    success: true,
    message: 'Dataset uploaded and profiled successfully.',
    data: { dataset },
  });
});

export const getDatasets = asyncHandler(async (req, res) => {
  const datasets = await listUserDatasets(req.user._id);
  res.status(200).json({
    success: true,
    data: { datasets },
  });
});

export const getDataset = asyncHandler(async (req, res) => {
  const dataset = await getDatasetById(req.params.id, req.user._id);
  res.status(200).json({
    success: true,
    data: { dataset },
  });
});

export const getRows = asyncHandler(async (req, res) => {
  const result = await getDatasetRows(req.params.id, req.user._id, req.validatedQuery);
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const applyCleaning = asyncHandler(async (req, res) => {
  const result = await cleanDataset(req.params.id, req.user._id, req.body);
  res.status(200).json({
    success: true,
    message: result.summary.note,
    data: result,
  });
});

export const exportCsv = asyncHandler(async (req, res) => {
  const { filename, csv } = await exportDatasetCsv(req.params.id, req.user._id);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});

export const removeDataset = asyncHandler(async (req, res) => {
  const result = await deleteDataset(req.params.id, req.user._id);
  res.status(200).json({
    success: true,
    message: 'Dataset deleted successfully.',
    data: result,
  });
});
