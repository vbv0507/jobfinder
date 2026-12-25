import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { getCompanyAvatar, getProviderBadge, getScoreClasses } from '../lib/format';

export default function RejectedJobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    apiFetch('/api/jobs/rejected')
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
          <h1 className="text-2xl font-bold tracking-tight text-textMain mb-1">AI Rejected Jobs</h1>
          <p className="text-textMuted text-sm">Inspect roles rejected by AI evaluation and the missing skills recorded.</p>
        </div>
        <div className="relative min-w-[280px]">
          <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-textMuted text-xs" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roles or companies..."
            className="w-full bg-background border border-border rounded-md pl-8 pr-3 py-2 text-sm text-textMain focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden min-h-[400px]">
        {loading ? (
          <div className="p-16 text-center text-textMuted text-sm"><i className="fa-solid fa-spinner fa-spin mr-2" />Loading rejected jobs...</div>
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
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider">Missing Skills</th>
                  <th className="px-6 py-4 text-xs font-semibold text-textMuted uppercase tracking-wider text-right">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {filtered.map((job) => {
                  const companyName = job.company?.name || 'Unknown';
                  const badge = getProviderBadge(job.provider, job.evaluatedBy);
                  return (
                    <tr key={job._id} className="hover:bg-surfaceHover transition-colors flex flex-col md:table-row border-b md:border-b-0 border-border p-4 md:p-0">
                      <td className="md:px-6 md:py-4 mb-3 md:mb-0">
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
                      <td className="md:px-6 md:py-4 mb-2 md:mb-0">
                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${getScoreClasses(job.score)}`}>
                            {job.score != null ? `${job.score}/100` : 'N/A'}
                          </span>
                          <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${badge.className}`}>{badge.name}</span>
                        </div>
                      </td>
                      <td className="md:px-6 md:py-4 mb-3 md:mb-0">
                        <div className="flex flex-wrap gap-1">
                          {job.missingSkills?.length ? (
                            <>
                              {job.missingSkills.slice(0, 3).map((skill, idx) => (
                                <span key={idx} className="px-2 py-0.5 bg-error/10 text-error text-[10px] rounded border border-error/20">{skill}</span>
                              ))}
                              {job.missingSkills.length > 3 && (
                                <span className="px-2 py-0.5 bg-surfaceHover text-textMuted text-[10px] rounded border border-border">+{job.missingSkills.length - 3}</span>
                              )}
                            </>
                          ) : (
                            <span className="text-xs italic text-textMuted">None specified</span>
                          )}
                        </div>
                      </td>
                      <td className="md:px-6 md:py-4 md:text-right max-w-xs">
                        <span className="text-xs text-textMuted md:truncate block" title={job.reason || 'Not suitable'}>
                          {job.reason || 'Not suitable'}
                        </span>
                      </td>
                    </tr>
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
