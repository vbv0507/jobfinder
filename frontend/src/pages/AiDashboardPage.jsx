import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { createAppSocket } from '../lib/socket';

export default function AiDashboardPage() {
  const { getToken } = useAuth();
  const [data, setData] = useState({ metrics: {}, aiMetrics: {} });

  useEffect(() => {
    const socket = createAppSocket(getToken);
    const apply = (next) => next && setData(next);
    socket.on('dashboard:init', (p) => apply(p.analytics || p));
    socket.on('analytics:init', apply);
    socket.on('analytics:update', apply);
    socket.emit('dashboard:refresh');
    return () => socket.disconnect();
  }, [getToken]);

  const metrics = data.metrics || {};
  const aiMetrics = data.aiMetrics || {};
  const providers = aiMetrics.providerStats || [];
  const totalProviders = providers.reduce((s, p) => s + (p.count || 0), 0);
  const totalEval = metrics['AI Evaluations'] || totalProviders || 0;
  const matchPct = metrics['AI Evaluations'] > 0 ? Math.round((metrics['Matched Jobs'] / metrics['AI Evaluations']) * 100) : 0;
  const avgSec = ((aiMetrics.averageEvaluationTimeMs || metrics['Average AI Time'] || 0) / 1000).toFixed(1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">AI Evaluation Dashboard</h1>
        <p className="text-textMuted text-sm">Monitor Gemini utilization, Groq fallback rates, and overall job matching precision.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Total Prompt Count</h3>
          <p className="text-3xl font-bold text-primary">{totalEval}</p>
          <p className="text-xs text-textMuted mt-1">Jobs evaluated</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Average Match %</h3>
          <p className="text-3xl font-bold text-success">{matchPct}%</p>
          <p className="text-xs text-textMuted mt-1">Global relevance mean</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Groq Fallback Rate</h3>
          <p className="text-3xl font-bold text-warning">{aiMetrics.fallbackPercentage || 0}%</p>
          <p className="text-xs text-textMuted mt-1">Due to Gemini rate limits</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Avg Eval Time</h3>
          <p className="text-3xl font-bold text-textMain">{avgSec}s</p>
          <p className="text-xs text-textMuted mt-1">Per job description</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMain mb-4">Provider Usage</h3>
          <div className="space-y-3">
            {providers.length ? (
              providers.map((p, idx) => {
                const pct = totalProviders > 0 ? Math.round(((p.count || 0) / totalProviders) * 100) : 0;
                return (
                  <div key={idx}>
                    <div className="flex justify-between text-sm">
                      <span className="text-textMuted">{p._id || 'unknown'}</span>
                      <span className="text-textMain font-medium">{pct}% ({p.count || 0})</span>
                    </div>
                    <div className="w-full bg-background rounded-full h-1.5 border border-border mt-2">
                      <div className="bg-primary h-1.5 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-textMuted text-sm">No AI provider data yet.</p>
            )}
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMain mb-4">Model Usage Ratio</h3>
          <div className="flex flex-wrap items-center gap-4 mt-4">
            {providers.length ? (
              providers.map((p, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded bg-primary" />
                  <span className="text-sm text-textMuted">{p._id || 'unknown'} ({p.count || 0})</span>
                </div>
              ))
            ) : (
              <p className="text-textMuted text-sm">No model usage yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
