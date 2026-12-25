import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatShortDate, getCompanyAvatar } from '../lib/format';

export default function JobDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadJob = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch(`/api/jobs/${id}`);
      setJob(res?.job || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadJob();
  }, [loadJob]);

  async function updateStatus(status) {
    try {
      await apiFetch(`/api/jobs/${id}/status`, { method: 'PATCH', body: { status } });
      await loadJob();
    } catch (err) {
      alert(err.message);
    }
  }

  if (loading) {
    return <div className="p-16 text-center text-textMuted text-sm"><i className="fa-solid fa-spinner fa-spin mr-2" />Loading job details...</div>;
  }

  if (error || !job) {
    return (
      <div className="bg-surface border border-border rounded-xl p-10 text-center space-y-4">
        <p className="text-error text-sm">{error || 'Job not found.'}</p>
        <button type="button" onClick={() => navigate('/jobs')} className="px-4 py-2 bg-primary text-white rounded-md text-sm">
          Back to Matched Jobs
        </button>
      </div>
    );
  }

  const companyName = job.company?.name || 'Unknown Company';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <button type="button" onClick={() => navigate(-1)} className="text-textMuted hover:text-textMain flex items-center gap-2 text-sm font-medium">
          <i className="fa-solid fa-arrow-left" /> Back to list
        </button>
        <div className="flex items-center gap-3">
          {isAdmin && job.status !== 'applied' && (
            <button type="button" onClick={() => updateStatus('applied')} className="bg-primary/10 text-primary hover:bg-primary hover:text-white px-4 py-2 rounded-md text-sm font-medium flex items-center gap-2">
              <i className="fa-solid fa-paper-plane" /> Mark Applied
            </button>
          )}
          {job.applyLink ? (
            <a href={job.applyLink} target="_blank" rel="noopener noreferrer" className="bg-surface hover:bg-surfaceHover border border-border text-textMain px-4 py-2 rounded-md text-sm font-medium flex items-center gap-2">
              <i className="fa-solid fa-arrow-up-right-from-square" /> Apply Externally
            </a>
          ) : (
            <button type="button" disabled className="bg-surface/50 border border-border text-textMuted px-4 py-2 rounded-md text-sm font-medium cursor-not-allowed flex items-center gap-2">
              <i className="fa-solid fa-link-slash" /> Application link unavailable
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-surface border border-border rounded-xl shadow-sm p-6 space-y-6">
          <div className="flex items-start justify-between border-b border-border pb-4 gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-background border border-border rounded-lg flex items-center justify-center shrink-0 overflow-hidden">
                <img src={job.logoUrl || getCompanyAvatar(companyName)} className="w-8 h-8 object-contain" alt="Logo" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-textMain tracking-tight">{job.role}</h1>
                <p className="text-textMuted mt-1 flex items-center gap-2"><i className="fa-regular fa-building" /> {companyName}</p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="inline-block bg-primary/20 text-primary border border-primary/30 text-2xl font-bold px-4 py-2 rounded-lg">{job.score}</span>
              <p className="text-[10px] text-textMuted mt-1 uppercase tracking-widest font-semibold">Match Score</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-sm text-textMuted">
            <div className="bg-background border border-border px-3 py-1.5 rounded-md"><i className="fa-solid fa-location-dot mr-2" />{job.location || 'Remote'}</div>
            <div className="bg-background border border-border px-3 py-1.5 rounded-md"><i className="fa-regular fa-clock mr-2" />{formatShortDate(job.postedAt || job.createdAt)}</div>
            <div className="bg-background border border-border px-3 py-1.5 rounded-md"><i className="fa-solid fa-briefcase mr-2" />{job.employmentType || 'Full-time'}</div>
            <div className="bg-[#8b5cf6]/10 border border-[#8b5cf6]/20 text-[#8b5cf6] px-3 py-1.5 rounded-md font-medium"><i className="fa-solid fa-microchip mr-2" />Evaluated by {job.evaluatedBy || job.provider || 'AI'}</div>
          </div>

          <div>
            <h3 className="text-lg font-semibold text-textMain mb-3">AI Evaluation Breakdown</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-background border border-border p-4 rounded-lg text-center">
                <p className="text-[10px] text-textMuted uppercase tracking-widest font-semibold">Confidence</p>
                <p className="text-lg font-bold text-textMain mt-1">{job.confidence || 'Medium'}</p>
              </div>
              <div className="bg-background border border-border p-4 rounded-lg text-center">
                <p className="text-[10px] text-textMuted uppercase tracking-widest font-semibold">Domain</p>
                <p className={`text-lg font-bold mt-1 ${job.domainMismatch ? 'text-error' : 'text-success'}`}>{job.jobDomain || 'Unknown'}</p>
              </div>
              <div className="bg-background border border-border p-4 rounded-lg text-center">
                <p className="text-[10px] text-textMuted uppercase tracking-widest font-semibold">Role Match</p>
                <p className="text-lg font-bold text-textMain mt-1">{job.roleMatch || 'Moderate'}</p>
              </div>
              <div className="bg-background border border-border p-4 rounded-lg text-center">
                <p className="text-[10px] text-textMuted uppercase tracking-widest font-semibold">Experience</p>
                <p className={`text-lg font-bold mt-1 ${job.experienceMismatch ? 'text-error' : 'text-success'}`}>{job.experienceMatch || 'Match'}</p>
              </div>
            </div>

            <div className="bg-background rounded-lg p-5 border border-border space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-xs font-semibold text-success uppercase tracking-wider mb-3"><i className="fa-solid fa-thumbs-up mr-2" />Profile Strengths</h4>
                  <ul className="space-y-2 text-sm text-textMain">
                    {job.strengths?.length ? job.strengths.map((s, i) => <li key={i}><i className="fa-solid fa-check text-success mr-2 text-xs" />{s}</li>) : <li className="text-textMuted italic">No specific strengths identified.</li>}
                  </ul>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-warning uppercase tracking-wider mb-3"><i className="fa-solid fa-thumbs-down mr-2" />Profile Weaknesses</h4>
                  <ul className="space-y-2 text-sm text-textMain">
                    {job.weaknesses?.length ? job.weaknesses.map((w, i) => <li key={i}><i className="fa-solid fa-xmark text-warning mr-2 text-xs" />{w}</li>) : <li className="text-textMuted italic">No specific weaknesses identified.</li>}
                  </ul>
                </div>
              </div>

              <hr className="border-border border-dashed" />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-xs font-semibold text-textMuted uppercase tracking-wider mb-3"><i className="fa-solid fa-bullseye mr-2" />Matched Skills</h4>
                  <div className="flex flex-wrap gap-2">
                    {job.matchedSkills?.length ? job.matchedSkills.map((s, i) => <span key={i} className="bg-success/10 text-success border border-success/20 px-2 py-1 rounded-md text-xs font-medium">{s}</span>) : <span className="text-sm text-textMuted italic">None found</span>}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-textMuted uppercase tracking-wider mb-3"><i className="fa-solid fa-triangle-exclamation mr-2" />Missing Skills</h4>
                  <div className="flex flex-wrap gap-2">
                    {job.missingSkills?.length ? job.missingSkills.map((s, i) => <span key={i} className="bg-error/10 text-error border border-error/20 px-2 py-1 rounded-md text-xs font-medium">{s}</span>) : <span className="text-sm text-textMuted italic">None specified</span>}
                  </div>
                </div>
              </div>

              <hr className="border-border border-dashed" />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-xs font-semibold text-textMuted uppercase tracking-wider mb-3">Mandatory Requirements</h4>
                  <ul className="list-disc list-inside text-textMain space-y-1 text-sm">
                    {job.mandatoryRequirements?.length ? job.mandatoryRequirements.map((r, i) => <li key={i}>{r}</li>) : <li className="text-textMuted italic">None extracted.</li>}
                  </ul>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-textMuted uppercase tracking-wider mb-3">Optional Requirements</h4>
                  <ul className="list-disc list-inside text-textMuted space-y-1 text-sm">
                    {job.optionalRequirements?.length ? job.optionalRequirements.map((r, i) => <li key={i}>{r}</li>) : <li className="italic">None extracted.</li>}
                  </ul>
                </div>
              </div>

              <hr className="border-border border-dashed" />

              <div>
                <h4 className="text-xs font-semibold text-textMuted uppercase tracking-wider mb-2">Detailed Recommendation</h4>
                <p className="text-textMain text-sm leading-relaxed">{job.recommendation || job.domainExplanation || job.reason || 'No detailed recommendation provided.'}</p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-semibold text-textMain mb-4">Original Job Description</h3>
            <div className="bg-background rounded-lg p-6 border border-border text-sm text-textMain leading-relaxed whitespace-pre-wrap">{job.description}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
