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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
