import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { createAppSocket } from '../lib/socket';
import { getCompanyAvatar, timeAgo } from '../lib/format';

export default function CompaniesPage({ seedOnly = false }) {
  const { isAdmin, getToken } = useAuth();
  const [companies, setCompanies] = useState([]);
  const [pipeline, setPipeline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [scrapingId, setScrapingId] = useState(null);

  const title = seedOnly ? 'Seed Companies' : 'Active Companies';
  const subtitle = seedOnly
    ? 'Companies that were seeded into the database from the maintained seed list.'
    : 'Companies currently monitored by the job pipeline.';
  const apiUrl = seedOnly ? '/api/companies?seedOnly=true' : '/api/companies';

  const loadOnce = useCallback(async () => {
    setError('');
    try {
      const data = await apiFetch(apiUrl);
      const list = Array.isArray(data) ? data : data?.companies || [];
      setCompanies(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    setLoading(true);
    if (seedOnly) {
      loadOnce();
      return undefined;
    }

    let gotSocketData = false;
    const fallbackTimer = setTimeout(() => {
      if (!gotSocketData) loadOnce();
    }, 2000);

    const socket = createAppSocket(getToken);
    socket.on('dashboard:init', (payload) => {
      if (payload.pipeline) setPipeline(payload.pipeline);
      if (payload.companies?.companies) {
        gotSocketData = true;
        setCompanies(payload.companies.companies);
        setLoading(false);
      }
    });
    socket.on('companies:init', (payload) => {
      gotSocketData = true;
      setCompanies(Array.isArray(payload) ? payload : payload?.companies || []);
      setLoading(false);
    });
    socket.on('companies:update', (payload) => {
      gotSocketData = true;
      setCompanies(Array.isArray(payload) ? payload : payload?.companies || []);
      setLoading(false);
    });
    socket.on('company:update', (company) => {
      setCompanies((prev) => prev.map((item) => (item._id === company._id ? company : item)));
    });
    socket.on('pipeline:update', (payload) => setPipeline(payload.pipeline || payload));
    socket.emit('dashboard:refresh');

    return () => {
      clearTimeout(fallbackTimer);
      socket.disconnect();
    };
  }, [seedOnly, loadOnce, getToken]);

  async function toggleStatus(company, active) {
    try {
      await apiFetch(`/api/companies/${company._id}/toggle`, { method: 'PATCH', body: { active } });
      setCompanies((prev) => prev.map((c) => (c._id === company._id ? { ...c, active } : c)));
    } catch (err) {
      alert(`Failed to update ${company.name}: ${err.message}`);
    }
  }

  async function scrapeSingle(company) {
    setScrapingId(company._id);
    try {
      const data = await apiFetch(`/api/companies/${company._id}/scrape`, { method: 'POST' });
      alert(`[${data.company}] Scraped ${data.rawJobsFound} jobs in ${data.durationMs}ms.`);
      loadOnce();
    } catch (err) {
      alert(`Scrape error for ${company.name}: ${err.message}`);
    } finally {
      setScrapingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">{title}</h1>
        <p className="text-textMuted text-sm">{subtitle}</p>
      </div>

      {loading ? (
        <div className="py-16 text-center text-textMuted text-sm">
          <i className="fa-solid fa-spinner fa-spin text-3xl mb-4 text-primary block" />
          Loading companies from engine...
        </div>
      ) : error ? (
        <div className="p-12 text-center text-error text-sm">{error}</div>
      ) : companies.length === 0 ? (
        <div className="p-12 text-center text-textMuted text-sm">No companies monitored yet.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-6">
          {companies.map((c) => {
            let badgeLabel = 'Idle';
            let badgeCls = 'bg-success/10 text-success border-success/20';
            let dotColor = c.lastRunStatus === 'failed' ? 'bg-error' : 'bg-success';
            let dotPing = false;

            if (pipeline?.running) {
              const isRunning = pipeline.activeCompanies?.includes(c.name);
              const isDone = c.lastScrapedAt && new Date(c.lastScrapedAt) > new Date(pipeline.startTime);
              if (isRunning) {
                badgeLabel = 'Running';
                badgeCls = 'bg-warning/10 text-warning border-warning/20';
                dotColor = 'bg-warning';
                dotPing = true;
              } else if (isDone) {
                badgeLabel = 'Completed';
              } else {
                badgeLabel = 'Queued';
                badgeCls = 'bg-textMuted/10 text-textMuted border-border';
                dotColor = 'bg-textMuted';
              }
            } else if (c.lastRunStatus === 'failed') {
              badgeLabel = 'Failed';
              badgeCls = 'bg-error/10 text-error border-error/20';
            }

            return (
              <div
                key={c._id}
                className={`bg-surface border border-border rounded-xl p-5 hover:border-border/80 transition-colors shadow-sm flex flex-col ${c.active === false ? 'opacity-60 bg-surface/40' : ''}`}
              >
                <div className="flex justify-between items-start mb-4 gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-lg bg-background border border-border flex items-center justify-center shrink-0 overflow-hidden">
                      <img src={c.logoUrl || getCompanyAvatar(c.name)} className="w-8 h-8 object-contain" alt="Logo" loading="lazy" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-textMain text-base truncate" title={c.name}>{c.name}</h3>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary uppercase">{c.ats || 'Auto-Detect'}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${badgeCls}`}>{badgeLabel}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isAdmin && (
                      <label className="relative inline-flex items-center cursor-pointer" title={c.active !== false ? 'Active' : 'Paused'}>
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={c.active !== false}
                          onChange={(e) => toggleStatus(c, e.target.checked)}
                        />
                        <div className="w-8 h-4 bg-border rounded-full peer peer-checked:bg-success after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:after:translate-x-4" />
                      </label>
                    )}
                    <span className="flex h-3 w-3 relative shrink-0">
                      {dotPing && <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${dotColor} opacity-50`} />}
                      <span className={`relative inline-flex rounded-full h-3 w-3 ${dotColor}`} />
                    </span>
                  </div>
                </div>

                <div className="mt-auto pt-4 border-t border-border text-sm">
                  <div className="flex justify-between text-textMuted mb-2">
                    <span>Jobs Found</span>
                    <span className="font-bold text-textMain">{c.jobsFound ?? 0}</span>
                  </div>
                  <div className="flex justify-between text-textMuted mb-2">
                    <span>Matched Jobs</span>
                    <span className="font-bold text-textMain">{c.matchedJobs ?? 0}</span>
                  </div>
                  <div className="flex justify-between text-textMuted mb-4">
                    <span>Last Scan</span>
                    <span className="font-medium text-textMain">{timeAgo(c.lastScan)}</span>
                  </div>

                  <div className={`grid gap-2 ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    <a href={c.careerUrl} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center bg-surfaceHover hover:bg-border text-textMain font-medium py-2 rounded-md text-xs border border-border">
                      Careers <i className="fa-solid fa-arrow-up-right-from-square ml-1 text-[9px]" />
                    </a>
                    <Link to={`/jobs?company=${encodeURIComponent(c.name)}`} className="flex items-center justify-center bg-primary/10 hover:bg-primary text-primary hover:text-white font-medium py-2 rounded-md text-xs">
                      Jobs <i className="fa-solid fa-search ml-1 text-[9px]" />
                    </Link>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={scrapingId === c._id}
                        onClick={() => scrapeSingle(c)}
                        className="flex items-center justify-center bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white font-medium py-2 rounded-md text-xs border border-emerald-500/20 disabled:opacity-50"
                      >
                        {scrapingId === c._id ? <i className="fa-solid fa-spinner fa-spin text-[9px]" /> : <><i className="fa-solid fa-play text-[9px] mr-1" />Scrape</>}
                      </button>
                    )}
                  </div>

                  <details className="mt-4 text-xs group">
                    <summary className="cursor-pointer text-textMuted hover:text-textMain font-medium select-none">
                      <i className="fa-solid fa-chevron-right text-[10px] mr-1 transition-transform group-open:rotate-90" /> Pipeline Logs
                    </summary>
                    <div className="mt-3 space-y-2 border-l border-border pl-3 ml-1 max-h-48 overflow-y-auto custom-scrollbar">
                      {c.latestExecutionTimeline?.length ? (
                        c.latestExecutionTimeline.map((t, idx) => {
                          const color = t.severity === 'ERROR' ? 'text-error' : t.severity === 'WARN' ? 'text-warning' : t.severity === 'SUCCESS' ? 'text-success' : 'text-textMuted';
                          return (
                            <div key={idx} className="relative">
                              <div className="absolute -left-[17px] top-1.5 h-1.5 w-1.5 rounded-full bg-border ring-2 ring-surface" />
                              <span className="font-mono text-[10px] text-textMuted block">
                                {new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · {t.stage}
                              </span>
                              <span className={`${color} break-words leading-relaxed`}>{t.message}</span>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-textMuted">No recent logs.</p>
                      )}
                    </div>
                  </details>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
