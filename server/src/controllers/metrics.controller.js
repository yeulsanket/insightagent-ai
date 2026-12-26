import { Dataset } from '../models/Dataset.js';
import { AgentRun } from '../models/AgentRun.js';
import { Report } from '../models/Report.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMetrics = asyncHandler(async (req, res) => {
  const ownerId = req.user._id;

  const [datasetAgg, runAgg, reportAgg, recentRuns] = await Promise.all([
    Dataset.aggregate([
      { $match: { ownerId } },
      {
        $group: {
          _id: null,
          totalDatasets: { $sum: 1 },
          totalRows: { $sum: '$rowCount' },
          avgQualityScore: { $avg: '$quality.score' },
          totalNullCells: { $sum: '$quality.totalNullCells' },
          totalOutliers: { $sum: '$quality.totalOutliers' },
        },
      },
    ]),
    AgentRun.aggregate([
      { $match: { ownerId } },
      {
        $group: {
          _id: null,
          totalRuns: { $sum: 1 },
          completedRuns: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          verifiedRuns: {
            $sum: { $cond: [{ $eq: ['$verification.passed', true] }, 1, 0] },
          },
          geminiRuns: {
            $sum: { $cond: [{ $eq: ['$mode', 'gemini'] }, 1, 0] },
          },
          fallbackRuns: {
            $sum: { $cond: [{ $eq: ['$mode', 'deterministic-fallback'] }, 1, 0] },
          },
          avgDurationMs: { $avg: '$totalDurationMs' },
        },
      },
    ]),
    Report.aggregate([
      { $match: { ownerId } },
      {
        $group: {
          _id: null,
          totalReports: { $sum: 1 },
          publicReports: {
            $sum: { $cond: [{ $eq: ['$isPublic', true] }, 1, 0] },
          },
          totalViews: { $sum: '$viewCount' },
        },
      },
    ]),
    AgentRun.find({ ownerId })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('prompt mode model status verification.passed verification.confidence totalDurationMs createdAt')
      .lean(),
  ]);

  const ds = datasetAgg[0] || {
    totalDatasets: 0,
    totalRows: 0,
    avgQualityScore: 0,
    totalNullCells: 0,
    totalOutliers: 0,
  };
  const rn = runAgg[0] || {
    totalRuns: 0,
    completedRuns: 0,
    verifiedRuns: 0,
    geminiRuns: 0,
    fallbackRuns: 0,
    avgDurationMs: 0,
  };
  const rp = reportAgg[0] || {
    totalReports: 0,
    publicReports: 0,
    totalViews: 0,
  };

  res.status(200).json({
    success: true,
    data: {
      datasets: {
        totalDatasets: ds.totalDatasets,
        totalRows: ds.totalRows,
        avgQualityScore: Math.round((ds.avgQualityScore || 0) * 10) / 10,
        totalNullCells: ds.totalNullCells,
        totalOutliers: ds.totalOutliers,
      },
      agents: {
        totalRuns: rn.totalRuns,
        completedRuns: rn.completedRuns,
        successRate:
          rn.totalRuns > 0 ? Math.round((rn.completedRuns / rn.totalRuns) * 1000) / 10 : 100,
        verificationPassRate:
          rn.totalRuns > 0 ? Math.round((rn.verifiedRuns / rn.totalRuns) * 1000) / 10 : 100,
        avgDurationMs: Math.round(rn.avgDurationMs || 0),
        modeBreakdown: [
          { name: 'Gemini AI', value: rn.geminiRuns },
          { name: 'Tool Engine', value: rn.fallbackRuns },
        ],
      },
      reports: {
        totalReports: rp.totalReports,
        publicReports: rp.publicReports,
        totalViews: rp.totalViews,
      },
      recentRuns: recentRuns.map((r) => ({
        id: r._id.toString(),
        prompt: r.prompt,
        mode: r.mode,
        model: r.model,
        status: r.status,
        verified: Boolean(r.verification?.passed),
        confidence: r.verification?.confidence || 'high',
        totalDurationMs: r.totalDurationMs,
        createdAt: r.createdAt,
      })),
    },
  });
});
