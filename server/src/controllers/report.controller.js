import { z } from 'zod';
import { Report } from '../models/Report.js';
import {
  generateReport,
  getOwnedReportDoc,
  getPublicSharedReport,
  listUserReports,
  renderReportHtml,
  renderReportMarkdown,
  toggleReportSharing,
} from '../services/report.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const generateReportSchema = z.object({
  datasetId: z.string().min(1, 'datasetId is required'),
  sessionId: z.string().optional(),
  title: z.string().trim().max(140).optional(),
});

export const shareReportSchema = z.object({
  isPublic: z.boolean(),
});

export const createReport = asyncHandler(async (req, res) => {
  const report = await generateReport({
    ownerId: req.user._id,
    ...req.body,
  });

  res.status(201).json({
    success: true,
    message: 'Executive report generated.',
    data: { report },
  });
});

export const getReports = asyncHandler(async (req, res) => {
  const reports = await listUserReports(req.user._id);
  res.status(200).json({
    success: true,
    data: { reports },
  });
});

export const getReport = asyncHandler(async (req, res) => {
  const report = await getOwnedReportDoc(req.params.id, req.user._id);
  res.status(200).json({
    success: true,
    data: { report: report.toJSON() },
  });
});

export const updateSharing = asyncHandler(async (req, res) => {
  const report = await toggleReportSharing(req.params.id, req.user._id, req.body.isPublic);
  res.status(200).json({
    success: true,
    message: report.isPublic ? 'Public read-only link enabled.' : 'Share link disabled.',
    data: { report },
  });
});

export const getSharedReport = asyncHandler(async (req, res) => {
  const report = await getPublicSharedReport(req.params.token);
  res.status(200).json({
    success: true,
    data: { report },
  });
});

export const exportReport = asyncHandler(async (req, res) => {
  const reportDoc = await getOwnedReportDoc(req.params.id, req.user._id);
  const report = reportDoc.toJSON();
  const safeName = report.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'report';
  const format = String(req.query.format || 'md').toLowerCase();

  if (format === 'html') {
    const html = renderReportHtml(report);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.html"`);
    return res.status(200).send(html);
  }

  const md = renderReportMarkdown(report);
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}.md"`);
  res.status(200).send(md);
});

export const deleteReport = asyncHandler(async (req, res) => {
  const report = await getOwnedReportDoc(req.params.id, req.user._id);
  await Report.deleteOne({ _id: report._id });

  res.status(200).json({
    success: true,
    message: 'Report deleted.',
  });
});
