import mongoose from 'mongoose';

const agentStepSchema = new mongoose.Schema(
  {
    agent: {
      type: String,
      enum: ['Planner', 'Quality', 'Analyst', 'Visualizer', 'Reporter', 'Verifier'],
      required: true,
    },
    status: {
      type: String,
      enum: ['completed', 'warning', 'skipped', 'failed'],
      default: 'completed',
    },
    summary: { type: String, required: true },
    toolName: { type: String, default: null },
    toolInput: { type: mongoose.Schema.Types.Mixed, default: null },
    toolOutputPreview: { type: mongoose.Schema.Types.Mixed, default: null },
    durationMs: { type: Number, default: 0 },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const agentRunSchema = new mongoose.Schema(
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
      required: true,
      index: true,
    },
    prompt: { type: String, required: true },
    mode: {
      type: String,
      enum: ['gemini', 'deterministic-fallback'],
      default: 'gemini',
    },
    model: { type: String, default: 'gemini-2.5-flash' },
    status: {
      type: String,
      enum: ['running', 'completed', 'failed'],
      default: 'running',
    },
    plan: { type: [String], default: [] },
    steps: { type: [agentStepSchema], default: [] },
    verification: {
      passed: { type: Boolean, default: true },
      confidence: { type: String, enum: ['high', 'medium', 'low'], default: 'high' },
      checkedNumbers: { type: Number, default: 0 },
      matchedNumbers: { type: Number, default: 0 },
      warnings: { type: [String], default: [] },
    },
    totalDurationMs: { type: Number, default: 0 },
    fallbackReason: { type: String, default: null },
    error: { type: String, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.ownerId = ret.ownerId?.toString?.() || ret.ownerId;
        ret.datasetId = ret.datasetId?.toString?.() || ret.datasetId;
        ret.sessionId = ret.sessionId?.toString?.() || ret.sessionId;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

agentRunSchema.index({ ownerId: 1, createdAt: -1 });

export const AgentRun = mongoose.model('AgentRun', agentRunSchema, 'agent_runs');
