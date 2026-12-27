import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { getCompanyAvatar, getProviderBadge, getScoreClasses } from '../lib/format';
import { downloadJobsExport } from '../components/ExportModal';

const VIEW_META = {
  matched: { title: 'Matched Jobs (AI Evaluated)', subtitle: 'Review AI-evaluated roles, evaluation metrics, and export data.', scope: 'matched' },
  saved: { title: 'Saved Jobs', subtitle: 'Review AI-evaluated roles, evaluation metrics, and export data.', scope: 'saved' },
  applied: { title: 'Applied Jobs', subtitle: 'Review AI-evaluated roles, evaluation metrics, and export data.', scope: 'applied' },
  rejected: { title: 'Rejected Jobs', subtitle: 'Review AI-evaluated roles, evaluation metrics, and export data.', scope: 'rejected' },
  local: { title: 'Local Pending Jobs', subtitle: 'Review AI-matched roles awaiting cloud AI verification.', scope: 'local' },
};

export default function JobsListPage({ view = 'matched' }) {
  const { isAdmin } = useAuth();
  const { openExportModal } = useOutletContext();
  const [searchParams] = useSearchParams();
  const companyFilter = searchParams.get('company') || '';

  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState({});
  const [reevalState, setReevalState] = useState({});
  const [exportBusy, setExportBusy] = useState('');
  const [verifyingLocal, setVerifyingLocal] = useState(false);

  const meta = VIEW_META[view] || VIEW_META.matched;

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = companyFilter ? `?company=${encodeURIComponent(companyFilter)}` : '';
      const data = await apiFetch(`/api/jobs/view/${view}${qs}`);
      setJobs(data?.jobs || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [view, companyFilter]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    if (view !== 'local' || !isAdmin) return undefined;
    let active = true;
    let timer = null;

    const checkStatus = async () => {
      try {
        const res = await apiFetch('/api/system/verify-local/status');
        if (!active) return;
        setVerifyingLocal(Boolean(res?.isRunning));
        if (res?.isRunning) {
          timer = setTimeout(checkStatus, 5000);
        }
      } catch {
        // ignore polling error
      }
    };
    checkStatus();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [view, isAdmin]);

  async function updateStatus(id, status) {
    try {
      await apiFetch(`/api/jobs/${id}/status`, { method: 'PATCH', body: { status } });
      await loadJobs();
    } catch (err) {
      alert(err.message);
    }
  }

  async function reEvaluateJob(id) {
    setReevalState((prev) => ({ ...prev, [id]: { status: 'running' } }));
    try {
      const data = await apiFetch(`/api/system/re-evaluate/${id}`, { method: 'POST' });
      if (!data?.success) {
        setReevalState((prev) => ({ ...prev, [id]: { status: 'failed', message: data?.error || 'Failed' } }));
        return;
      }
      if (data.outcome === 'approved') {
        setJobs((prev) =>
          prev.map((j) => (j._id === id ? { ...j, score: data.score ?? j.score, provider: data.provider || j.provider } : j))
        );
        setReevalState((prev) => ({ ...prev, [id]: { status: 'approved', message: `Approved (${data.score}/100)` } }));
      } else if (data.outcome === 'rejected') {
        setReevalState((prev) => ({ ...prev, [id]: { status: 'rejected', message: `Rejected (${data.score}/100)` } }));
      } else {
        setReevalState((prev) => ({ ...prev, [id]: { status: 'failed', message: data.reason || 'Failed' } }));
      }
    } catch (err) {
      setReevalState((prev) => ({ ...prev, [id]: { status: 'failed', message: err.message } }));
    }
  }

  async function startVerifyLocal() {
    try {
      const res = await apiFetch('/api/system/verify-local', { method: 'POST' });
      if (res?.success || res?.message === 'Already running') {
        setVerifyingLocal(true);
        const poll = async () => {
          const s = await apiFetch('/api/system/verify-local/status').catch(() => ({ isRunning: false }));
          if (s?.isRunning) {
            setTimeout(poll, 5000);
          } else {
            setVerifyingLocal(false);
            loadJobs();
          }
        };
        setTimeout(poll, 5000);
      }
    } catch (err) {
      alert(err.message);
    }
  }

  async function stopVerifyLocal() {
    try {
      await apiFetch('/api/system/verify-local/stop', { method: 'POST' });
    } catch (err) {
      alert(err.message);
    }
  }

  async function quickExport(format) {
    setExportBusy(format);
    try {
      await downloadJobsExport(meta.scope, format);
    } catch (err) {
      alert(err.message);
    } finally {
      setExportBusy('');
    }
  }

  const terms = search.trim().toLowerCase().split(/\s+/);
  const filtered = jobs.filter((job) => {
    const text = [job.role, job.company?.name, job.location].join(' ').toLowerCase();
    return terms.every((term) => {
      if (term === 'intern') return /\bintern(ship)?s?\b/.test(text);
      if (['i', 'ii', 'iii'].includes(term)) return text.split(/\W+/).includes(term);
      return text.includes(term);
    });
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-textMain mb-1">{meta.title}</h1>
          <p className="text-textMuted text-sm">
            {meta.subtitle}
            {!loading && !error && <span className="ml-2">{filtered.length} of {jobs.length} jobs</span>}
            {companyFilter && <span className="ml-2 text-primary font-medium">(Filtered: {companyFilter})</span>}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative min-w-[220px]">
            <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-textMuted text-xs" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Role, company or location..."
              className="w-full bg-background border border-border rounded-lg pl-8 pr-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary"
            />
          </div>

          {view === 'local' && isAdmin && (
            <>
              {verifyingLocal ? (
                <button type="button" onClick={stopVerifyLocal} className="whitespace-nowrap bg-error hover:bg-error/80 text-white px-4 py-2 rounded-md text-sm font-medium flex items-center justify-center gap-2">
                  <i className="fa-solid fa-stop" /> Stop Verifying
                </button>
              ) : (
                <button type="button" onClick={startVerifyLocal} className="whitespace-nowrap bg-primary hover:bg-primaryHover text-white px-4 py-2 rounded-md text-sm font-medium flex items-center justify-center gap-2">
                  <i className="fa-solid fa-brain" /> Verify All Local
                </button>
              )}
            </>
          )}

          <div className="flex items-center gap-2">
            <button type="button" disabled={exportBusy === 'excel'} onClick={() => quickExport('excel')} className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-semibold">
              <i className={`fa-solid ${exportBusy === 'excel' ? 'fa-spinner fa-spin' : 'fa-file-excel'}`} />
              <span className="hidden sm:inline">Excel</span>
            </button>
            <button type="button" disabled={exportBusy === 'pdf'} onClick={() => quickExport('pdf')} className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-lg text-xs font-semibold">
              <i className={`fa-solid ${exportBusy === 'pdf' ? 'fa-spinner fa-spin' : 'fa-file-pdf'}`} />
              <span className="hidden sm:inline">PDF</span>
            </button>
            <button type="button" onClick={() => openExportModal(meta.scope, 'excel')} className="inline-flex items-center gap-1.5 px-3 py-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 rounded-lg text-xs font-semibold">
              <i className="fa-solid fa-sliders" />
              <span className="hidden sm:inline">Options</span>
            </button>
          </div>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden min-h-[400px]">
        {loading ? (
          <div className="p-16 text-center text-textMuted text-sm">
            <i className="fa-solid fa-spinner fa-spin text-primary text-2xl mb-3 block" /> Loading jobs...
          </div>
        ) : error ? (
          <div className="p-16 text-center text-error text-sm">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center text-textMuted flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-surfaceHover flex items-center justify-center mb-4 border border-border">
              <i className="fa-regular fa-folder-open text-2xl" />
            </div>
            <p className="text-lg font-medium text-textMain mb-1">No jobs found</p>
            <p className="text-sm">Try running the job search pipeline or checking back later.</p>
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="min-w-full text-left border-collapse">
              <thead className="bg-surfaceHover border-b border-border hidden md:table-header-group sticky top-0 z-10">
                <tr>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider">Role &amp; Company</th>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider">Score</th>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider">Location</th>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {filtered.map((job) => {
                  const companyName = job.company?.name || 'Unknown';
                  const badge = getProviderBadge(job.provider, job.evaluatedBy);
                  const reeval = reevalState[job._id];
                  const isLocal = !job.provider || /^local/i.test(job.provider) || job.provider === 'unknown';
                  const isOpen = Boolean(expanded[job._id]);

                  return (
                    <Fragment key={job._id}>
                      <tr className={`hover:bg-surfaceHover transition-colors flex flex-col md:table-row border-b md:border-b-0 border-border p-4 md:p-0 ${reeval?.status === 'rejected' ? 'opacity-40' : ''}`}>
                        <td className="md:px-6 md:py-4 flex items-center justify-between md:table-cell mb-3 md:mb-0">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-md bg-background border border-border flex items-center justify-center overflow-hidden shrink-0">
                              <img src={job.logoUrl || getCompanyAvatar(companyName)} className="w-6 h-6 object-contain" alt="Logo" loading="lazy" />
                            </div>
                            <div>
                              <div className="font-semibold text-textMain">{job.role}</div>
                              <div className="text-xs text-textMuted mt-0.5">{companyName}</div>
                            </div>
                          </div>
                        </td>
                        <td className="md:px-6 md:py-4 flex items-center justify-between md:table-cell mb-2 md:mb-0">
                          <span className="md:hidden text-xs font-medium text-textMuted uppercase">Score</span>
                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-0.5 inline-flex text-xs font-bold rounded-full border ${getScoreClasses(job.score)}`}>
                              {job.score}/100
                            </span>
                            <span className={`px-2 py-0.5 inline-flex text-[10px] font-semibold rounded-full ${badge.className}`}>
                              {badge.name}
                            </span>
                          </div>
                        </td>
                        <td className="md:px-6 md:py-4 text-textMuted flex items-center justify-between md:table-cell mb-4 md:mb-0">
                          <span className="md:hidden text-xs font-medium uppercase">Location</span>
                          <span>{job.location || 'Remote'}</span>
                        </td>
                        <td className="md:px-6 md:py-4 text-right flex justify-end gap-2 md:table-cell">
                          <div className="flex justify-end gap-2 flex-wrap">
                            <button type="button" onClick={() => setExpanded((p) => ({ ...p, [job._id]: !p[job._id] }))} className="bg-surface hover:bg-surfaceHover text-textMuted border border-border px-3 py-1.5 rounded-md" title="Quick View">
                              <i className={`fa-solid ${isOpen ? 'fa-chevron-up' : 'fa-chevron-down'} text-xs`} />
                            </button>
                            <Link to={`/job/${job._id}`} className="bg-primary/10 text-primary hover:bg-primary hover:text-white px-3 py-1.5 rounded-md text-sm font-medium transition-colors">
                              Details
                            </Link>
                            {isAdmin && job.status !== 'saved' && (
                              <button type="button" onClick={() => updateStatus(job._id, 'saved')} className="bg-surface hover:bg-primary/20 hover:text-primary text-textMuted border border-border px-3 py-1.5 rounded-md" title="Save">
                                <i className="fa-regular fa-bookmark" />
                              </button>
                            )}
                            {isAdmin && job.status !== 'applied' && (
                              <button type="button" onClick={() => updateStatus(job._id, 'applied')} className="bg-surface hover:bg-success/20 hover:text-success text-textMuted border border-border px-3 py-1.5 rounded-md" title="Mark applied">
                                <i className="fa-solid fa-check" />
                              </button>
                            )}
                            {isAdmin && job.status !== 'rejected' && (
                              <button type="button" onClick={() => updateStatus(job._id, 'rejected')} className="bg-surface hover:bg-error/20 hover:text-error text-textMuted border border-border px-3 py-1.5 rounded-md" title="Reject">
                                <i className="fa-solid fa-times text-xs" />
                              </button>
                            )}
                            {isAdmin && (view === 'local' || isLocal) && (
                              <button
                                type="button"
                                disabled={reeval?.status === 'running' || reeval?.status === 'rejected'}
                                onClick={() => reEvaluateJob(job._id)}
                                title={reeval?.message || 'Re-evaluate with AI LLM'}
                                className={`px-3 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1 ${
                                  reeval?.status === 'approved'
                                    ? 'text-success border-success/30 bg-success/10'
                                    : reeval?.status === 'rejected'
                                      ? 'text-error border-error/30 bg-error/10'
                                      : reeval?.status === 'failed'
                                        ? 'text-warning border-warning/30 bg-warning/10'
                                        : 'bg-violet-500/10 hover:bg-violet-500/20 text-violet-400 border-violet-500/30'
                                }`}
                              >
                                <i className={`fa-solid text-xs ${reeval?.status === 'running' ? 'fa-spinner fa-spin' : reeval?.status === 'approved' ? 'fa-check' : reeval?.status === 'rejected' ? 'fa-ban' : 'fa-rocket'}`} />
                                <span className="hidden sm:inline">
                                  {reeval?.status === 'running' ? 'Running...' : reeval?.status === 'approved' ? 'Approved' : reeval?.status === 'rejected' ? 'Rejected' : reeval?.status === 'failed' ? 'Retry' : 'Re-eval'}
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-surfaceHover border-b border-border text-sm">
                          <td colSpan={4} className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <p className="text-xs font-semibold text-success uppercase mb-2"><i className="fa-solid fa-thumbs-up mr-1" />Strengths</p>
                                <ul className="text-xs text-textMain space-y-1">
                                  {job.strengths?.length ? (
                                    job.strengths.slice(0, 3).map((s, idx) => <li key={idx}>• {s}</li>)
                                  ) : (
                                    <li className="text-textMuted italic">None specified</li>
                                  )}
                                </ul>
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-warning uppercase mb-2"><i className="fa-solid fa-thumbs-down mr-1" />Weaknesses / Missing</p>
                                <div className="flex flex-wrap gap-1 mb-2">
                                  {job.missingSkills?.length ? (
                                    job.missingSkills.slice(0, 4).map((skill, idx) => (
                                      <span key={idx} className="px-2 py-0.5 bg-warning/10 text-warning text-[10px] rounded border border-warning/20">{skill}</span>
                                    ))
                                  ) : (
                                    <span className="text-xs italic text-textMuted">None specified</span>
                                  )}
                                </div>
                                <p className="text-xs text-textMuted line-clamp-2">{job.reason || job.recommendation || 'No detailed reason provided.'}</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
