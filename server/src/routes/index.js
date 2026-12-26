import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import datasetRoutes from './dataset.routes.js';
import agentRoutes from './agent.routes.js';
import reportRoutes from './report.routes.js';
import metricsRoutes from './metrics.routes.js';
import docsRoutes from './docs.routes.js';
import powerbiRoutes from './powerbi.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/datasets', datasetRoutes);
router.use('/agents', agentRoutes);
router.use('/reports', reportRoutes);
router.use('/metrics', metricsRoutes);
router.use('/docs', docsRoutes);
router.use('/models', powerbiRoutes);

export default router;
