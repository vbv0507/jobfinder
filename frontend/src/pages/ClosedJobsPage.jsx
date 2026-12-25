import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatShortDate, getCompanyAvatar, getProviderBadge, getScoreClasses } from '../lib/format';

export default function ClosedJobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState({});

  useEffect(() => {
    apiFetch('/api/jobs/view/closed')
      .then((res) => setJobs(res?.jobs || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const term = search.toLowerCase();
  const filtered = jobs.filter(
    (j) => (j.role || '').toLowerCase().includes(term) || (j.company?.name || '').toLowerCase().includes(term)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-error/10 text-error border border-error/20 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-error animate-pulse" />
              Archived Postings
            </span>
            <span className="text-xs text-textMuted font-mono">({jobs.length} roles)</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-textMain mb-1">Expired &amp; Closed Jobs</h1>
          <p className="text-textMuted text-sm">Historical AI-matched opportunities with Posted, Scraped &amp; Expired dates.</p>
        </div>

        <div className="relative min-w-[280px]">
          <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-textMuted text-xs" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expired roles or companies..."
            className="w-full bg-background border border-border rounded-md pl-8 pr-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden min-h-[400px]">
        {loading ? (
          <div className="p-16 text-center text-textMuted text-sm"><i className="fa-solid fa-spinner fa-spin mr-2" />Loading expired jobs...</div>
        ) : error ? (
          <div className="p-16 text-center text-error text-sm">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center text-textMuted flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-surfaceHover flex items-center justify-center mb-4 border border-border">
              <i className="fa-regular fa-clock text-2xl" />
            </div>
            <p className="text-lg font-medium text-textMain mb-1">No Expired Jobs Found</p>
            <p className="text-sm">All currently matched opportunities are active and open for applications.</p>
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="min-w-full text-left border-collapse">
              <thead className="bg-surfaceHover border-b border-border hidden md:table-header-group sticky top-0 z-10">
                <tr>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider">Role &amp; Company</th>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider">AI Score</th>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider">Lifecycle Timestamps</th>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider">Location</th>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {filtered.map((job) => {
                  const companyName = job.company?.name || 'Unknown';
                  const badge = getProviderBadge(job.provider, job.evaluatedBy);
                  const isOpen = Boolean(expanded[job._id]);
                  return (
                    <Fragment key={job._id}>
                      <tr className="hover:bg-surfaceHover transition-colors flex flex-col md:table-row border-b md:border-b-0 border-border p-4 md:p-0">
                        <td className="md:px-6 md:py-4 mb-3 md:mb-0">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-md bg-background border border-border flex items-center justify-center overflow-hidden shrink-0">
                              <img src={job.logoUrl || getCompanyAvatar(companyName)} className="w-6 h-6 object-contain" alt="Logo" loading="lazy" />
                            </div>
                            <div>
                              <div className="font-semibold text-textMain flex items-center gap-2">
                                {job.role}
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-error/10 text-error border border-error/20 uppercase">Expired</span>
                              </div>
                              <div className="text-xs text-textMuted mt-0.5">{companyName}</div>
                            </div>
                          </div>
                        </td>
                        <td className="md:px-6 md:py-4 mb-2 md:mb-0">
                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${getScoreClasses(job.score)}`}>{job.score}/100</span>
                            <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${badge.className}`}>{badge.name}</span>
                          </div>
                        </td>
                        <td className="md:px-6 md:py-4 mb-3 md:mb-0 text-xs space-y-1">
                          <div><span className="text-textMuted uppercase text-[11px] mr-2">Posted:</span><span className="font-mono text-textMain">{formatShortDate(job.postedAt)}</span></div>
                          <div><span className="text-primary uppercase text-[11px] mr-2">Scraped:</span><span className="font-mono text-textMain">{formatShortDate(job.rawJob?.scrapedAt || job.scrapedAt || job.createdAt, true)}</span></div>
                          <div><span className="text-error uppercase text-[11px] mr-2">Expired:</span><span className="font-mono text-error">{formatShortDate(job.closedAt || job.updatedAt)}</span></div>
                        </td>
                        <td className="md:px-6 md:py-4 text-textMuted mb-3 md:mb-0">{job.location || 'Remote'}</td>
                        <td className="md:px-6 md:py-4 text-right">
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setExpanded((p) => ({ ...p, [job._id]: !p[job._id] }))} className="bg-surface hover:bg-surfaceHover text-textMuted border border-border px-3 py-1.5 rounded-md">
                              <i className={`fa-solid ${isOpen ? 'fa-chevron-up' : 'fa-chevron-down'} text-xs`} />
                            </button>
                            <Link to={`/job/${job._id}`} className="bg-primary/10 text-primary hover:bg-primary hover:text-white px-3 py-1.5 rounded-md text-sm font-medium">Details</Link>
                            {job.applyLink && (
                              <a href={job.applyLink} target="_blank" rel="noopener noreferrer" className="bg-surface hover:bg-surfaceHover text-textMuted border border-border px-3 py-1.5 rounded-md text-sm">
                                <i className="fa-solid fa-arrow-up-right-from-square" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-surfaceHover border-b border-border text-sm">
                          <td colSpan={5} className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                              <div>
                                <p className="font-semibold text-success uppercase mb-2">Strengths</p>
                                <ul className="space-y-1 text-textMain">
                                  {job.strengths?.length ? job.strengths.slice(0, 3).map((s, i) => <li key={i}>• {s}</li>) : <li className="italic text-textMuted">None specified</li>}
                                </ul>
                              </div>
                              <div>
                                <p className="font-semibold text-warning uppercase mb-2">Missing Skills</p>
                                <div className="flex flex-wrap gap-1">
                                  {job.missingSkills?.length ? job.missingSkills.slice(0, 4).map((s, i) => <span key={i} className="px-2 py-0.5 bg-warning/10 text-warning text-[10px] rounded border border-warning/20">{s}</span>) : <span className="italic text-textMuted">None specified</span>}
                                </div>
                              </div>
                              <div>
                                <p className="font-semibold text-textMuted uppercase mb-2">AI Evaluation Rationale</p>
                                <p className="text-textMuted line-clamp-3">{job.reason || job.recommendation || 'No detailed reason provided.'}</p>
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
