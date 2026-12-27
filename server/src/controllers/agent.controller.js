import mongoose from 'mongoose';
import { z } from 'zod';
import { DatasetRow } from '../models/DatasetRow.js';
import { AnalysisSession } from '../models/AnalysisSession.js';
import { AgentRun } from '../models/AgentRun.js';
import { getOwnedDatasetDoc } from '../services/dataset.service.js';
import { runAgentPipeline } from '../agents/orchestrator.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';

export const analyzeBodySchema = z.object({
  datasetId: z.string().min(1, 'datasetId is required'),
  prompt: z.string().trim().min(2, 'Please ask a question (at least 2 characters)').max(600),
  sessionId: z.string().optional(),
});

function sendSseEvent(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

export const analyzeStream = async (req, res, next) => {
  const parsed = analyzeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return next(
      new AppError(
        parsed.error.issues[0]?.message || 'Invalid analysis request',
        400,
        'VALIDATION_ERROR'
      )
    );
  }

  const { datasetId, prompt, sessionId } = parsed.data;
  let dataset;
  try {
    dataset = await getOwnedDatasetDoc(datasetId, req.user._id);
  } catch (err) {
    return next(err);
  }

  // Prepare SSE response headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let session;
  let agentRun;

  try {
    if (sessionId) {
      if (!mongoose.isValidObjectId(sessionId)) {
        throw new AppError('Invalid session identifier.', 400, 'INVALID_ID');
      }
      session = await AnalysisSession.findOne({
        _id: sessionId,
        ownerId: req.user._id,
        datasetId: dataset._id,
      });
    }
    if (!session) {
      session = await AnalysisSession.create({
        ownerId: req.user._id,
        datasetId: dataset._id,
        title: prompt.slice(0, 80),
        messages: [],
      });
    }

    const historySnapshot = [...session.messages];

    session.messages.push({
      role: 'user',
      content: prompt,
      createdAt: new Date(),
    });
    await session.save();

    agentRun = await AgentRun.create({
      ownerId: req.user._id,
      datasetId: dataset._id,
      sessionId: session._id,
      prompt,
      status: 'running',
    });

    sendSseEvent(res, 'session', {
      sessionId: session._id.toString(),
      agentRunId: agentRun._id.toString(),
      title: session.title,
    });

    const rowDocs = await DatasetRow.find({ datasetId: dataset._id })
      .sort({ rowIndex: 1 })
      .select('data -_id')
      .lean();
    const rows = rowDocs.map((r) => r.data);

    const result = await runAgentPipeline({
      prompt,
      dataset: dataset.toJSON(),
      rows,
      history: historySnapshot,
      onEvent: (event, payload) => {
        sendSseEvent(res, event, payload);
      },
    });

    agentRun.mode = result.mode;
    agentRun.model = result.model;
    agentRun.fallbackReason = result.fallbackReason;
    agentRun.status = 'completed';
    agentRun.plan = result.plan;
    agentRun.steps = result.steps;
    agentRun.verification = result.verification;
    agentRun.totalDurationMs = result.totalDurationMs;
    await agentRun.save();

    const assistantMessage = {
      role: 'assistant',
      content: result.report.answer,
      agentRunId: agentRun._id,
      chart: result.chart,
      insights: result.report.insights,
      recommendations: result.report.recommendations,
      verified: result.verification.passed,
      confidence: result.verification.confidence,
      mode: result.mode,
      createdAt: new Date(),
    };

    session.messages.push(assistantMessage);
    await session.save();

    sendSseEvent(res, 'done', {
      sessionId: session._id.toString(),
      agentRun: agentRun.toJSON(),
      message: {
        ...assistantMessage,
        agentRunId: agentRun._id.toString(),
      },
    });
  } catch (err) {
    console.error('[Agent Pipeline Error]', err);
    if (agentRun) {
      agentRun.status = 'failed';
      agentRun.error = err.message;
      await agentRun.save().catch(() => {});
    }
    sendSseEvent(res, 'error', {
      message: err.message || 'Agent pipeline failed unexpectedly.',
    });
  } finally {
    res.end();
  }
};

export const listSessions = asyncHandler(async (req, res) => {
  const filter = { ownerId: req.user._id };
  if (req.query.datasetId !== undefined && req.query.datasetId !== '') {
    if (typeof req.query.datasetId !== 'string' || !mongoose.isValidObjectId(req.query.datasetId)) {
      throw new AppError('Invalid datasetId query parameter.', 400, 'INVALID_ID');
    }
    filter.datasetId = req.query.datasetId;
  }

  const sessions = await AnalysisSession.find(filter)
    .select('title datasetId createdAt updatedAt messages')
    .sort({ updatedAt: -1 })
    .limit(30)
    .lean();

  res.status(200).json({
    success: true,
    data: {
      sessions: sessions.map((s) => ({
        id: s._id.toString(),
        datasetId: s.datasetId.toString(),
        title: s.title,
        messageCount: s.messages?.length || 0,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      })),
    },
  });
});

export const getSession = asyncHandler(async (req, res) => {
  const session = await AnalysisSession.findOne({
    _id: req.params.id,
    ownerId: req.user._id,
  });
  if (!session) throw new AppError('Analysis session not found.', 404, 'SESSION_NOT_FOUND');

  res.status(200).json({
    success: true,
    data: { session: session.toJSON() },
  });
});

export const deleteSession = asyncHandler(async (req, res) => {
  const session = await AnalysisSession.findOneAndDelete({
    _id: req.params.id,
    ownerId: req.user._id,
  });
  if (!session) throw new AppError('Analysis session not found.', 404, 'SESSION_NOT_FOUND');
  await AgentRun.deleteMany({ sessionId: session._id });

  res.status(200).json({
    success: true,
    message: 'Session deleted.',
  });
});

export const listRuns = asyncHandler(async (req, res) => {
  const filter = { ownerId: req.user._id };
  if (req.query.datasetId !== undefined && req.query.datasetId !== '') {
    if (typeof req.query.datasetId !== 'string' || !mongoose.isValidObjectId(req.query.datasetId)) {
      throw new AppError('Invalid datasetId query parameter.', 400, 'INVALID_ID');
    }
    filter.datasetId = req.query.datasetId;
  }

  const runs = await AgentRun.find(filter)
    .sort({ createdAt: -1 })
    .limit(25)
    .select('prompt datasetId sessionId mode model status verification totalDurationMs fallbackReason createdAt')
    .lean();

  res.status(200).json({
    success: true,
    data: {
      runs: runs.map((r) => ({
        id: r._id.toString(),
        datasetId: r.datasetId.toString(),
        sessionId: r.sessionId.toString(),
        prompt: r.prompt,
        mode: r.mode,
        model: r.model,
        status: r.status,
        verification: r.verification,
        totalDurationMs: r.totalDurationMs,
        fallbackReason: r.fallbackReason,
        createdAt: r.createdAt,
      })),
    },
  });
});

export const getRun = asyncHandler(async (req, res) => {
  const run = await AgentRun.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!run) throw new AppError('Agent run not found.', 404, 'RUN_NOT_FOUND');

  res.status(200).json({
    success: true,
    data: { run: run.toJSON() },
  });
});
