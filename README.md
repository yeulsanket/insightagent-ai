# InsightAgent AI

A simple, clean **MERN + AI** web app that turns Excel, CSV, or JSON sales files into instant dashboards, interactive 3D visuals, AI answers, and shareable executive reports.

---

## Project Structure

```
├── client/          # React 19 + Vite + Tailwind + Recharts frontend
├── server/          # Node.js + Express 5 + MongoDB Atlas backend
├── package.json     # Root build & start scripts (for Render)
├── render.yaml      # One-click Render Web Service config
└── sample_sales_analytics.xlsx
```

---

## Key Features

- **Simple Auth:** Email & password sign-in (`bcryptjs` + HTTP-only JWT cookies with refresh rotation).
- **Datasets:** Upload `.csv`, `.xlsx`, or `.json` files (archived in MongoDB GridFS) with instant profiling and data cleaning.
- **BI Studio (`/powerbi`):** Star-schema data modeling, drag-and-drop ER canvas, safe DAX measures, slicers, and cross-filtering.
- **Business HQ (`/business`):** Executive KPIs and interactive 3D charts.
- **Agent Studio (`/agent-studio`):** Ask plain-English business questions and get verified answers with live charts.
- **Executive Reports (`/reports`):** Multi-chart reports (Column, Leaderboard, Trend, Donut, Scatter, Radar) with 1-click view switching, PDF/HTML/Markdown export, and shareable read-only links.
- **Performance (`/metrics`):** Summary of confidence scores, verified AI answers, and report views.

---

## Run Locally

### 1. Environment Setup
Create `server/.env` (copy from `server/.env.example`) and add:
- `MONGODB_URI` — your MongoDB Atlas connection string
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` — two different random strings (≥ 16 chars)
- `GEMINI_API_KEY` *(optional — works with the built-in deterministic engine if omitted)*

### 2. Start Backend & Frontend
```bash
# Terminal 1 — Backend (http://localhost:5000)
cd server
npm install
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm install
npm run dev
```

### 3. Single-Server Production Run (Render Web Service)
```bash
npm run build
npm start
```
- **App:** `http://localhost:5000`
- **API Health:** `http://localhost:5000/api/health`
- **API Docs:** `http://localhost:5000/api/docs`

### 4. Run Tests
```bash
cd server
npm test
```
