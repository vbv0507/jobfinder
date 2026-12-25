import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export default function AdminTimelinePage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/system/timeline')
      .then((res) => setLogs(Array.isArray(res) ? res : []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-textMain">Pipeline Timeline</h1>
        <p className="text-textMuted text-sm mt-1">Recent 50 pipeline executions.</p>
      </div>

      <div className="bg-surface rounded-xl shadow-sm border border-border overflow-x-auto">
        {loading ? (
          <div className="p-12 text-center text-textMuted text-sm"><i className="fa-solid fa-spinner fa-spin mr-2" />Loading timeline...</div>
        ) : error ? (
          <div className="p-12 text-center text-error text-sm">{error}</div>
        ) : (
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-surfaceHover text-xs uppercase text-textMuted">
              <tr>
                <th className="px-6 py-3 text-left">Started</th>
                <th className="px-6 py-3 text-left">Duration (s)</th>
                <th className="px-6 py-3 text-left">Status</th>
                <th className="px-6 py-3 text-left">Jobs Found</th>
                <th className="px-6 py-3 text-left">Evaluations</th>
                <th className="px-6 py-3 text-left">Matches</th>
                <th className="px-6 py-3 text-left">Provider</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((log, i) => (
                <tr key={log._id || i} className="hover:bg-surfaceHover">
                  <td className="px-6 py-4 whitespace-nowrap text-textMain">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="px-6 py-4 text-textMuted">{log.durationMs ? (log.durationMs / 1000).toFixed(1) : '-'}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${log.status === 'Success' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                      {log.status || 'Unknown'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-textMuted">{log.jobsFound || 0}</td>
                  <td className="px-6 py-4 text-textMuted">{log.aiEvaluations || 0}</td>
                  <td className="px-6 py-4 text-textMuted">{log.jobsMatched || 0}</td>
                  <td className="px-6 py-4 text-textMuted">{log.aiProviderUsed || 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
