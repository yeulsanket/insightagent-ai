# InsightAgent AI — Autonomous Data Analysis Platform (MERN + Agentic AI)

A production-grade full-stack **MERN (React + Node.js + Express + MongoDB)** platform for automated exploratory data analysis, multi-agent tool-calling orchestration with **live SSE streaming traces**, hallucination verification, interactive Recharts visualizations, and shareable executive reports.

---

## Architecture

```mermaid
flowchart LR
  UI["React 19 + Vite + Recharts"] -->|"REST + HTTP-Only JWT + SSE"| API["Node.js + Express 5 API"]
  API -->|"Mongoose + GridFS"| DB[("MongoDB / Atlas")]
  API --> EDA["Deterministic EDA & Cleaning Engine"]
  API --> ORCH["6-Agent Orchestrator"]
  ORCH -->|"Optional JSON Planning & Polish"| LLM["Gemini API (@google/genai)"]
  ORCH -->|"Read-Only Analytical Tools"| TOOLS["Tool Registry (No LLM Math)"]
  ORCH -->|"Numeric Grounding Check"| VER["Verifier Agent"]
  ORCH -->|"Live Events (SSE)"| UI
```

---

## Complete Feature Set (Phases 1–5)

| Phase | Highlights |
|---|---|
| **Phase 1: Foundation & Auth** | Email/Password auth (`bcryptjs`), JWT Access + Refresh Token Rotation (SHA-256 hashed in MongoDB, reuse detection), HTTP-only cookies, Zod env/request validation, Axios silent refresh interceptor, Helmet, CORS, Rate Limiting |
| **Phase 2: Upload & Auto EDA** | CSV/Excel (`.xlsx`)/JSON upload via Multer, raw files archived in **MongoDB GridFS**, paginated & indexed `dataset_rows`, smart type inference, IQR outlier detection, Pearson correlation heatmap, Data Quality Score (0–100), one-click cleaning with versioning & audit log, formula-safe CSV export |
| **Phase 3: Multi-Agent AI Core** | 6-Agent Pipeline (**Planner → Quality → Analyst → Visualizer → Reporter → Verifier**), 9 deterministic analytical tools, Gemini AI integration with graceful deterministic fallback, **Server-Sent Events (SSE)** live trace UI, persistent chat sessions & `agent_runs` audit log |
| **Phase 4: Reports & Sharing** | Executive report generator (EDA + optional Agent Studio chat synthesis), dynamic Recharts charts, **Markdown (`.md`)** & **HTML** export, Print → **Save as PDF**, crypto-secure public read-only links (`/shared/:token`) with view counter & instant revocation |
| **Phase 5: Production Polish** | MongoDB aggregation **Metrics & Observability** page (`/metrics`), **OpenAPI 3.0 / Swagger UI** (`/api/docs`), built-in `node --test` suite, route-level `React.lazy` code-splitting, multi-stage **Dockerfiles + `docker-compose.yml`** |

---

## Run Locally

### 1. Environment Setup
Copy `server/.env.example` → `server/.env` and set:
- `MONGODB_URI` (Local MongoDB or Atlas URI)
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (random strings, ≥ 32 chars)
- `GEMINI_API_KEY` *(optional — falls back gracefully to deterministic local tool engine if unset/unbilled)*

### 2. Start Backend & Frontend
```bash
# Terminal 1 (Backend on :5000)
cd server
npm install
npm run dev

# Terminal 2 (Frontend on :5173)
cd client
npm install
npm run dev
```

### 3. Run Tests
```bash
cd server
npm test
```

### 4. Run with Docker Compose
```bash
docker compose up --build
```
- App: `http://localhost:5173`
- API Health: `http://localhost:5000/api/health`
- Swagger UI: `http://localhost:5000/api/docs`

---

## API Overview (Interactive Docs at `/api/docs`)

- **Health:** `GET /api/health`
- **Auth:** `POST /api/auth/{register,login,refresh,logout}`, `GET /api/auth/me`
- **Datasets:** `POST /api/datasets/upload`, `GET /api/datasets`, `GET/DELETE /api/datasets/:id`, `GET /api/datasets/:id/rows`, `POST /api/datasets/:id/clean`, `GET /api/datasets/:id/export`
- **Agents:** `POST /api/agents/analyze` *(SSE stream)*, `GET/DELETE /api/agents/sessions`, `GET /api/agents/runs`, `GET /api/agents/runs/:id`
- **Reports:** `POST /api/reports/generate`, `GET /api/reports`, `GET/DELETE /api/reports/:id`, `POST /api/reports/:id/share`, `GET /api/reports/:id/export?format=md|html`, `GET /api/reports/shared/:token` *(public)*
- **Metrics:** `GET /api/metrics`

---

## Interview Talking Points (How to Explain This Project)

1. **Why not let the LLM calculate numbers directly?**
   LLMs hallucinate arithmetic. In InsightAgent, all math runs inside 9 deterministic Node.js tools (`group_by_aggregate`, `compute_correlation`, `detect_anomalies`, etc.), and a dedicated **Verifier Agent** cross-checks numerical claims against raw tool outputs.
2. **Why MongoDB (+ GridFS) instead of a relational DB?**
   Uploaded CSV/Excel files have dynamic schemas per dataset, variable nested chart configs, and heterogeneous agent step traces — ideal for MongoDB documents. Raw original files go into **GridFS**, and rows are stored in indexed chunks (`{ datasetId, rowIndex }`) for fast pagination.
3. **How are tokens & sessions secured?**
   Short-lived access tokens + rotating refresh tokens stored only as **SHA-256 hashes** inside MongoDB and delivered via **HTTP-only cookies**. Reusing a revoked refresh token invalidates all active sessions for that user.
4. **How do you show real-time agent reasoning?**
   `POST /api/agents/analyze` streams live **Server-Sent Events (`text/event-stream`)** as each agent starts and completes, persisting the full trace in `agent_runs` for observability and debugging.
5. **What happens if the LLM API fails or hits quota?**
   The orchestrator detects timeouts/403/429 errors, logs `fallbackReason` in `agent_runs`, and cleanly falls back to the deterministic planner/reporter using the same real analytical tools and Verifier — zero broken demos.
