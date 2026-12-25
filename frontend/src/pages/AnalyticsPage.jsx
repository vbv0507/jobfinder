import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { createAppSocket } from '../lib/socket';
import ChartCanvas from '../components/ChartCanvas';

export default function AnalyticsPage() {
  const { getToken } = useAuth();
  const [data, setData] = useState({ charts: {}, aiMetrics: {}, stats: {} });

  useEffect(() => {
    const socket = createAppSocket(getToken);
    const apply = (next) => next && setData(next);
    socket.on('dashboard:init', (p) => apply(p.analytics || p));
    socket.on('analytics:init', apply);
    socket.on('analytics:update', apply);
    socket.emit('dashboard:refresh');
    return () => socket.disconnect();
  }, [getToken]);

  const charts = data.charts || {};
  const stats = data.stats || data.lifetime || {};
  const providers = data.aiMetrics?.providerStats || [];

  const doughnutOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', boxWidth: 12, padding: 12 } } } };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">Platform Analytics</h1>
        <p className="text-textMuted text-sm">Visualize job matching metrics and pipeline performance over time.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface border border-border rounded-xl shadow-sm p-6 lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-textMain flex items-center gap-2">
                <i className="fa-solid fa-database text-primary" /> All-Time Job Database &amp; SDE Intelligence
              </h3>
              <p className="text-xs text-textMuted mt-0.5">
                {stats.lifetimeHistoryComplete
                  ? `Includes the verified historical job snapshot${stats.lifetimeSnapshotAt ? ` from ${new Date(stats.lifetimeSnapshotAt).toLocaleString()}` : ''}.`
                  : 'Historical job totals are incomplete until the verified baseline is available.'}
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 self-start">Lifetime DB Stats</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-background border border-border rounded-lg p-3.5">
              <p className="text-xs text-textMuted uppercase mb-1">Total Scraped</p>
              <p className="text-2xl font-bold text-textMain">{stats.totalScrapedLifetime !== undefined ? Number(stats.totalScrapedLifetime).toLocaleString() : '--'}</p>
            </div>
            <div className="bg-background border border-border rounded-lg p-3.5">
              <p className="text-xs text-textMuted uppercase mb-1">Matched to You</p>
              <p className="text-2xl font-bold text-success">{stats.totalMatchedToUser !== undefined ? Number(stats.totalMatchedToUser).toLocaleString() : '--'}</p>
              <p className="text-xs text-success/80 mt-0.5">{stats.userMatchRate == null ? 'N/A rate' : `${stats.userMatchRate}% rate`}</p>
            </div>
            <div className="bg-background border border-border rounded-lg p-3.5">
              <p className="text-xs text-textMuted uppercase mb-1">SDE Fresher</p>
              <p className="text-2xl font-bold text-[#8b5cf6]">{stats.totalSdeFresher !== undefined ? Number(stats.totalSdeFresher).toLocaleString() : '--'}</p>
            </div>
            <div className="bg-background border border-border rounded-lg p-3.5">
              <p className="text-xs text-textMuted uppercase mb-1">SDE Experienced</p>
              <p className="text-2xl font-bold text-warning">{stats.totalSdeExp !== undefined ? Number(stats.totalSdeExp).toLocaleString() : '--'}</p>
            </div>
            <div className="bg-background border border-border rounded-lg p-3.5">
              <p className="text-xs text-textMuted uppercase mb-1">Non-SDE Roles</p>
              <p className="text-2xl font-bold text-textMuted">{stats.totalNonSde !== undefined ? Number(stats.totalNonSde).toLocaleString() : '--'}</p>
            </div>
            <div className="bg-background border border-border rounded-lg p-3.5">
              <p className="text-xs text-textMuted uppercase mb-1">In Raw Queue</p>
              <p className="text-2xl font-bold text-primary">{Number(stats.rawQueueCount ?? stats.rawJobsCount ?? 0).toLocaleString()}</p>
            </div>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          <h3 className="text-lg font-semibold text-textMain mb-4">SDE Market Distribution</h3>
          <div className="h-64"><ChartCanvas type="doughnut" options={doughnutOpts} data={{ labels: (charts.sdeMarketDistribution || []).map((i) => i._id), datasets: [{ data: (charts.sdeMarketDistribution || []).map((i) => i.count || 0), backgroundColor: ['#8b5cf6', '#f59e0b', '#64748b'], borderWidth: 2, borderColor: 'rgba(30,41,59,0.8)' }] }} /></div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          <h3 className="text-lg font-semibold text-textMain mb-4">Your Profile Matched Roles</h3>
          <div className="h-64"><ChartCanvas type="doughnut" options={doughnutOpts} data={{ labels: (charts.userMatchDistribution || []).map((i) => i._id), datasets: [{ data: (charts.userMatchDistribution || []).map((i) => i.count || 0), backgroundColor: ['#22c55e', '#3b82f6', '#06b6d4'], borderWidth: 2, borderColor: 'rgba(30,41,59,0.8)' }] }} /></div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6 lg:col-span-2">
          <h3 className="text-lg font-semibold text-textMain mb-4">Daily Pipeline Activity (Last 7 Days)</h3>
          <div className="h-72"><ChartCanvas type="line" options={{ responsive: true, maintainAspectRatio: false }} data={{ labels: (charts.dailyTrend || []).map((i) => i._id), datasets: [{ label: 'Jobs Found', data: (charts.dailyTrend || []).map((i) => i.jobsFound || 0), borderColor: '#3b82f6', tension: 0.35 }] }} /></div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          <h3 className="text-lg font-semibold text-textMain mb-4">Jobs by Company</h3>
          <div className="h-64"><ChartCanvas type="bar" options={{ responsive: true, maintainAspectRatio: false }} data={{ labels: (charts.companyDistribution || []).map((i) => i._id), datasets: [{ label: 'Matched Jobs', data: (charts.companyDistribution || []).map((i) => i.count || 0), backgroundColor: '#22c55e' }] }} /></div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6">
          <h3 className="text-lg font-semibold text-textMain mb-4">Match Score Distribution</h3>
          <div className="h-64"><ChartCanvas type="doughnut" options={{ responsive: true, maintainAspectRatio: false }} data={{ labels: (charts.scoreDistribution || []).map((i) => String(i._id)), datasets: [{ data: (charts.scoreDistribution || []).map((i) => i.count || 0), backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6', '#22c55e', '#a1a1aa'] }] }} /></div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6 lg:col-span-2">
          <h3 className="text-lg font-semibold text-textMain mb-4"><i className="fa-solid fa-microchip text-primary mr-2" />AI Provider Statistics</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
            {providers.length ? (
              providers.map((p, idx) => (
                <div key={idx} className="bg-background border border-border rounded-lg p-4">
                  <p className="text-xs text-textMuted uppercase">{p._id || 'unknown'}</p>
                  <p className="text-2xl font-bold text-textMain">{p.count || 0}</p>
                  <p className="text-xs text-textMuted">{Math.round(p.avgTime || 0)}ms avg</p>
                </div>
              ))
            ) : (
              <p className="text-textMuted text-sm">No AI provider data yet.</p>
            )}
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6 lg:col-span-2">
          <h3 className="text-lg font-semibold text-textMain mb-4">Jobs by Domain</h3>
          <div className="h-64"><ChartCanvas type="bar" options={{ responsive: true, maintainAspectRatio: false }} data={{ labels: (charts.domainDistribution || []).map((i) => i._id), datasets: [{ label: 'Jobs', data: (charts.domainDistribution || []).map((i) => i.count || 0), backgroundColor: '#3b82f6' }] }} /></div>
        </div>
      </div>
    </div>
  );
}
