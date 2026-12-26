import mongoose from 'mongoose';

const chartSpecSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['bar', 'line', 'pie', 'scatter'], required: true },
    title: { type: String, required: true },
    xKey: { type: String, required: true },
    yKey: { type: String, required: true },
    summary: { type: String, default: '' },
    data: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    agentRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'AgentRun', default: null },
    chart: { type: chartSpecSchema, default: null },
    insights: { type: [String], default: [] },
    recommendations: { type: [String], default: [] },
    verified: { type: Boolean, default: null },
    confidence: { type: String, enum: ['high', 'medium', 'low'], default: null },
    mode: { type: String, enum: ['gemini', 'deterministic-fallback'], default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const analysisSessionSchema = new mongoose.Schema(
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
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    messages: {
      type: [messageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.ownerId = ret.ownerId?.toString?.() || ret.ownerId;
        ret.datasetId = ret.datasetId?.toString?.() || ret.datasetId;
        if (Array.isArray(ret.messages)) {
          ret.messages = ret.messages.map((m) => ({
            ...m,
            agentRunId: m.agentRunId?.toString?.() || m.agentRunId || null,
          }));
        }
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

analysisSessionSchema.index({ ownerId: 1, datasetId: 1, updatedAt: -1 });

export const AnalysisSession = mongoose.model(
  'AnalysisSession',
  analysisSessionSchema,
  'analysis_sessions'
);
