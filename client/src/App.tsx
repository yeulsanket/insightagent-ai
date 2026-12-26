import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';

// Route-level code splitting keeps initial JS payload fast & lean
const DatasetsPage = lazy(() =>
  import('./pages/DatasetsPage').then((m) => ({ default: m.DatasetsPage }))
);
const DatasetDetailPage = lazy(() =>
  import('./pages/DatasetDetailPage').then((m) => ({ default: m.DatasetDetailPage }))
);
const AgentStudioPage = lazy(() =>
  import('./pages/AgentStudioPage').then((m) => ({ default: m.AgentStudioPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const ReportDetailPage = lazy(() =>
  import('./pages/ReportDetailPage').then((m) => ({ default: m.ReportDetailPage }))
);
const SharedReportPage = lazy(() =>
  import('./pages/SharedReportPage').then((m) => ({ default: m.SharedReportPage }))
);
const MetricsPage = lazy(() =>
  import('./pages/MetricsPage').then((m) => ({ default: m.MetricsPage }))
);
const BusinessHQPage = lazy(() =>
  import('./pages/BusinessHQPage').then((m) => ({ default: m.BusinessHQPage }))
);
const PowerBIStudioPage = lazy(() =>
  import('./pages/PowerBIStudioPage').then((m) => ({ default: m.PowerBIStudioPage }))
);

function RouteFallback() {
  return (
    <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center gap-2.5 text-[#515154] text-sm font-medium">
      <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
      Loading module...
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/shared/:token" element={<SharedReportPage />} />
            <Route
              path="/powerbi"
              element={
                <ProtectedRoute>
                  <PowerBIStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/business"
              element={
                <ProtectedRoute>
                  <BusinessHQPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/datasets"
              element={
                <ProtectedRoute>
                  <DatasetsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/datasets/:id"
              element={
                <ProtectedRoute>
                  <DatasetDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/agent-studio"
              element={
                <ProtectedRoute>
                  <AgentStudioPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports/:id"
              element={
                <ProtectedRoute>
                  <ReportDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/metrics"
              element={
                <ProtectedRoute>
                  <MetricsPage />
                </ProtectedRoute>
              }
            />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
