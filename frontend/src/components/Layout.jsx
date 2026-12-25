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
  '/jobs': 'Matched Jobs',
  '/closed-jobs': 'Expired Jobs',
  '/expired': 'Expired Jobs',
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
  '/admin/config': 'System Configuration',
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
    <div className="bg-background text-textMain font-sans antialiased h-screen flex overflow-hidden">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onOpenExport={openExportModal}
        onOpenLlmTester={openLlmTesterModal}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen relative">
        <header className="h-[64px] sm:h-[76px] border-b border-border bg-surface flex items-center justify-between px-4 sm:px-6 lg:px-8 shrink-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="lg:hidden text-textMuted hover:text-textMain p-2 rounded-md hover:bg-surfaceHover"
            >
              <i className="fa-solid fa-bars text-base" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm">
              <span className="text-textMuted">RoleNova</span>
              <span className="text-textMuted">/</span>
              <span className="font-medium text-textMain">{title}</span>
            </div>
            <span className="sm:hidden text-sm font-semibold text-textMain">{title}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openExportModal('all', 'excel')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-[#e9f2ec] hover:bg-[#dcebe1] text-primary border border-border rounded-md text-xs font-medium"
            >
              <i className="fa-solid fa-file-export" />
              <span>Export</span>
            </button>
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-surfaceHover border border-border rounded-md text-xs text-textMuted">
              <span className="w-2 h-2 rounded-full bg-success" />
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

        <main className="flex-1 overflow-y-auto overflow-x-hidden bg-background p-5 sm:p-6 lg:p-8 custom-scrollbar">
          <div className="max-w-[1320px] mx-auto space-y-6 animate-fade-in-up pb-12">
            <Outlet context={{ openExportModal, openLlmTesterModal }} />
          </div>
        </main>
      </div>
    </div>
  );
}
