import mongoose from 'mongoose';

const topValueSchema = new mongoose.Schema(
  {
    value: { type: String, required: true },
    count: { type: Number, required: true },
    percent: { type: Number, required: true },
  },
  { _id: false }
);

const histogramBinSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    min: { type: Number, required: true },
    max: { type: Number, required: true },
    count: { type: Number, required: true },
  },
  { _id: false }
);

const columnProfileSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    inferredType: {
      type: String,
      enum: ['numeric', 'date', 'boolean', 'categorical', 'text'],
      required: true,
    },
    nullCount: { type: Number, default: 0 },
    nullPercent: { type: Number, default: 0 },
    uniqueCount: { type: Number, default: 0 },
    sampleValues: { type: [mongoose.Schema.Types.Mixed], default: [] },
    stats: {
      min: Number,
      max: Number,
      mean: Number,
      median: Number,
      stdDev: Number,
      q1: Number,
      q3: Number,
      iqr: Number,
      outlierCount: Number,
      topValues: { type: [topValueSchema], default: undefined },
      histogram: { type: [histogramBinSchema], default: undefined },
    },
  },
  { _id: false }
);

const qualityIssueSchema = new mongoose.Schema(
  {
    severity: { type: String, enum: ['high', 'medium', 'low'], required: true },
    column: { type: String, default: null },
    message: { type: String, required: true },
    recommendation: { type: String, required: true },
  },
  { _id: false }
);

const cleaningLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    column: { type: String, default: null },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
    affectedRows: { type: Number, default: 0 },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const correlationPairSchema = new mongoose.Schema(
  {
    colA: { type: String, required: true },
    colB: { type: String, required: true },
    value: { type: Number, required: true },
  },
  { _id: false }
);

const datasetSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    originalFilename: {
      type: String,
      required: true,
    },
    fileType: {
      type: String,
      enum: ['csv', 'xlsx', 'json'],
      required: true,
    },
    fileSizeBytes: {
      type: Number,
      required: true,
    },
    gridFsFileId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    rowCount: {
      type: Number,
      default: 0,
    },
    columnCount: {
      type: Number,
      default: 0,
    },
    truncated: {
      type: Boolean,
      default: false,
    },
    columns: {
      type: [columnProfileSchema],
      default: [],
    },
    quality: {
      score: { type: Number, default: 100 },
      completeness: { type: Number, default: 100 },
      uniqueness: { type: Number, default: 100 },
      validity: { type: Number, default: 100 },
      duplicateRows: { type: Number, default: 0 },
      totalNullCells: { type: Number, default: 0 },
      totalOutliers: { type: Number, default: 0 },
      issues: { type: [qualityIssueSchema], default: [] },
    },
    correlations: {
      labels: { type: [String], default: [] },
      matrix: { type: [[Number]], default: [] },
      topPairs: { type: [correlationPairSchema], default: [] },
    },
    version: {
      type: Number,
      default: 1,
    },
    cleaningLog: {
      type: [cleaningLogSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['ready', 'failed'],
      default: 'ready',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.ownerId = ret.ownerId?.toString?.() || ret.ownerId;
        if (ret.gridFsFileId) {
          ret.gridFsFileId = ret.gridFsFileId.toString();
        }
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

datasetSchema.index({ ownerId: 1, createdAt: -1 });

export const Dataset = mongoose.model('Dataset', datasetSchema);
