import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export default function AiExplainabilityPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/jobs/matched')
      .then((data) => setJobs(data?.jobs || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">AI Explainability</h1>
        <p className="text-textMuted text-sm">Understand how the AI Engine scored and evaluated matched roles.</p>
      </div>

      {loading ? (
        <div className="py-16 text-center text-textMuted text-sm"><i className="fa-solid fa-spinner fa-spin mr-2" />Loading AI decisions...</div>
      ) : error ? (
        <div className="p-12 text-center text-error text-sm">{error}</div>
      ) : jobs.length === 0 ? (
        <div className="p-12 text-center text-textMuted text-sm">No AI evaluation data available yet.</div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {jobs.map((job) => (
            <div key={job._id} className="bg-surface border border-border rounded-xl p-5 shadow-sm">
              <div className="flex justify-between items-start mb-4 gap-4">
                <div>
                  <h3 className="font-bold text-textMain text-lg">{job.role || job.title}</h3>
                  <div className="text-sm text-textMuted mt-1">{job.company?.name || 'Unknown Company'}</div>
                </div>
                <div className="text-right shrink-0">
                  <span className={`text-xl font-bold ${job.score >= 60 ? 'text-success' : 'text-error'}`}>{job.score} / 100</span>
                  <div className="text-xs uppercase tracking-wider font-semibold text-textMuted">{job.recommendationLevel || 'Evaluated'}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-border pt-4">
                <div>
                  <h4 className="text-xs font-semibold text-success uppercase mb-2">Strengths &amp; Matched Skills</h4>
                  <ul className="text-sm space-y-1 text-textMain">
                    {job.strengths?.map((s, i) => <li key={`s-${i}`}><i className="fa-solid fa-check text-success mr-2 text-xs" />{s}</li>)}
                    {job.matchedSkills?.map((s, i) => <li key={`m-${i}`}><i className="fa-solid fa-check text-success mr-2 text-xs" />{s}</li>)}
                    {!job.strengths?.length && !job.matchedSkills?.length && <li className="text-textMuted">None recorded</li>}
                  </ul>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-error uppercase mb-2">Weaknesses &amp; Missing Skills</h4>
                  <ul className="text-sm space-y-1 text-textMain">
                    {job.weaknesses?.map((s, i) => <li key={`w-${i}`}><i className="fa-solid fa-xmark text-error mr-2 text-xs" />{s}</li>)}
                    {job.missingSkills?.map((s, i) => <li key={`x-${i}`}><i className="fa-solid fa-xmark text-error mr-2 text-xs" />{s}</li>)}
                    {!job.weaknesses?.length && !job.missingSkills?.length && <li className="text-textMuted">None recorded</li>}
                  </ul>
                </div>
              </div>

              {job.reason && (
                <div className="mt-4 p-3 bg-background border border-border rounded-md">
                  <p className="text-sm italic text-textMuted">&ldquo;{job.reason}&rdquo;</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
