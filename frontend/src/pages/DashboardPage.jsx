import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { createAppSocket } from '../lib/socket';
import { formatIST } from '../lib/format';
import MetricCard from '../components/MetricCard';
import ChartCanvas from '../components/ChartCanvas';

function humanize(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/Ms$/, ' ms');
}

function HistoricalSummary({ snapshot }) {
  if (!snapshot) return null;
  const statuses = snapshot.statusCounts || {};
  const totals = snapshot.totals || {};
  const archived = snapshot.archivedJobMetrics || {};
  const overview = [
    ['Run records', snapshot.sourceLogCount],
    ['Successful runs', statuses.successRuns],
    ['Partial-success runs', statuses.partialSuccessRuns],
    ['Failed runs', statuses.failedRuns],
    ['Jobs scraped', totals.jobsScraped],
    ['AI evaluations', totals.aiEvaluations],
    ['Jobs matched', totals.jobsMatched],
    ['Archived AI rejections', archived.aiRejectedCount],
  ];

  const detailEntries = [];
  for (const [group, obj] of [
    ['Run statuses', statuses],
    ['Totals', totals],
    ['Averages', snapshot.averages || {}],
    ['Average sample counts', snapshot.averageCounts || {}],
    ['Archived job totals', archived],
    ['Last archived run', snapshot.latestRunMetrics || {}],
  ]) {
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        detailEntries.push([`${group}: ${humanize(k)}`, v]);
      }
    }
  }
  for (const [reason, count] of Object.entries(snapshot.validationDropsByReason || {})) {
    if (typeof count === 'number' && Number.isFinite(count)) {
      detailEntries.push([`Validation drops: ${reason}`, count]);
    }
  }

  return (
    <div className="mb-8 bg-surface border border-border rounded-xl shadow-sm p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-textMain">Historical Scraper Metrics</h2>
          <p className="text-xs text-textMuted mt-1">Numeric summary of runs before detailed logs were archived.</p>
        </div>
        <span className="text-xs text-textMuted">
          {snapshot.snapshotAt ? `Snapshot: ${formatIST(snapshot.snapshotAt)}` : 'Historical snapshot'}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
        {overview.filter(([, v]) => typeof v === 'number').map(([label, value]) => (
          <div key={label} className="bg-background border border-border rounded-lg p-3">
            <p className="text-xs text-textMuted">{label}</p>
            <p className="text-lg font-semibold text-textMain mt-1">{value.toLocaleString('en-US')}</p>
          </div>
        ))}
      </div>
      <details className="border-t border-border pt-3">
        <summary className="text-sm text-primary cursor-pointer">Show all archived numeric metrics</summary>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-4">
          {detailEntries.map(([label, value]) => (
            <div key={label} className="bg-background border border-border rounded-lg p-3">
              <p className="text-xs text-textMuted capitalize">{label}</p>
              <p className="text-lg font-semibold text-textMain mt-1">{value.toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

export default function DashboardPage() {
  const { user, isAdmin, isSuperAdmin, getToken } = useAuth();
  const socketRef = useRef(null);
  const [payload, setPayload] = useState({ metrics: {}, stats: {}, pipeline: {}, charts: {}, cache: null, scheduler: null, historicalSearchMetrics: null });
  const [viewerStats, setViewerStats] = useState(null);
  const [funnel, setFunnel] = useState({ company: 'Waiting...', data: null });
  const [socketState, setSocketState] = useState('Connecting');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (isSuperAdmin) {
      apiFetch('/admin/api/viewer-stats')
        .then((res) => setViewerStats(res))
        .catch(() => setViewerStats(null));
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    const socket = createAppSocket(getToken);
    socketRef.current = socket;

    const merge = (next) => {
      setPayload((prev) => ({
        ...prev,
        ...(next || {}),
        metrics: next?.metrics || prev.metrics,
        stats: next?.stats || prev.stats,
        pipeline: next?.pipeline || prev.pipeline,
        charts: next?.charts || prev.charts,
        cache: next?.cache ?? prev.cache,
        scheduler: next?.scheduler ?? prev.scheduler,
        historicalSearchMetrics: Object.prototype.hasOwnProperty.call(next || {}, 'historicalSearchMetrics')
          ? next.historicalSearchMetrics
          : prev.historicalSearchMetrics,
      }));
    };

    socket.on('connect', () => {
      setSocketState('Connected');
      socket.emit('dashboard:refresh');
    });
    socket.on('disconnect', () => setSocketState('Disconnected'));
    socket.on('connect_error', () => setSocketState('Reconnecting'));
    socket.on('dashboard:init', merge);
    socket.on('dashboard:update', merge);
    socket.on('pipeline:init', (pipeline) => merge({ pipeline }));
    socket.on('pipeline:update', (data) => merge(data?.pipeline ? data : { pipeline: data }));
    socket.on('pipeline:started', () => setPayload((p) => ({ ...p, pipeline: { ...p.pipeline, running: true } })));
    socket.on('pipeline:finished', () => setPayload((p) => ({ ...p, pipeline: { ...p.pipeline, running: false } })));
    socket.on('pipeline:stopped', () => setPayload((p) => ({ ...p, pipeline: { ...p.pipeline, running: false } })));
    socket.on('pipeline:error', (err) => {
      setStatusMsg(err?.message || String(err || 'Pipeline error'));
      setPayload((p) => ({ ...p, pipeline: { ...p.pipeline, running: false } }));
    });
    socket.on('analytics:update', (data) => merge({ metrics: data.metrics, charts: data.charts, historicalSearchMetrics: data.historicalSearchMetrics }));
    socket.on('validation_funnel_update', (data) => setFunnel({ company: data.company, data: data.funnel }));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getToken]);

  const { metrics, stats, pipeline, charts, cache, scheduler, historicalSearchMetrics } = payload;
  const running = Boolean(pipeline?.running);
  const totalScraped = metrics['Actually Scraped'] || 0;
  const successful = metrics['Successful Companies'] || 0;
  const healthScore = totalScraped > 0 ? Math.round((successful / totalScraped) * 100) : null;
  const newJobsToday = running ? pipeline.newJobs ?? metrics['New Jobs Today'] ?? 0 : stats.newJobsToday ?? metrics['New Jobs Today'] ?? 0;

  const startPipeline = (force) => {
    setStatusMsg('');
    socketRef.current?.emit('pipeline:start', force);
  };
  const stopPipeline = () => socketRef.current?.emit('pipeline:stop');

  const sdeData = {
    labels: (charts.sdeMarketDistribution || []).map((d) => d._id),
    datasets: [{ data: (charts.sdeMarketDistribution || []).map((d) => d.count || 0), backgroundColor: ['#8b5cf6', '#f59e0b', '#64748b'], borderWidth: 2, borderColor: 'rgba(30,41,59,0.8)' }],
  };
  const matchData = {
    labels: (charts.userMatchDistribution || []).map((d) => d._id),
    datasets: [{ data: (charts.userMatchDistribution || []).map((d) => d.count || 0), backgroundColor: ['#22c55e', '#3b82f6', '#06b6d4'], borderWidth: 2, borderColor: 'rgba(30,41,59,0.8)' }],
  };
  const runtimeData = {
    labels: (charts.dailyTrend || []).map((i) => i._id),
    datasets: [{ label: 'Jobs Found', data: (charts.dailyTrend || []).map((i) => i.jobsFound || 0), borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.1)', fill: true, tension: 0.4 }],
  };
  const cacheData = {
    labels: ['Live'],
    datasets: [
      { label: 'Cached', data: [metrics['Cached Companies'] || 0], backgroundColor: '#f59e0b' },
      { label: 'Scraped', data: [metrics['Actually Scraped'] || 0], backgroundColor: '#3b82f6' },
    ],
  };
  const funnelData = funnel.data
    ? {
        labels: ['Parsed', 'Valid (Pre-AI)', 'AI Rejected', 'AI Matched'],
        datasets: [{ label: 'Jobs', data: [funnel.data.parsed || 0, funnel.data.passed || 0, funnel.data.aiRejected || 0, funnel.data.matched || 0], backgroundColor: ['#64748b', '#3b82f6', '#ef4444', '#22c55e'] }],
      }
    : {
        labels: ['Parsed', 'Passed', 'Matched'],
        datasets: [{ label: 'Jobs', data: [0, 0, 0], backgroundColor: ['#94a3b8', '#3b82f6', '#22c55e'] }],
      };

  const doughnutOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', boxWidth: 12, padding: 12 } } } };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-textMain">Welcome back, {user?.fullName || user?.email || 'User'}</h1>
          <p className="text-textMuted">Here&apos;s a detailed overview of the RoleNova ATS Pipeline and Engine health.</p>
          <p className="text-xs text-textMuted">Live stream: <span className={socketState === 'Connected' ? 'text-success' : 'text-warning'}>{socketState}</span></p>
          {statusMsg && <p className="text-xs text-error">{statusMsg}</p>}
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={running} onClick={() => startPipeline(false)} className="px-4 py-2 bg-primary hover:bg-primaryHover text-white rounded-md text-sm font-medium disabled:opacity-50">
              <i className={`fa-solid ${running ? 'fa-spinner fa-spin' : 'fa-play'} mr-2`} />
              {running ? 'Running...' : `Run Pipeline ${isSuperAdmin ? '(Unlimited)' : '(1/Day)'}`}
            </button>
            <button type="button" disabled={running} onClick={() => startPipeline(true)} className="px-4 py-2 bg-surface hover:bg-surfaceHover border border-border text-textMain rounded-md text-sm font-medium disabled:opacity-50">
              <i className="fa-solid fa-bolt mr-2" /> Force Refresh
            </button>
            <button type="button" disabled={!running} onClick={stopPipeline} className="px-4 py-2 bg-error/10 hover:bg-error/20 border border-error/20 text-error rounded-md text-sm font-medium disabled:opacity-50">
              <i className="fa-solid fa-stop mr-2" /> Stop
            </button>
          </div>
        )}
      </div>

      {isSuperAdmin && viewerStats && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-textMain">User Access Overview</h2>
            <Link to="/admin/users" className="text-sm font-medium text-primary hover:text-primaryHover flex items-center gap-2">
              Manage Users <i className="fa-solid fa-arrow-right" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div className="bg-surface border border-border rounded-xl p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary"><i className="fa-solid fa-users" /></div>
              <div>
                <p className="text-xs text-textMuted uppercase tracking-wider mb-1">Total Viewers</p>
                <p className="text-2xl font-bold text-textMain">{viewerStats.total}</p>
              </div>
            </div>
            <div className="bg-surface border border-warning/30 rounded-xl p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-warning/10 flex items-center justify-center text-warning"><i className="fa-solid fa-user-clock" /></div>
              <div>
                <p className="text-xs text-warning/80 uppercase tracking-wider mb-1">Pending Requests</p>
                <p className="text-2xl font-bold text-textMain">{viewerStats.requested}</p>
              </div>
            </div>
            <div className="bg-surface border border-success/30 rounded-xl p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-success/10 flex items-center justify-center text-success"><i className="fa-solid fa-user-check" /></div>
              <div>
                <p className="text-xs text-success/80 uppercase tracking-wider mb-1">Granted Access</p>
                <p className="text-2xl font-bold text-textMain">{viewerStats.granted?.length || 0}</p>
              </div>
            </div>
          </div>
          {viewerStats.granted?.length > 0 && (
            <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-3 border-b border-border bg-background/50">
                <h3 className="text-xs font-semibold text-textMuted uppercase tracking-wider">Active Extended Viewers</h3>
              </div>
              <div className="divide-y divide-border">
                {viewerStats.granted.map((viewer) => (
                  <div key={viewer._id || viewer.email} className="px-5 py-3 flex items-center justify-between hover:bg-background/30">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-sm font-bold">
                        {(viewer.fullName || viewer.email || 'U').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-textMain">{viewer.fullName || viewer.email}</p>
                        <p className="text-xs text-textMuted">{viewer.email}</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-success/10 text-success text-xs font-medium border border-success/20">
                      <i className="fa-solid fa-check" /> Access Active
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold text-textMain mb-4">Scheduler Status</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4">
          <MetricCard title="Status" value={scheduler?.status || 'Idle'} icon="fa-clock" color="text-primary" />
          <MetricCard title="Trigger Source" value={scheduler?.triggerSource || 'Scheduler'} icon="fa-bolt" color="text-warning" />
          <MetricCard title="Next Scheduled Run" value={formatIST(scheduler?.nextScheduledRun)} icon="fa-calendar-plus" color="text-[#8b5cf6]" />
          <MetricCard title="Last Scheduled Run" value={formatIST(scheduler?.lastScheduledRun)} icon="fa-calendar-check" color="text-success" />
          <MetricCard title="Last Successful" value={formatIST(scheduler?.lastSuccessfulRun)} icon="fa-check-circle" color="text-success" />
          <MetricCard title="Last Failed" value={formatIST(scheduler?.lastFailedRun)} icon="fa-times-circle" color="text-error" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-textMuted">Platform Health Score</h3>
            <div className="w-8 h-8 rounded-full bg-success/10 flex items-center justify-center text-success">
              <i className="fa-solid fa-heart-pulse" />
            </div>
          </div>
          <div className="flex items-end justify-between">
            <div>
              <p className="text-3xl font-bold text-textMain">{healthScore === null ? 'N/A' : `${healthScore}%`}</p>
              <p className="text-xs text-textMuted mt-1">Based on recent pipeline run</p>
            </div>
            <span className="text-xs font-medium text-success">
              {healthScore === null ? 'No data' : healthScore >= 90 ? 'Healthy' : healthScore >= 70 ? 'Degraded' : 'Critical'}
            </span>
          </div>
        </div>
      </div>

      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-textMain flex items-center gap-2">
              <i className="fa-solid fa-database text-primary" /> All-Time Scraped & SDE Market Intelligence
            </h2>
            <p className="text-xs text-textMuted mt-0.5">
              {stats.lifetimeHistoryComplete
                ? `Includes the verified historical job snapshot${stats.lifetimeSnapshotAt ? ` from ${formatIST(stats.lifetimeSnapshotAt)}` : ''}.`
                : 'Historical job totals are incomplete until the verified baseline is available.'}
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 self-start">
            Lifetime DB Aggregate
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4 mb-6">
          <MetricCard title="Total Jobs Scraped" value={stats.totalScrapedLifetime !== undefined ? Number(stats.totalScrapedLifetime).toLocaleString() : '--'} icon="fa-globe" color="text-primary" />
          <MetricCard title="Matched to Profile" value={stats.totalMatchedToUser !== undefined ? Number(stats.totalMatchedToUser).toLocaleString() : '--'} icon="fa-user-check" color="text-success" />
          <MetricCard title="SDE Fresher / 0 Exp" value={stats.totalSdeFresher !== undefined ? Number(stats.totalSdeFresher).toLocaleString() : '--'} icon="fa-graduation-cap" color="text-[#8b5cf6]" />
          <MetricCard title="SDE Experienced (2+y)" value={stats.totalSdeExp !== undefined ? Number(stats.totalSdeExp).toLocaleString() : '--'} icon="fa-user-tie" color="text-warning" />
          <MetricCard title="Non-SDE / Other Roles" value={stats.totalNonSde !== undefined ? Number(stats.totalNonSde).toLocaleString() : '--'} icon="fa-briefcase" color="text-textMuted" />
          <MetricCard title="Profile Match Rate" value={stats.userMatchRate == null ? 'N/A' : `${stats.userMatchRate}%`} icon="fa-percent" color="text-success" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-textMain mb-4 flex items-center gap-2">
              <i className="fa-solid fa-chart-pie text-primary" /> SDE vs Non-SDE Market Breakdown
            </h3>
            <div className="h-60 relative"><ChartCanvas type="doughnut" data={sdeData} options={doughnutOpts} /></div>
          </div>
          <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-textMain flex items-center gap-2">
                <i className="fa-solid fa-user-gear text-success" /> Your Profile Matched Roles
              </h3>
              <span className="text-xs text-textMuted">{Number(stats.totalMatchedToUser || 0).toLocaleString()} Matched Jobs</span>
            </div>
            <div className="h-60 relative"><ChartCanvas type="doughnut" data={matchData} options={doughnutOpts} /></div>
          </div>
        </div>
      </div>

      <HistoricalSummary snapshot={historicalSearchMetrics} />

      <div>
        <h2 className="text-lg font-semibold text-textMain mb-4">Daily Digest & Verification Status</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <MetricCard title="Today's ATS Matches" value={stats.atsMatchesToday || 0} icon="fa-file-lines" color="text-primary" />
          <MetricCard title="Today's Telegram Matches" value={stats.telegramMatchesToday || 0} icon="fa-paper-plane" color="text-primary" />
          <MetricCard title="Verified by Gemini" value={stats.verifiedGemini || 0} icon="fa-brain" color="text-[#8b5cf6]" />
          <MetricCard title="Verified by Groq" value={stats.verifiedGroq || 0} icon="fa-bolt" color="text-[#8b5cf6]" />
          <MetricCard title="Pending Local Verification" value={stats.pendingLocal || 0} icon="fa-clock" color="text-warning" />
          <MetricCard title="Daily Digest Sent" value={stats.dailyDigestSent ? `Yes (${formatIST(stats.dailyDigestSentTime)})` : 'No'} icon="fa-envelope-circle-check" color="text-success" />
          <MetricCard title="Next Digest Time" value="20:00:00 IST" icon="fa-calendar-alt" color="text-primary" />
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold text-textMain mb-4">Pipeline Execution Metrics</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
          <MetricCard title="Companies Monitored" value={running ? `${pipeline.companyIndex || 0} / ${pipeline.totalCompanies || 0}` : pipeline.totalCompanies || metrics['Actually Scraped'] || 0} icon="fa-building" color="text-primary" />
          <MetricCard title="Active Jobs Scanned" value={running ? pipeline.jobsFound || 0 : metrics['Raw Jobs'] || 0} badge={`+${newJobsToday} New Today`} icon="fa-briefcase" color="text-success" />
          <MetricCard title="Matched Jobs" value={running ? pipeline.matchedJobs || 0 : metrics['Matched Jobs'] || 0} icon="fa-check-double" color="text-success" />
          <MetricCard title="AI Evaluated" value={metrics['AI Evaluations'] || 0} icon="fa-microchip" color="text-[#8b5cf6]" />
          <MetricCard title="Healthy Companies" value={metrics['Successful Companies'] || 0} icon="fa-check-circle" color="text-success" />
          <MetricCard title="Failed Companies" value={metrics['Failed Companies'] || 0} icon="fa-times-circle" color="text-error" />
          <MetricCard title="Parser Errors" value={metrics['Parser Failures'] || 0} icon="fa-code" color="text-warning" />
          <MetricCard title="ATS Changed" value={metrics['ATS Changed'] || 0} icon="fa-random" color="text-warning" />
          <MetricCard title="Average Runtime" value={running ? `${((pipeline.elapsedTime || 0) / 1000).toFixed(1)}s` : Number.isFinite(metrics['Average Runtime']) ? `${(metrics['Average Runtime'] / 1000).toFixed(1)}s` : 'N/A'} icon="fa-clock" color="text-primary" />
          <MetricCard title="Cached Companies" value={cache?.cachedCompanies ?? metrics['Cached Companies'] ?? 0} icon="fa-database" color="text-warning" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-medium text-textMain mb-4">Pipeline Runtime History</h3>
          <div className="h-64"><ChartCanvas type="line" data={runtimeData} options={{ responsive: true, maintainAspectRatio: false }} /></div>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
          <h3 className="text-sm font-medium text-textMain mb-4">Cache Hit Rate vs Scraped</h3>
          <div className="h-64"><ChartCanvas type="bar" data={cacheData} options={{ responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } }} /></div>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-medium text-textMain">Live Validation Funnel</h3>
            <span className="text-xs font-semibold text-primary px-2 py-1 bg-primary/10 rounded">{funnel.company}</span>
          </div>
          <div className="h-64"><ChartCanvas type="bar" data={funnelData} options={{ indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }} /></div>
        </div>
      </div>
    </div>
  );
}
