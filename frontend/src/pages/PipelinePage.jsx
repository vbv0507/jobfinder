import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { createAppSocket } from '../lib/socket';

function getProgress(state) {
  if (typeof state.progress === 'string' && state.progress.endsWith('%')) {
    return { percent: state.progress, label: state.progress };
  }
  if (state.totalCompanies > 0) {
    const pct = `${Math.round(((state.companyIndex || 0) / state.totalCompanies) * 100)}%`;
    return { percent: pct, label: state.progress || pct };
  }
  return { percent: '0%', label: state.progress || '0%' };
}

export default function PipelinePage() {
  const { getToken } = useAuth();
  const [state, setState] = useState({});
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    const socket = createAppSocket(getToken);
    const apply = (next) => {
      if (!next) return;
      setState(next);
      if (Array.isArray(next.logs)) setLogs(next.logs);
    };

    socket.on('dashboard:init', (p) => apply(p.pipeline));
    socket.on('pipeline:init', apply);
    socket.on('pipeline:finished', apply);
    socket.on('pipeline:stopped', apply);
    socket.on('pipeline:update', (p) => apply(p.pipeline || p));
    socket.on('logs:new', (entry) => setLogs((prev) => [entry, ...prev].slice(0, 500)));
    socket.on('pipeline:progress', (entry) => {
      if (entry.pipeline) apply(entry.pipeline);
      setLogs((prev) => [
        { time: entry.timestamp, level: entry.status || 'INFO', message: entry.message || `${entry.stage || 'Progress'}${entry.companyName ? ` - ${entry.companyName}` : ''}` },
        ...prev,
      ].slice(0, 500));
    });
    socket.on('pipeline:error', (payload) => {
      if (payload?.pipeline) apply(payload.pipeline);
      setLogs((prev) => [{ time: Date.now(), level: 'ERROR', message: payload?.message || String(payload) }, ...prev].slice(0, 500));
    });
    socket.on('connect', () => socket.emit('dashboard:refresh'));
    socket.emit('dashboard:refresh');

    return () => socket.disconnect();
  }, [getToken]);

  const active = Boolean(state.running || ['FINISHED', 'FAILED', 'CANCELLED'].includes(state.currentStage));
  const progress = active ? getProgress(state) : { percent: '0%', label: '0%' };
  const elapsed = active ? `${((state.elapsedTime || 0) / 1000).toFixed(0)}s` : '0s';
  const eta = active && state.companyIndex > 0 ? `${(((state.elapsedTime || 0) / state.companyIndex) * (state.totalCompanies - state.companyIndex) / 1000).toFixed(0)}s` : '0s';
  const indicator = state.running
    ? 'bg-warning animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.6)]'
    : state.currentStage === 'FINISHED'
      ? 'bg-success'
      : active
        ? 'bg-error'
        : 'bg-border';

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">Pipeline Execution</h1>
        <p className="text-textMuted text-sm">Live monitoring of the RoleNova Intelligence Engine.</p>
      </div>

      <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${indicator}`} />
            <h2 className="text-lg font-semibold text-textMain">Status: {active ? state.statusText : 'Idle'}</h2>
          </div>
          <div className="text-sm font-medium text-textMuted flex gap-4">
            <span>Elapsed: <span className="text-textMain font-mono">{elapsed}</span></span>
            <span>Remaining: <span className="text-textMain font-mono">{eta}</span></span>
          </div>
        </div>

        <div className="w-full bg-background rounded-full h-2.5 mb-2 border border-border overflow-hidden">
          <div className="bg-primary h-2.5 rounded-full transition-all duration-500 relative overflow-hidden" style={{ width: progress.percent }}>
            <div className="absolute inset-0 bg-white/20 animate-[shimmer_2s_infinite]" />
          </div>
        </div>
        <div className="flex justify-between text-xs font-medium text-textMuted mb-6">
          <span>{progress.label}</span>
          <span>Company {active ? state.companyIndex || 0 : 0} of {active ? state.totalCompanies || 0 : 0}</span>
          <span>100%</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-border">
          <div>
            <p className="text-xs text-textMuted mb-1">Current Company</p>
            <p className="text-sm font-semibold text-textMain">
              {active ? state.currentCompany || 'None' : 'None'}
              {active && state.currentATS && (
                <span className="text-primary ml-1 text-xs px-1.5 py-0.5 rounded bg-primary/10">{state.currentATS}</span>
              )}
            </p>
          </div>
          <div>
            <p className="text-xs text-textMuted mb-1">Current URL</p>
            <p className="text-sm font-semibold text-textMain truncate">{active ? state.currentURL || 'N/A' : 'N/A'}</p>
          </div>
          <div>
            <p className="text-xs text-textMuted mb-1">Current Stage</p>
            <p className={`text-sm font-semibold truncate ${active ? 'text-warning' : 'text-textMuted'}`}>{active ? state.currentStage || 'IDLE' : 'Idle'}</p>
          </div>
          <div>
            <p className="text-xs text-textMuted mb-1">AI Model</p>
            <p className="text-sm font-semibold text-textMain font-mono">{active ? state.currentModel || 'N/A' : 'N/A'}</p>
          </div>
          <div>
            <p className="text-xs text-textMuted mb-1">Jobs Found</p>
            <p className="text-sm font-semibold text-textMain font-mono">{active ? state.jobsFound || 0 : 0}</p>
          </div>
          <div>
            <p className="text-xs text-textMuted mb-1">Jobs Saved</p>
            <p className="text-sm font-semibold text-success font-mono">{active ? state.jobsSaved || 0 : 0}</p>
          </div>
          <div>
            <p className="text-xs text-textMuted mb-1">Matched Jobs</p>
            <p className="text-sm font-semibold text-primary font-mono">{active ? state.matchedJobs || 0 : 0}</p>
          </div>
          <div>
            <p className="text-xs text-textMuted mb-1">Retry Count</p>
            <p className="text-sm font-semibold text-error font-mono">{active ? state.retryCount || 0 : 0}</p>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-textMain mb-4">Execution Logs</h3>
        <div className="bg-surface border border-border rounded-xl shadow-sm font-mono text-xs overflow-hidden">
          <div className="flex flex-col h-[500px] overflow-y-auto bg-[#0d1117] text-[#c9d1d9] p-4 custom-scrollbar">
            {logs.length === 0 ? (
              <p className="p-4 text-textMuted text-center text-sm">Waiting for execution to start...</p>
            ) : (
              logs.map((log, i) => {
                const color =
                  log.level === 'INFO'
                    ? '#58a6ff'
                    : log.level === 'SUCCESS'
                      ? '#238636'
                      : log.level === 'WARNING'
                        ? '#d29922'
                        : log.level === 'ERROR'
                          ? '#f85149'
                          : '#8b949e';
                const ts = new Date(log.time || log.timestamp || Date.now()).toLocaleTimeString([], { hour12: false });
                return (
                  <div key={i} style={{ color }} className="mb-1">
                    <span className="text-[#8b949e]">[{ts}]</span> [{log.level || log.status || 'INFO'}] {log.message || log.stage || ''}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
