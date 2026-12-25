import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { UserButton } from '@clerk/clerk-react';
import Sidebar from './Sidebar';
import ExportModal from './ExportModal';
import LlmTesterModal from './LlmTesterModal';

const ROUTE_TITLES = {
  '/': 'Dashboard',
  '/pipeline': 'Pipeline Execution',
  '/analytics': 'Platform Analytics',
  '/discovery': 'ATS Discovery Engine',
  '/companies': 'Active Companies',
  '/seed-companies': 'Seed Companies',
  '/jobs': 'Matched Jobs (AI Evaluated)',
  '/closed-jobs': 'Expired & Closed Jobs',
  '/expired': 'Expired & Closed Jobs',
  '/local-jobs': 'Local Pending Jobs',
  '/saved': 'Saved Jobs',
  '/applied': 'Applied Jobs',
  '/rejected': 'Rejected Jobs',
  '/ai-rejected': 'AI Rejected Jobs',
  '/telegram': 'Telegram Channels',
  '/telegram-dashboard': 'Telegram Monitoring',
  '/profile': 'Candidate Profile',
  '/cache': 'Smart Cache',
  '/ai-dashboard': 'AI Evaluation',
  '/ai-explainability': 'AI Explainability',
  '/logs': 'Runtime Logs',
  '/evidence': 'Pipeline Debug Center',
  '/admin/timeline': 'Pipeline Timeline',
  '/admin/ai': 'AI Providers Dashboard',
  '/admin/config': 'Configuration Dashboard',
  '/admin/users': 'User Management',
  '/admin/scraper': 'Scraper Diagnostics',
};

export default function Layout() {
  const { pathname } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [exportState, setExportState] = useState({ open: false, scope: 'all', format: 'excel' });
  const [llmState, setLlmState] = useState({ open: false, providerId: null });

  const title = ROUTE_TITLES[pathname] || (pathname.startsWith('/job/') ? 'Job Details' : 'Dashboard');
  const openExportModal = (scope = 'all', format = 'excel') => setExportState({ open: true, scope, format });
  const openLlmTesterModal = (providerId = null) => setLlmState({ open: true, providerId });

  return (
    <div className="bg-background text-textMain font-sans antialiased h-screen flex overflow-hidden selection:bg-primary/30">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onOpenExport={openExportModal}
        onOpenLlmTester={openLlmTesterModal}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen relative">
        <header className="h-14 border-b border-border bg-background/80 backdrop-blur-md flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="lg:hidden text-textMuted hover:text-textMain p-1.5 rounded-md hover:bg-surface"
            >
              <i className="fa-solid fa-bars text-lg" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm font-medium">
              <span className="text-textMuted">RoleNova</span>
              <span className="text-textMuted">/</span>
              <span className="text-textMain">{title}</span>
            </div>
            <span className="sm:hidden text-sm font-semibold text-textMain">{title}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openExportModal('all', 'excel')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-semibold"
            >
              <i className="fa-solid fa-file-export" />
              <span>Export</span>
            </button>
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-surface border border-border rounded-md text-xs text-textMuted">
              <div className="w-2 h-2 rounded-full bg-success animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.6)]" />
              Engine Online
            </div>
            <UserButton afterSignOutUrl="/login" />
          </div>
        </header>

        <ExportModal
          open={exportState.open}
          defaultScope={exportState.scope}
          defaultFormat={exportState.format}
          onClose={() => setExportState((prev) => ({ ...prev, open: false }))}
        />
        <LlmTesterModal
          open={llmState.open}
          initialProviderId={llmState.providerId}
          onClose={() => setLlmState({ open: false, providerId: null })}
        />

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6 scroll-smooth custom-scrollbar">
          <div className="max-w-7xl mx-auto space-y-6 animate-fade-in-up pb-12">
            <Outlet context={{ openExportModal, openLlmTesterModal }} />
          </div>
        </main>
      </div>
    </div>
  );
}
