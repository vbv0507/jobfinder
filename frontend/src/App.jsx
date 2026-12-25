import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import JobsListPage from './pages/JobsListPage';
import ClosedJobsPage from './pages/ClosedJobsPage';
import RejectedJobsPage from './pages/RejectedJobsPage';
import JobDetailsPage from './pages/JobDetailsPage';
import CompaniesPage from './pages/CompaniesPage';
import ProfilePage from './pages/ProfilePage';
import PipelinePage from './pages/PipelinePage';
import TelegramChannelsPage from './pages/TelegramChannelsPage';
import TelegramDashboardPage from './pages/TelegramDashboardPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AiDashboardPage from './pages/AiDashboardPage';
import AiExplainabilityPage from './pages/AiExplainabilityPage';
import AtsDiscoveryPage from './pages/AtsDiscoveryPage';
import LogsPage from './pages/LogsPage';
import CacheDashboardPage from './pages/CacheDashboardPage';
import AdminTimelinePage from './pages/AdminTimelinePage';
import AdminAiPage from './pages/AdminAiPage';
import AdminConfigPage from './pages/AdminConfigPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminScraperPage from './pages/AdminScraperPage';
import EvidencePage from './pages/EvidencePage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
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
  );
}
