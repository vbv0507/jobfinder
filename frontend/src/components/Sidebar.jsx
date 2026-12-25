import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function NavItem({ to, icon, label, onNavigate }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2.5 rounded-md text-[13px] transition-colors ${
          isActive
            ? 'bg-[#e9f2ec] text-primary font-semibold'
            : 'text-textMuted font-medium hover:text-textMain hover:bg-surfaceHover'
        }`
      }
    >
      <i className={`${icon} w-4 text-center text-sm`} />
      <span>{label}</span>
    </NavLink>
  );
}

export default function Sidebar({ open, onClose, onOpenExport, onOpenLlmTester }) {
  const { user, isAdmin, isSuperAdmin } = useAuth();
  const initial = (user?.fullName?.[0] || user?.email?.[0] || 'U').toUpperCase();
  const badgeText = isSuperAdmin ? 'SUPER ADMIN' : isAdmin ? 'ADMIN (1 RUN/DAY)' : 'VIEWER';

  const closeMobile = () => {
    if (window.innerWidth < 1024) onClose();
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-[#202a2570] backdrop-blur-[2px] z-40 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-50 w-[244px] bg-surface border-r border-border transform ${
          open ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 lg:static transition-transform duration-200 flex flex-col h-screen shrink-0`}
      >
        <div className="h-[76px] flex items-center px-6 shrink-0">
          <Link to="/" onClick={closeMobile} className="rn-brand">
            <span className="rn-mark" aria-hidden="true">
              <i className="fa-solid fa-briefcase" />
            </span>
            RoleNova
          </Link>
        </div>

        <div className="px-5 py-3 border-y border-border bg-surfaceHover/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-[#e9f2ec] border border-border text-primary flex items-center justify-center text-xs font-semibold">
              {initial}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium text-textMain truncate">{user?.fullName || user?.email || 'User'}</p>
              <p className="text-[10px] font-semibold uppercase text-textMuted mt-0.5 flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${isSuperAdmin || isAdmin ? 'bg-primary' : 'bg-textMuted'}`} />
                {badgeText}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-4 custom-scrollbar">
          <nav className="space-y-5 px-3.5">
            <div>
              <p className="px-3 mb-1.5 text-[10px] font-semibold text-textMuted uppercase">Platform</p>
              <div className="space-y-0.5">
                <NavItem to="/" icon="fa-solid fa-chart-line" label="Dashboard" onNavigate={closeMobile} />
                {isAdmin && <NavItem to="/pipeline" icon="fa-solid fa-route" label="Pipeline" onNavigate={closeMobile} />}
                <NavItem to="/analytics" icon="fa-solid fa-chart-pie" label="Analytics" onNavigate={closeMobile} />
                <NavItem to="/discovery" icon="fa-solid fa-compass" label="ATS Discovery" onNavigate={closeMobile} />
              </div>
            </div>

            <div>
              <p className="px-3 mb-1.5 text-[10px] font-semibold text-textMuted uppercase">Entities</p>
              <div className="space-y-0.5">
                <NavItem to="/companies" icon="fa-regular fa-building" label="Companies" onNavigate={closeMobile} />
                <NavItem to="/seed-companies" icon="fa-solid fa-seedling" label="Seed Companies" onNavigate={closeMobile} />
                <NavItem to="/jobs" icon="fa-solid fa-briefcase" label="Matched Jobs" onNavigate={closeMobile} />
                <NavItem to="/closed-jobs" icon="fa-solid fa-clock-rotate-left" label="Expired Jobs" onNavigate={closeMobile} />
                <NavItem to="/local-jobs" icon="fa-solid fa-clock" label="Local Pending" onNavigate={closeMobile} />
                <NavItem to="/saved" icon="fa-solid fa-bookmark" label="Saved Jobs" onNavigate={closeMobile} />
                <NavItem to="/applied" icon="fa-solid fa-paper-plane" label="Applied" onNavigate={closeMobile} />
                <NavItem to="/rejected" icon="fa-solid fa-times-circle" label="Rejected" onNavigate={closeMobile} />
                <NavItem to="/ai-rejected" icon="fa-solid fa-robot" label="AI Rejected" onNavigate={closeMobile} />
                <button
                  type="button"
                  onClick={() => {
                    onOpenExport('all', 'excel');
                    closeMobile();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-[13px] font-medium text-primary hover:bg-[#e9f2ec] transition-colors text-left mt-1"
                >
                  <i className="fa-solid fa-file-export w-4 text-center text-sm" />
                  <span>Export Center</span>
                </button>
              </div>
            </div>

            <div>
              <p className="px-3 mb-1.5 text-[10px] font-semibold text-textMuted uppercase">Telegram</p>
              <div className="space-y-0.5">
                <NavItem to="/telegram-dashboard" icon="fa-brands fa-telegram" label="Telegram Monitor" onNavigate={closeMobile} />
                <NavItem to="/telegram" icon="fa-solid fa-list" label="Telegram Channels" onNavigate={closeMobile} />
              </div>
            </div>

            <div>
              <p className="px-3 mb-1.5 text-[10px] font-semibold text-textMuted uppercase">AI &amp; Insights</p>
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
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-[13px] font-medium text-textMuted hover:text-textMain hover:bg-surfaceHover transition-colors text-left"
                  >
                    <i className="fa-solid fa-brain w-4 text-center text-sm" />
                    <span>LLM Health &amp; Ping</span>
                  </button>
                )}
              </div>
            </div>

            {isAdmin && (
              <div>
                <p className="px-3 mb-1.5 text-[10px] font-semibold text-textMuted uppercase">Admin</p>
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
