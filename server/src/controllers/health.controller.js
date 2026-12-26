import { getDBStatus, isDBConnected } from '../config/db.js';
import { env } from '../config/env.js';

export function getHealth(_req, res) {
  const dbStatus = getDBStatus();
  const dbConnected = isDBConnected();

  res.status(200).json({
    success: true,
    data: {
      service: 'insightagent-api',
      phase: 5,
      status: dbConnected ? 'healthy' : 'degraded',
      database: dbStatus,
      aiProviderConfigured: Boolean(
        env.GEMINI_API_KEY && env.GEMINI_API_KEY !== 'your_gemini_api_key_here'
      ),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
}
