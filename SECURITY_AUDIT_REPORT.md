# InsightAgent AI — Full Project Test, UI/UX & Security Audit Report

**Audit Date:** 2026-12-27  
**Scope:** Backend (`server/src`), Frontend (`client/src`), Dependencies (`npm audit`), Express HTTP Security Headers, Static UI/UX & Contrast Audit, Automated Unit Tests, Production Build.

---

## 1. Test & Build Verification Summary

| Check | Result | Details |
|---|---|---|
| Backend unit tests (`server/npm test`) | **PASS (13/13)** | Covers Agent tools, EDA parsing/cleaning/formula safety, prototype-pollution header guard, and safe DAX parser (`2.97s`). |
| Frontend TypeScript + Vite build (`tsc -b && vite build`) | **PASS** | `2,374` modules transformed, zero TS errors, zero build errors, lazy route splitting active (`7.71s`). |
| Express HTTP security headers & route smoke check | **PASS** | `GET /api/health` → `200`, `X-Content-Type-Options: nosniff`, hardened CSP (`script-src 'self'`, zero `'unsafe-inline'`, `frame-ancestors 'none'`, `object-src 'none'`), `/api/docs` scoped Swagger CSP, `/api/docs/openapi.json` includes `/models`, `/api/does-not-exist` → `404`, SPA fallback routes (`/`, `/powerbi`, `/business`, `/agent-studio`) → `200`. |
| Frontend dependency audit (`client/npm audit --omit=dev`) | **PASS (0 vulns)** | Zero known production vulnerabilities. |
| Backend dependency audit (`server/npm audit --omit=dev`) | **ACTION NEEDED (5 vulns)** | See Section 3 (transitive `mongodb`, `unzipper`, `uuid` advisories). |
| Source secrets scan | **PASS** | Zero hardcoded `mongodb+srv://`, Gemini keys, JWT secrets, `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, `new Function`, `$where`, or `rejectUnauthorized: false` found in `server/src` or `client/src`. |
| Live interactive browser view check | **PENDING** | Blocked because Google Chrome remote debugging was not active (`DevToolsActivePort` missing). Static UI/UX & contrast audit completed across all views and fixed (see Section 4). |

---

## 2. Backend Security Controls — Status

| Area | Status | Notes |
|---|---|---|
| Authentication & Password Storage | **PASS** | Email/password only (no OAuth), `bcryptjs` cost factor `12`, `passwordHash` & `refreshTokens` excluded via `select: false` and `toJSON`. |
| JWT & Refresh Token Rotation | **PASS (Hardened)** | Separate access (`15m`) & refresh (`7d`) secrets; `env.js` now enforces `JWT_ACCESS_SECRET !== JWT_REFRESH_SECRET`. SHA-256 hashed refresh tokens in HTTP-only cookies, `sameSite: 'strict'` & `secure: true` in production, reuse detection revokes all sessions, capped at 5 active sessions per user. |
| Security Headers (Helmet & CSP) | **FIXED → PASS** | Removed `'unsafe-inline'` from global `script-src` and removed global `https://unpkg.com`. Added `objectSrc: ['none']`, `baseUri: ['self']`, `frameAncestors: ['none']`, `formAction: ['self']`. Swagger UI keeps its scoped CSP strictly on `/api/docs`. |
| CORS | **PASS** | Explicit allowlist (`CLIENT_URL`, `RENDER_EXTERNAL_URL`, `http://localhost:5173`) with `credentials: true`. |
| Rate Limiting | **PASS** | Global (`300/15m`), Auth (`20/15m`), AI analysis (`40/15m`) with `trust proxy: 1` for Render. |
| Input Validation & NoSQL Injection | **FIXED → PASS** | Added strict `mongoose.isValidObjectId` checks on `req.query.datasetId` in `agent.controller.js` (`listSessions`, `listRuns`) and `sessionId` in `analyzeStream`. Replaced loose `z.array(z.any())` in `powerbi.controller.js` with strict bounded Zod schemas. |
| Cross-Dataset Authorization (BOLA/IDOR) | **FIXED → PASS** | `analyzeStream` now verifies `datasetId: dataset._id` when appending to an existing `AnalysisSession`. All dataset, report, session, run, and model routes scope queries by `ownerId: req.user._id`. |
| Error Handling & Info Leakage | **FIXED → PASS** | `CastError` no longer reflects raw untrusted `err.value`. Non-operational `500` errors return a generic message when `NODE_ENV=production`. |
| File Upload & Parser Safety | **FIXED → PASS** | 25 MB limit, single-file cap, allowed extensions (`.csv`, `.xlsx`, `.json`), empty-file check, and `.xlsx` ZIP magic-byte verification (`PK\x03\x04`). `sanitizeHeaders()` now neutralizes `__proto__`, `constructor`, and `prototype` in addition to `.` and `$`. |
| CSV Export & HTML Report XSS Safety | **PASS** | `rowsToCsv()` neutralizes formula injection (`=`, `+`, `-`, `@`). `renderReportHtml()` escapes all dynamic text via `escapeHtml()`. Public `/shared/:token` strips `ownerId`, `datasetId`, and `sessionId`. |
| DAX Formula Evaluator | **PASS** | Zero `eval()` / `Function()` — recursive-descent parser with strict character allowlist. |
| OpenAPI Documentation | **FIXED → PASS** | Added `/models` Power BI Studio endpoints to `/api/docs/openapi.json`. |

---

## 3. Open Dependency Vulnerabilities (`server/package.json`)

| Package | Severity | Advisory Summary | Mitigation / Recommended Fix |
|---|---|---|---|
| `mongodb` (via `mongoose <= 9.11.4`) | **Critical (2)** | SRV validation redirect, timeout reply exposure, OIDC `ALLOWED_HOSTS` confusion. | Plan upgrade to patched `mongoose@>=9.13.6` (major bump — test all Mongoose schemas & Express 5 routes thoroughly after upgrade). |
| `unzipper <= 0.12.4` (via `exceljs`) | **High** | Zip Slip arbitrary file write via sibling-prefix path bypass. | App mitigates this at runtime by loading Excel files **in memory** (`workbook.xlsx.load(buffer)`) without extracting to disk, plus ZIP signature checks. Long-term: replace `exceljs` or override `unzipper` when upstream patches. |
| `uuid < 11.1.1` (via `exceljs`) | **Moderate** | Missing buffer bounds check in `v3/v5/v6` when `buf` is provided. | Not directly invoked by app code (`crypto.randomUUID()` used instead). Track upstream `exceljs` updates. |

> **Do not** blindly run `npm audit fix --force` on `server/` — npm's suggested `exceljs@1.7.0` downgrade is a breaking change.

---

## 4. UI/UX, Contrast & Functional Fixes Applied

1. **WCAG Contrast Fixes (Dark Badges & Trace Output):**
   - `DashboardPage.tsx`: Changed `6-Agent Engine` badge from dark blue on charcoal (`bg-[#1D1D1F] text-[#0071E3]`, ~3.1:1) to crisp white text + sky accent icon (`text-white` / `text-[#5AC8FA]`).
   - `BusinessHQPage.tsx`: Fixed both `EXECUTIVE INTELLIGENCE · 3D` and strategy priority badges from low-contrast `#0071E3` on `#1D1D1F` to `text-white`.
   - `AgentStudioPage.tsx`: Fixed JSON tool-output `<pre>` preview from dark blue on charcoal to high-contrast silver monospace (`text-[#E5E5EA]`).
2. **Chart Palette Distinctness:**
   - `MetricsPage.tsx`: Fixed `COLORS = ['#0071E3', '#0071E3']` (identical blue slices in Execution Engine Split donut) → `['#0071E3', '#1D1D1F']`.
   - `BusinessHQPage.tsx`: Fixed duplicate blue slice in `PIE_COLORS` → Apple Silver spectrum (`#0071E3`, `#1D1D1F`, `#6E6E73`, `#AEAEB2`, `#5AC8FA`, `#8E8E93`).
3. **Feature Discovery & Theme Cleanup:**
   - `DashboardPage.tsx`: Added **BI Studio (Power BI)** module card right into the Overview grid so users discover data modeling, DAX, and cross-filtering immediately. Replaced stale Blinkit comment with Apple Silver.
4. **Session Continuity Bug Fixed:**
   - `AgentStudioPage.tsx`: Direct `fetch('/api/agents/analyze')` bypassed Axios's token refresh interceptor. Added automatic 1-shot `/auth/refresh` retry on `401` so expired 15-minute access tokens never interrupt SSE streaming.

---

## 5. Known Architectural Scaling Note & Next Step for Live Browser QA

- **Scaling note:** `PowerBIStudioPage.tsx` and `BusinessHQPage.tsx` currently request `limit: 200` rows per table for snappy client-side rendering, while backend DAX evaluation (`evaluateMeasureForTable`) evaluates up to `5,000` rows. For enterprise datasets >200 rows, move chart aggregations to server-side MongoDB aggregation endpoints.
- **Live Browser View Check:** Chrome remote debugging was unavailable during this run. To run full desktop (`1440×900`) and mobile (`390×844`) screenshot verification across every route:
  1. Open Google Chrome.
  2. Visit `chrome://inspect/#remote-debugging` and enable remote debugging.
  3. Ask me to re-run the browser visual check!
