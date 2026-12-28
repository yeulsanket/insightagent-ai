import path from 'node:path';
import { Readable } from 'node:stream';
import { Dataset } from '../models/Dataset.js';
import { DatasetRow } from '../models/DatasetRow.js';
import { getGridFSBucket } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  applyCleaningAction,
  parseDatasetBuffer,
  profileDataset,
  rowsToCsv,
} from '../utils/eda.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const INSERT_BATCH_SIZE = 1000;

function detectFileType(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.csv') return 'csv';
  if (ext === '.xlsx') return 'xlsx';
  if (ext === '.json') return 'json';
  throw new AppError(`Unsupported file extension "${ext}".`, 400, 'UNSUPPORTED_FILE_TYPE');
}

function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function uploadBufferToGridFS(buffer, filename, metadata) {
  const bucket = getGridFSBucket();
  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, { metadata });
    Readable.from(buffer)
      .pipe(uploadStream)
      .on('error', reject)
      .on('finish', () => resolve(uploadStream.id));
  });
}

async function insertRowsInBatches(datasetId, rows) {
  for (let i = 0; i < rows.length; i += INSERT_BATCH_SIZE) {
    const slice = rows.slice(i, i + INSERT_BATCH_SIZE);
    const docs = slice.map((data, offset) => ({
      datasetId,
      rowIndex: i + offset,
      data,
    }));
    await DatasetRow.insertMany(docs, { ordered: false });
  }
}

export async function getOwnedDatasetDoc(datasetId, ownerId) {
  const dataset = await Dataset.findOne({ _id: datasetId, ownerId });
  if (!dataset) {
    throw new AppError('Dataset not found.', 404, 'DATASET_NOT_FOUND');
  }
  return dataset;
}

export const uploadDataset = asyncHandler(async (req, res) => {
  const ownerId = req.user._id;
  const file = req.file;
  const customName = req.body?.name;

  if (!file) {
    throw new AppError('Please attach a CSV, XLSX, or JSON file.', 400, 'FILE_REQUIRED');
  }

  const fileType = detectFileType(file.originalname);
  const { headers, rows, truncated } = await parseDatasetBuffer(file.buffer, fileType);
  const profile = profileDataset(headers, rows);

  const defaultName = path.basename(file.originalname, path.extname(file.originalname)).trim();
  const name = (customName || defaultName || 'Untitled Dataset').slice(0, 120);

  // Store original raw file in MongoDB GridFS for auditing & reproducibility
  const gridFsFileId = await uploadBufferToGridFS(file.buffer, file.originalname, {
    ownerId: ownerId.toString(),
    fileType,
    uploadedAt: new Date(),
  });

  let dataset;
  try {
    dataset = await Dataset.create({
      ownerId,
      name,
      originalFilename: file.originalname,
      fileType,
      fileSizeBytes: file.size,
      gridFsFileId,
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      truncated,
      columns: profile.columns,
      quality: profile.quality,
      correlations: profile.correlations,
      version: 1,
      cleaningLog: [
        {
          action: 'upload',
          affectedRows: profile.rowCount,
          note: `Ingested ${profile.rowCount} row(s) and ${profile.columnCount} column(s) from ${file.originalname}.`,
          timestamp: new Date(),
        },
      ],
      status: 'ready',
    });

    await insertRowsInBatches(dataset._id, rows);

    res.status(201).json({
      success: true,
      message: 'Dataset uploaded and profiled successfully.',
      data: { dataset: dataset.toJSON() },
    });
  } catch (err) {
    // Best-effort rollback so orphan files/rows don't stay in MongoDB
    if (dataset?._id) {
      await DatasetRow.deleteMany({ datasetId: dataset._id }).catch(() => {});
      await Dataset.deleteOne({ _id: dataset._id }).catch(() => {});
    }
    try {
      await getGridFSBucket().delete(gridFsFileId);
    } catch {
      // ignore rollback error
    }
    throw err;
  }
});

export const getDatasets = asyncHandler(async (req, res) => {
  const docs = await Dataset.find({ ownerId: req.user._id })
    .select(
      'name originalFilename fileType fileSizeBytes rowCount columnCount truncated quality.score quality.duplicateRows quality.totalNullCells quality.totalOutliers version status createdAt updatedAt'
    )
    .sort({ createdAt: -1 })
    .lean();

  const datasets = docs.map((d) => ({
    id: d._id.toString(),
    name: d.name,
    originalFilename: d.originalFilename,
    fileType: d.fileType,
    fileSizeBytes: d.fileSizeBytes,
    rowCount: d.rowCount,
    columnCount: d.columnCount,
    truncated: d.truncated,
    qualityScore: d.quality?.score ?? 100,
    duplicateRows: d.quality?.duplicateRows ?? 0,
    totalNullCells: d.quality?.totalNullCells ?? 0,
    totalOutliers: d.quality?.totalOutliers ?? 0,
    version: d.version,
    status: d.status,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  }));

  res.status(200).json({
    success: true,
    data: { datasets },
  });
});

export const getDataset = asyncHandler(async (req, res) => {
  const dataset = await getOwnedDatasetDoc(req.params.id, req.user._id);
  res.status(200).json({
    success: true,
    data: { dataset: dataset.toJSON() },
  });
});

export const getRows = asyncHandler(async (req, res) => {
  const { page, limit, search, sortBy, sortDir } = req.validatedQuery;
  const dataset = await getOwnedDatasetDoc(req.params.id, req.user._id);
  const validColumns = dataset.columns.map((c) => c.name);

  const filter = { datasetId: dataset._id };
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = validColumns.map((col) => ({ [`data.${col}`]: regex }));
  }

  let sort = { rowIndex: 1 };
  if (sortBy && validColumns.includes(sortBy)) {
    sort = { [`data.${sortBy}`]: sortDir === 'desc' ? -1 : 1, rowIndex: 1 };
  }

  const skip = (page - 1) * limit;
  const [totalFiltered, rowDocs] = await Promise.all([
    DatasetRow.countDocuments(filter),
    DatasetRow.find(filter).sort(sort).skip(skip).limit(limit).select('rowIndex data -_id').lean(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      columns: validColumns,
      rows: rowDocs.map((r) => ({ __rowIndex: r.rowIndex, ...r.data })),
      pagination: {
        page,
        limit,
        totalRows: totalFiltered,
        totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
      },
    },
  });
});

export const applyCleaning = asyncHandler(async (req, res) => {
  const dataset = await getOwnedDatasetDoc(req.params.id, req.user._id);
  const options = req.body;
  const headers = dataset.columns.map((c) => c.name);

  const rowDocs = await DatasetRow.find({ datasetId: dataset._id })
    .sort({ rowIndex: 1 })
    .select('data -_id')
    .lean();
  const rows = rowDocs.map((r) => r.data);

  const { updatedRows, affectedRows, note } = applyCleaningAction(
    headers,
    rows,
    dataset.columns,
    options
  );

  if (affectedRows > 0) {
    await DatasetRow.deleteMany({ datasetId: dataset._id });
    await insertRowsInBatches(dataset._id, updatedRows);
  }

  const profile = profileDataset(headers, updatedRows);
  dataset.rowCount = profile.rowCount;
  dataset.columnCount = profile.columnCount;
  dataset.columns = profile.columns;
  dataset.quality = profile.quality;
  dataset.correlations = profile.correlations;
  if (affectedRows > 0) {
    dataset.version += 1;
  }
  dataset.cleaningLog.push({
    action: options.action,
    column: options.column || null,
    value: options.value ?? null,
    affectedRows,
    note,
    timestamp: new Date(),
  });

  await dataset.save();

  res.status(200).json({
    success: true,
    message: note,
    data: {
      dataset: dataset.toJSON(),
      summary: { action: options.action, affectedRows, note },
    },
  });
});

export const exportCsv = asyncHandler(async (req, res) => {
  const dataset = await getOwnedDatasetDoc(req.params.id, req.user._id);
  const headers = dataset.columns.map((c) => c.name);
  const rowDocs = await DatasetRow.find({ datasetId: dataset._id })
    .sort({ rowIndex: 1 })
    .select('data -_id')
    .lean();
  const rows = rowDocs.map((r) => r.data);
  const csv = rowsToCsv(headers, rows);
  const safeName = dataset.name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'dataset';
  const filename = `${safeName}_v${dataset.version}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});

export const removeDataset = asyncHandler(async (req, res) => {
  const dataset = await getOwnedDatasetDoc(req.params.id, req.user._id);

  await DatasetRow.deleteMany({ datasetId: dataset._id });
  if (dataset.gridFsFileId) {
    try {
      await getGridFSBucket().delete(dataset.gridFsFileId);
    } catch {
      // File may already be missing; proceed with metadata removal
    }
  }
  await Dataset.deleteOne({ _id: dataset._id });

  res.status(200).json({
    success: true,
    message: 'Dataset deleted successfully.',
    data: { deletedId: req.params.id },
  });
});
