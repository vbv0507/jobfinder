import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function NavItem({ to, icon, label, iconClass = '', extraClass = '', onNavigate }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
          isActive
            ? 'bg-surface text-textMain shadow-sm'
            : `text-textMuted hover:text-textMain hover:bg-surface ${extraClass}`
        }`
      }
    >
      {({ isActive }) => (
        <>
          <i className={`${icon} w-4 text-center ${isActive ? 'text-primary' : iconClass}`} />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}

export default function Sidebar({ open, onClose, onOpenExport, onOpenLlmTester }) {
  const { user, isAdmin, isSuperAdmin } = useAuth();
  const initial = (user?.fullName?.[0] || user?.email?.[0] || 'U').toUpperCase();
  const badgeText = isSuperAdmin ? 'SUPER ADMIN' : isAdmin ? 'ADMIN (1 RUN/DAY)' : 'VIEWER';
  const badgeColor = isSuperAdmin ? 'text-purple-400 font-bold' : isAdmin ? 'text-cyan-400 font-semibold' : 'text-textMuted font-semibold';
  const dotColor = isSuperAdmin ? 'bg-purple-400 animate-pulse' : isAdmin ? 'bg-cyan-400' : 'bg-textMuted';

  const closeMobile = () => {
    if (window.innerWidth < 1024) onClose();
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] bg-background border-r border-border transform ${
          open ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 lg:static transition-transform duration-300 flex flex-col h-screen shrink-0`}
      >
        <div className="h-14 flex items-center px-5 border-b border-border shrink-0">
          <div className="flex items-center gap-3 text-textMain font-bold text-lg tracking-tight">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-primary to-primaryHover flex items-center justify-center shadow-lg shadow-primary/20">
              <i className="fa-solid fa-bolt text-white text-[10px]" />
            </div>
            RoleNova
          </div>
        </div>

        <div className="px-5 py-4 border-b border-border bg-surface/30 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs font-bold ${isSuperAdmin ? 'bg-purple-900/40 border-purple-500/40 text-purple-300' : 'bg-surface border-border text-primary'}`}>
              {initial}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-textMain truncate">{user?.fullName || user?.email || 'User'}</p>
              <p className={`text-[10px] uppercase tracking-wider flex items-center gap-1.5 mt-0.5 ${badgeColor}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                {badgeText}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-4 custom-scrollbar">
          <nav className="space-y-6 px-3">
            <div>
              <p className="px-3 mb-2 text-[10px] font-semibold text-textMuted uppercase tracking-widest">Platform</p>
              <div className="space-y-0.5">
                <NavItem to="/" icon="fa-solid fa-chart-line" label="Dashboard" onNavigate={closeMobile} />
                {isAdmin && <NavItem to="/pipeline" icon="fa-solid fa-route" label="Pipeline" onNavigate={closeMobile} />}
                <NavItem to="/analytics" icon="fa-solid fa-chart-pie" label="Analytics" onNavigate={closeMobile} />
                <NavItem to="/discovery" icon="fa-solid fa-compass" label="ATS Discovery" onNavigate={closeMobile} />
              </div>
            </div>

            <div>
              <p className="px-3 mb-2 text-[10px] font-semibold text-textMuted uppercase tracking-widest">Entities</p>
              <div className="space-y-0.5">
                <NavItem to="/companies" icon="fa-regular fa-building" label="Companies" onNavigate={closeMobile} />
                <NavItem to="/seed-companies" icon="fa-solid fa-seedling" label="Seed Companies" onNavigate={closeMobile} />
                <NavItem to="/jobs" icon="fa-solid fa-briefcase" label="Matched Jobs" onNavigate={closeMobile} />
                <NavItem to="/closed-jobs" icon="fa-solid fa-clock-rotate-left" label="Expired Jobs" onNavigate={closeMobile} />
                <NavItem to="/local-jobs" icon="fa-solid fa-clock" label="Local Pending" onNavigate={closeMobile} />
                <NavItem to="/saved" icon="fa-solid fa-bookmark" label="Saved Jobs" onNavigate={closeMobile} />
                <NavItem to="/applied" icon="fa-solid fa-paper-plane" label="Applied" onNavigate={closeMobile} />
                <NavItem to="/rejected" icon="fa-solid fa-times-circle" label="Rejected" onNavigate={closeMobile} />
                <NavItem to="/ai-rejected" icon="fa-solid fa-robot" label="AI Rejected" extraClass="text-error/80 hover:text-error" onNavigate={closeMobile} />
                <button
                  type="button"
                  onClick={() => {
                    onOpenExport('all', 'excel');
                    closeMobile();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium text-emerald-400/90 hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors text-left border border-emerald-500/20 mt-2"
                >
                  <div className="flex items-center gap-3">
                    <i className="fa-solid fa-file-export w-4 text-center text-emerald-400" />
                    <span>Export Center</span>
                  </div>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">XLSX / PDF</span>
                </button>
              </div>
            </div>

            <div>
              <p className="px-3 mb-2 text-[10px] font-semibold text-textMuted uppercase tracking-widest">Telegram</p>
              <div className="space-y-0.5">
                <NavItem to="/telegram-dashboard" icon="fa-brands fa-telegram" iconClass="text-[#229ED9]" label="Telegram Monitor" onNavigate={closeMobile} />
                <NavItem to="/telegram" icon="fa-solid fa-list" label="Telegram Channels" onNavigate={closeMobile} />
              </div>
            </div>

            <div>
              <p className="px-3 mb-2 text-[10px] font-semibold text-textMuted uppercase tracking-widest">AI & Insights</p>
              <div className="space-y-0.5">
                <NavItem to="/ai-dashboard" icon="fa-solid fa-microchip" label="AI Evaluation" onNavigate={closeMobile} />
                <NavItem to="/ai-explainability" icon="fa-solid fa-lightbulb" label="AI Explainability" onNavigate={closeMobile} />
                <NavItem to="/evidence" icon="fa-solid fa-file-code" label="Debug Evidence" onNavigate={closeMobile} />
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLlmTester(null);
                      closeMobile();
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium text-textMuted hover:text-textMain hover:bg-surface transition-colors text-left"
                  >
                    <div className="flex items-center gap-3">
                      <i className="fa-solid fa-brain w-4 text-center text-indigo-400" />
                      <span>LLM Health & Ping</span>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-900/60 text-indigo-300 border border-indigo-500/30">PING</span>
                  </button>
                )}
              </div>
            </div>

            {isAdmin && (
              <div>
                <p className="px-3 mb-2 text-[10px] font-semibold text-textMuted uppercase tracking-widest">Admin</p>
                <div className="space-y-0.5">
                  <NavItem to="/profile" icon="fa-regular fa-user" label="Candidate Profile" onNavigate={closeMobile} />
                  <NavItem to="/cache" icon="fa-solid fa-database" label="Smart Cache" onNavigate={closeMobile} />
                  <NavItem to="/logs" icon="fa-solid fa-terminal" label="Runtime Logs" onNavigate={closeMobile} />
                  <NavItem to="/admin/timeline" icon="fa-solid fa-clock-rotate-left" label="Pipeline Timeline" onNavigate={closeMobile} />
                  <NavItem to="/admin/ai" icon="fa-solid fa-brain" label="AI Providers" onNavigate={closeMobile} />
                  <NavItem to="/admin/scraper" icon="fa-solid fa-stethoscope" label="Scraper Diagnostics" onNavigate={closeMobile} />
                  {isSuperAdmin && (
                    <>
                      <NavItem to="/admin/users" icon="fa-solid fa-users" label="User Management" onNavigate={closeMobile} />
                      <NavItem to="/admin/config" icon="fa-solid fa-gear" label="System Config" onNavigate={closeMobile} />
                    </>
                  )}
                </div>
              </div>
            )}
          </nav>
        </div>
      </aside>
    </>
  );
}
