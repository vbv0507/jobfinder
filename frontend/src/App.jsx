import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const JobsListPage = lazy(() => import('./pages/JobsListPage'));
const ClosedJobsPage = lazy(() => import('./pages/ClosedJobsPage'));
const RejectedJobsPage = lazy(() => import('./pages/RejectedJobsPage'));
const JobDetailsPage = lazy(() => import('./pages/JobDetailsPage'));
const CompaniesPage = lazy(() => import('./pages/CompaniesPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const PipelinePage = lazy(() => import('./pages/PipelinePage'));
const TelegramChannelsPage = lazy(() => import('./pages/TelegramChannelsPage'));
const TelegramDashboardPage = lazy(() => import('./pages/TelegramDashboardPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const AiDashboardPage = lazy(() => import('./pages/AiDashboardPage'));
const AiExplainabilityPage = lazy(() => import('./pages/AiExplainabilityPage'));
const AtsDiscoveryPage = lazy(() => import('./pages/AtsDiscoveryPage'));
const LogsPage = lazy(() => import('./pages/LogsPage'));
const CacheDashboardPage = lazy(() => import('./pages/CacheDashboardPage'));
const AdminTimelinePage = lazy(() => import('./pages/AdminTimelinePage'));
const AdminAiPage = lazy(() => import('./pages/AdminAiPage'));
const AdminConfigPage = lazy(() => import('./pages/AdminConfigPage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'));
const AdminScraperPage = lazy(() => import('./pages/AdminScraperPage'));
const EvidencePage = lazy(() => import('./pages/EvidencePage'));

export default function App() {
  return (
    <Suspense fallback={<p className="p-6 text-textMuted">Loading…</p>}>
      <Routes>
        <Route path="/login/*" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<DashboardPage />} />
          <Route path="/jobs" element={<JobsListPage view="matched" />} />
          <Route path="/saved" element={<JobsListPage view="saved" />} />
          <Route path="/applied" element={<JobsListPage view="applied" />} />
          <Route path="/rejected" element={<JobsListPage view="rejected" />} />
          <Route path="/local-jobs" element={<JobsListPage view="local" />} />
          <Route path="/closed-jobs" element={<ClosedJobsPage />} />
          <Route path="/expired" element={<ClosedJobsPage />} />
          <Route path="/ai-rejected" element={<RejectedJobsPage />} />
          <Route path="/job/:id" element={<JobDetailsPage />} />
          <Route path="/companies" element={<CompaniesPage />} />
          <Route path="/seed-companies" element={<CompaniesPage seedOnly />} />
          <Route path="/profile" element={<ProtectedRoute requireAdmin><ProfilePage /></ProtectedRoute>} />
          <Route path="/pipeline" element={<ProtectedRoute requireAdmin><PipelinePage /></ProtectedRoute>} />
          <Route path="/telegram" element={<TelegramChannelsPage />} />
          <Route path="/telegram-dashboard" element={<TelegramDashboardPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/ai-dashboard" element={<AiDashboardPage />} />
          <Route path="/ai-explainability" element={<AiExplainabilityPage />} />
          <Route path="/discovery" element={<AtsDiscoveryPage />} />
          <Route path="/logs" element={<ProtectedRoute requireAdmin><LogsPage /></ProtectedRoute>} />
          <Route path="/cache" element={<ProtectedRoute requireAdmin><CacheDashboardPage /></ProtectedRoute>} />
          <Route path="/evidence" element={<EvidencePage />} />
          <Route path="/admin/timeline" element={<ProtectedRoute requireAdmin><AdminTimelinePage /></ProtectedRoute>} />
          <Route path="/admin/ai" element={<ProtectedRoute requireAdmin><AdminAiPage /></ProtectedRoute>} />
          <Route path="/admin/scraper" element={<ProtectedRoute requireAdmin><AdminScraperPage /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute requireSuperAdmin><AdminUsersPage /></ProtectedRoute>} />
          <Route path="/admin/config" element={<ProtectedRoute requireSuperAdmin><AdminConfigPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
