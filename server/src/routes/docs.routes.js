import { Router } from 'express';

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'InsightAgent AI API',
    version: '1.0.0',
    description:
      'Production MERN + Multi-Agent AI platform for autonomous dataset ingestion, automated EDA, tool-calling analysis with live SSE streaming, and shareable executive reports.',
  },
  servers: [{ url: '/api', description: 'API Base Path' }],
  tags: [
    { name: 'Health', description: 'Service & MongoDB status' },
    { name: 'Auth', description: 'Email/Password + JWT Access/Refresh Rotation' },
    { name: 'Datasets', description: 'CSV/XLSX/JSON upload (GridFS), EDA & cleaning' },
    { name: 'Agents', description: '6-Agent pipeline (SSE), sessions & audit runs' },
    { name: 'Reports', description: 'Executive reports, exports & public sharing' },
    { name: 'Models', description: 'Power BI Studio data modeling, relationships & safe DAX evaluation' },
    { name: 'Metrics', description: 'Observability & usage aggregations' },
  ],
  paths: {
    '/health': {
      get: { tags: ['Health'], summary: 'Health & MongoDB status', responses: { 200: { description: 'OK' } } },
    },
    '/auth/register': {
      post: { tags: ['Auth'], summary: 'Register new user account', responses: { 201: { description: 'Created' } } },
    },
    '/auth/login': {
      post: { tags: ['Auth'], summary: 'Sign in with email & password', responses: { 200: { description: 'OK' } } },
    },
    '/auth/refresh': {
      post: { tags: ['Auth'], summary: 'Rotate refresh token cookie', responses: { 200: { description: 'OK' } } },
    },
    '/auth/logout': {
      post: { tags: ['Auth'], summary: 'Revoke refresh token & clear cookies', responses: { 200: { description: 'OK' } } },
    },
    '/auth/me': {
      get: { tags: ['Auth'], summary: 'Get authenticated user profile', responses: { 200: { description: 'OK' } } },
    },
    '/datasets/upload': {
      post: { tags: ['Datasets'], summary: 'Upload CSV/XLSX/JSON, store raw in GridFS & run Auto EDA', responses: { 201: { description: 'Created' } } },
    },
    '/datasets': {
      get: { tags: ['Datasets'], summary: 'List user datasets', responses: { 200: { description: 'OK' } } },
    },
    '/datasets/{id}': {
      get: { tags: ['Datasets'], summary: 'Get dataset EDA profile & correlations', responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Datasets'], summary: 'Delete dataset, rows & GridFS file', responses: { 200: { description: 'Deleted' } } },
    },
    '/datasets/{id}/rows': {
      get: { tags: ['Datasets'], summary: 'Paginated, searchable & sortable dataset rows', responses: { 200: { description: 'OK' } } },
    },
    '/datasets/{id}/clean': {
      post: { tags: ['Datasets'], summary: 'Apply cleaning action & re-profile', responses: { 200: { description: 'OK' } } },
    },
    '/datasets/{id}/export': {
      get: { tags: ['Datasets'], summary: 'Export cleaned dataset as CSV', responses: { 200: { description: 'CSV file' } } },
    },
    '/agents/analyze': {
      post: { tags: ['Agents'], summary: 'Run 6-agent pipeline with live SSE stream', responses: { 200: { description: 'text/event-stream' } } },
    },
    '/agents/sessions': {
      get: { tags: ['Agents'], summary: 'List persistent chat sessions', responses: { 200: { description: 'OK' } } },
    },
    '/agents/sessions/{id}': {
      get: { tags: ['Agents'], summary: 'Get full chat session', responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Agents'], summary: 'Delete session and linked runs', responses: { 200: { description: 'Deleted' } } },
    },
    '/agents/runs': {
      get: { tags: ['Agents'], summary: 'List recent agent execution runs', responses: { 200: { description: 'OK' } } },
    },
    '/agents/runs/{id}': {
      get: { tags: ['Agents'], summary: 'Inspect full step-by-step agent trace', responses: { 200: { description: 'OK' } } },
    },
    '/reports/generate': {
      post: { tags: ['Reports'], summary: 'Generate executive report from dataset/session', responses: { 201: { description: 'Created' } } },
    },
    '/reports': {
      get: { tags: ['Reports'], summary: 'List user reports', responses: { 200: { description: 'OK' } } },
    },
    '/reports/{id}': {
      get: { tags: ['Reports'], summary: 'Get report detail', responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Reports'], summary: 'Delete report', responses: { 200: { description: 'Deleted' } } },
    },
    '/reports/{id}/share': {
      post: { tags: ['Reports'], summary: 'Enable/revoke public read-only link', responses: { 200: { description: 'OK' } } },
    },
    '/reports/{id}/export': {
      get: { tags: ['Reports'], summary: 'Export report as Markdown or HTML', responses: { 200: { description: 'File download' } } },
    },
    '/reports/shared/{token}': {
      get: { tags: ['Reports'], summary: 'Public read-only shared report (no auth)', responses: { 200: { description: 'OK' } } },
    },
    '/metrics': {
      get: { tags: ['Metrics'], summary: 'MongoDB aggregated workspace & AI observability metrics', responses: { 200: { description: 'OK' } } },
    },
    '/models': {
      get: { tags: ['Models'], summary: 'Get or initialize default Power BI data model', responses: { 200: { description: 'OK' } } },
    },
    '/models/{id}': {
      get: { tags: ['Models'], summary: 'Get specific Power BI data model', responses: { 200: { description: 'OK' } } },
      put: { tags: ['Models'], summary: 'Save tables, relationships, measures, calc columns & report pages', responses: { 200: { description: 'OK' } } },
    },
    '/models/{id}/auto-relationships': {
      post: { tags: ['Models'], summary: 'Auto-detect star-schema relationships between tables', responses: { 200: { description: 'OK' } } },
    },
    '/models/{id}/evaluate': {
      post: { tags: ['Models'], summary: 'Safely evaluate a DAX measure expression (no eval)', responses: { 200: { description: 'OK' } } },
    },
  },
};

const swaggerHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>InsightAgent AI — API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.20.1/swagger-ui.css" />
  <style>body { margin: 0; background: #fafafa; }</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.20.1/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({ url: '/api/docs/openapi.json', dom_id: '#swagger-ui' });
    };
  </script>
</body>
</html>`;

const router = Router();

router.get('/openapi.json', (_req, res) => {
  res.status(200).json(openApiSpec);
});

router.get('/', (_req, res) => {
  // Allow Swagger UI assets while keeping Helmet protections elsewhere
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self' https://unpkg.com; script-src 'self' 'unsafe-inline' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: https://unpkg.com"
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(swaggerHtml);
});

export default router;
