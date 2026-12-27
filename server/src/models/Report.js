import mongoose from 'mongoose';

const reportChartSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['bar', 'horizontal_bar', 'line', 'pie', 'scatter', 'radar'],
      required: true,
    },
    title: { type: String, required: true },
    xKey: { type: String, required: true },
    yKey: { type: String, required: true },
    summary: { type: String, default: '' },
    data: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { _id: false }
);

const reportSectionSchema = new mongoose.Schema(
  {
    heading: { type: String, required: true },
    body: { type: String, required: true },
    bullets: { type: [String], default: [] },
  },
  { _id: false }
);

const reportSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    datasetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Dataset',
      required: true,
      index: true,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AnalysisSession',
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    executiveSummary: {
      type: String,
      required: true,
    },
    datasetSnapshot: {
      name: String,
      rowCount: Number,
      columnCount: Number,
      version: Number,
      fileType: String,
      qualityScore: Number,
      completeness: Number,
      uniqueness: Number,
      validity: Number,
      duplicateRows: Number,
      totalNullCells: Number,
      totalOutliers: Number,
    },
    sections: {
      type: [reportSectionSchema],
      default: [],
    },
    keyInsights: {
      type: [String],
      default: [],
    },
    recommendations: {
      type: [String],
      default: [],
    },
    charts: {
      type: [reportChartSchema],
      default: [],
    },
    mode: {
      type: String,
      enum: ['gemini', 'deterministic-fallback'],
      default: 'deterministic-fallback',
    },
    isPublic: {
      type: Boolean,
      default: false,
    },
    shareToken: {
      type: String,
      unique: true,
      sparse: true,
    },
    viewCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.ownerId = ret.ownerId?.toString?.() || ret.ownerId;
        ret.datasetId = ret.datasetId?.toString?.() || ret.datasetId;
        ret.sessionId = ret.sessionId?.toString?.() || ret.sessionId || null;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

reportSchema.index({ ownerId: 1, createdAt: -1 });

export const Report = mongoose.model('Report', reportSchema);
