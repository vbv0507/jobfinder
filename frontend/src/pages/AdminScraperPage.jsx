import { useEffect, useState } from 'react';
import { apiDownload, apiFetch } from '../lib/api';
import ChartCanvas from '../components/ChartCanvas';

export default function AdminScraperPage() {
  const [chartRes, setChartRes] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [error, setError] = useState('');
  const [modal, setModal] = useState({ open: false, title: '', loading: false, result: '' });

  useEffect(() => {
    Promise.all([apiFetch('/admin/api/scraper/chart-data'), apiFetch('/admin/api/scraper/companies')])
      .then(([charts, list]) => {
        setChartRes(charts);
        setCompanies(Array.isArray(list) ? list : []);
      })
      .catch((err) => setError(err.message));
  }, []);

  async function runTest(company) {
    setModal({ open: true, title: `Testing ${company.name}`, loading: true, result: '' });
    try {
      const data = await apiFetch(`/api/companies/${company._id}/scrape`, { method: 'POST' });
      setModal({ open: true, title: `Testing ${company.name}`, loading: false, result: JSON.stringify(data, null, 2) });
    } catch (err) {
      setModal({ open: true, title: `Testing ${company.name}`, loading: false, result: `Error running test: ${err.message}` });
    }
  }

  const drops = Object.entries(chartRes?.validationDropsByReason || {}).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-textMain">Scraper Diagnostics</h1>
          <p className="text-textMuted text-sm mt-1">Detailed metrics on pipeline health and drop-offs.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => apiDownload('/admin/api/scraper/export/json', 'diagnostics.json').catch((e) => alert(e.message))} className="px-4 py-2 bg-surface hover:bg-surfaceHover border border-border text-textMain rounded-lg text-sm">
            Export JSON
          </button>
          <button type="button" onClick={() => apiDownload('/admin/api/scraper/export/csv', 'diagnostics.csv').catch((e) => alert(e.message))} className="px-4 py-2 bg-surface hover:bg-surfaceHover border border-border text-textMain rounded-lg text-sm">
            Export CSV
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-error">{error}</p>}

      {chartRes && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-surface p-4 rounded-xl border border-border">
            <h3 className="text-sm font-semibold text-textMain mb-2">Health Score Distribution</h3>
            <div className="h-52">
              <ChartCanvas
                type="doughnut"
                data={{
                  labels: Object.keys(chartRes.healthDistribution || {}),
                  datasets: [{ data: Object.values(chartRes.healthDistribution || {}), backgroundColor: ['#10B981', '#34D399', '#FBBF24', '#F87171', '#DC2626'] }],
                }}
                options={{ responsive: true, maintainAspectRatio: false }}
              />
            </div>
          </div>
          <div className="bg-surface p-4 rounded-xl border border-border">
            <h3 className="text-sm font-semibold text-textMain mb-2">Jobs Over Time</h3>
            <div className="h-52">
              <ChartCanvas
                type="line"
                data={{
                  labels: (chartRes.logs || []).map((l) => new Date(l.createdAt).toLocaleDateString()),
                  datasets: [
                    { label: 'Scraped', data: (chartRes.logs || []).map((l) => l.jobsScraped), borderColor: '#3B82F6' },
                    { label: 'Saved', data: (chartRes.logs || []).map((l) => l.jobsSaved), borderColor: '#10B981' },
                  ],
                }}
                options={{ responsive: true, maintainAspectRatio: false }}
              />
            </div>
          </div>
          <div className="bg-surface p-4 rounded-xl border border-border">
            <h3 className="text-sm font-semibold text-textMain mb-2">Top Failing Companies</h3>
            <div className="h-52">
              <ChartCanvas
                type="bar"
                data={{
                  labels: (chartRes.failingCompanies || []).map((c) => c.name),
                  datasets: [{ label: 'Health Score', data: (chartRes.failingCompanies || []).map((c) => c.healthScore), backgroundColor: '#EF4444' }],
                }}
                options={{ responsive: true, maintainAspectRatio: false }}
              />
            </div>
          </div>
          <div className="bg-surface p-4 rounded-xl border border-border overflow-y-auto max-h-[260px] custom-scrollbar">
            <h3 className="text-sm font-semibold text-textMain mb-2">Validation Drops Breakdown</h3>
            <ul className="space-y-2 text-sm text-textMuted">
              {drops.length ? drops.map(([reason, count]) => (
                <li key={reason} className="flex justify-between border-b border-border pb-1 gap-2">
                  <span className="truncate">{reason}</span>
                  <span className="font-bold text-textMain">{count}</span>
                </li>
              )) : <li>No validation drops in last run</li>}
            </ul>
          </div>
        </div>
      )}

      <div className="bg-surface rounded-xl border border-border overflow-x-auto">
        <div className="px-6 py-4 border-b border-border bg-surfaceHover">
          <h3 className="font-semibold text-textMain">Company Scraper Health</h3>
        </div>
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-surfaceHover/50 text-xs uppercase text-textMuted">
            <tr>
              <th className="px-6 py-3 text-left">Company</th>
              <th className="px-6 py-3 text-left">Health Score</th>
              <th className="px-6 py-3 text-left">ATS / Parser Version</th>
              <th className="px-6 py-3 text-left">Success %</th>
              <th className="px-6 py-3 text-left">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {companies.map((c) => {
              const badge = c.healthScore < 50 ? 'bg-error/10 text-error' : c.healthScore < 80 ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success';
              const version = c.runHistory?.[0]?.parserVersion || 'N/A';
              return (
                <tr key={c._id} className="hover:bg-surfaceHover/50">
                  <td className="px-6 py-4 font-medium text-textMain">{c.name}</td>
                  <td className="px-6 py-4"><span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${badge}`}>{Math.round(c.healthScore || 0)}</span></td>
                  <td className="px-6 py-4 text-textMuted">
                    {c.scraperConfig?.ats || 'Custom'}
                    <div className="text-xs opacity-70">v{version}</div>
                  </td>
                  <td className="px-6 py-4 text-textMuted">{c.successPercent ? c.successPercent.toFixed(1) : 0}%</td>
                  <td className="px-6 py-4">
                    <button type="button" onClick={() => runTest(c)} className="text-primary bg-primary/10 hover:bg-primary hover:text-white px-3 py-1 rounded text-xs font-medium">Test</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/70" onClick={() => setModal((m) => ({ ...m, open: false }))} />
          <div className="relative bg-surface border border-border rounded-xl shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex justify-between items-center">
              <h3 className="text-lg font-bold text-textMain">{modal.title}</h3>
              <button type="button" onClick={() => setModal((m) => ({ ...m, open: false }))} className="text-textMuted hover:text-textMain text-xl">&times;</button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 bg-background">
              {modal.loading ? (
                <div className="text-center py-10 text-textMuted text-sm"><i className="fa-solid fa-spinner fa-spin mr-2" />Running live scrape test...</div>
              ) : (
                <pre className="whitespace-pre-wrap text-xs text-textMain font-mono">{modal.result}</pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
