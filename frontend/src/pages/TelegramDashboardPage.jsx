import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { createAppSocket } from '../lib/socket';

export default function TelegramDashboardPage() {
  const { getToken } = useAuth();
  const [data, setData] = useState({});
  const [sync, setSync] = useState({ badge: 'Waiting', status: '—', scanned: '—', jobs: '—', matched: '—', time: '—', progressLabel: '' });
  const [feed, setFeed] = useState([]);

  useEffect(() => {
    const socket = createAppSocket(getToken);
    const pushFeed = (msg) => setFeed((prev) => [msg, ...prev].slice(0, 100));

    const applyTelegram = (tg) => {
      if (!tg) return;
      setData(tg);
      if (tg.syncCompleted && tg.lastSyncSummary) {
        const s = tg.lastSyncSummary;
        setSync({
          badge: 'Complete',
          status: 'Done',
          scanned: s.totalScanned ?? 0,
          jobs: s.totalJobsExtracted ?? 0,
          matched: s.totalMatched ?? 0,
          time: `${new Date(s.completedAt || Date.now()).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
          progressLabel: '',
        });
      } else if (tg.lastSyncTime) {
        setSync((prev) => ({
          ...prev,
          badge: 'Complete',
          status: 'Done',
          time: `${new Date(tg.lastSyncTime).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
        }));
      }
    };

    socket.on('dashboard:init', (p) => applyTelegram(p.telegram));
    socket.on('telegram:init', applyTelegram);
    socket.on('telegram:update', applyTelegram);
    socket.on('telegram:feed:init', (items) => setFeed(Array.isArray(items) ? items.slice(0, 100) : []));
    socket.on('telegram:newEvent', pushFeed);
    socket.on('telegram:sync:start', (d) =>
      setSync((p) => ({ ...p, badge: 'Running', status: 'Starting...', progressLabel: `Syncing ${(d.channels || []).length} channel(s)...` }))
    );
    socket.on('telegram:sync:progress', (d) => {
      setSync((p) => ({
        ...p,
        badge: 'Running',
        status: `@${d.channel} (MsgID ${d.messageId || '...'})`,
        scanned: d.scanned || p.scanned,
        progressLabel: `Channel @${d.channel} — scanned ${d.scanned || 0} messages...`,
      }));
      if (d.jobs?.length) {
        pushFeed({ channel: d.channel, receivedAt: new Date(), messageId: d.messageId, text: `[Historical] ${d.jobs.length} job(s) extracted`, jobsFound: d.jobs.length, matchedJobs: 0, processedJobs: d.jobs, _fromSync: true });
      }
    });
    socket.on('telegram:sync:complete', (d) =>
      setSync({
        badge: 'Complete',
        status: 'Done',
        scanned: d.totalScanned ?? 0,
        jobs: d.totalJobsExtracted ?? 0,
        matched: d.totalMatched ?? 0,
        time: `${new Date(d.completedAt || Date.now()).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
        progressLabel: '',
      })
    );
    socket.on('telegram:newJob', (d) => {
      if (d.jobs?.length) {
        pushFeed({ channel: d.channel, receivedAt: new Date(), messageId: d.messageId, text: `[Sync Job] ${d.jobs.length} job(s)`, jobsFound: d.jobs.length, matchedJobs: 0, processedJobs: d.jobs, _fromSync: true });
      }
    });
    socket.on('logs:init', (logs) => {
      const telegramLogs = (logs || []).filter((log) => String(log.message || '').toLowerCase().includes('telegram'));
      telegramLogs.forEach((log) => pushFeed({ receivedAt: log.time, channel: 'Log', text: log.message }));
    });
    socket.on('logs:new', (log) => {
      if (String(log.message || '').toLowerCase().includes('telegram')) {
        pushFeed({ receivedAt: log.time, channel: 'Log', text: log.message });
      }
    });
    socket.emit('dashboard:refresh');

    return () => socket.disconnect();
  }, [getToken]);

  const badgeCls = sync.badge === 'Complete' ? 'bg-success/20 text-success' : sync.badge === 'Running' ? 'bg-primary/20 text-primary' : 'bg-surface border border-border text-textMuted';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">Telegram Monitoring</h1>
        <p className="text-textMuted text-sm">Live monitoring of connected channels and parsed job broadcasts.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Connection State</h3>
          <p className="text-3xl font-bold text-success">{data.connected === undefined ? '--' : data.connected ? 'Online' : 'Idle'}</p>
          <p className="text-xs text-textMuted mt-1">Socket stream active</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Messages Today</h3>
          <p className="text-3xl font-bold text-primary">{data.messagesToday ?? '--'}</p>
          <p className="text-xs text-textMuted mt-1">Today&apos;s volume</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Active Channels</h3>
          <p className="text-3xl font-bold text-textMain">{data.channels ? data.channels.length : '--'}</p>
          <p className="text-xs text-textMuted mt-1">Connected</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Jobs Today</h3>
          <p className="text-3xl font-bold text-textMain">{data.jobsToday !== undefined ? `${data.jobsToday} / ${data.matchedToday ?? 0}` : '--'}</p>
          <p className="text-xs text-textMuted mt-1">Parsed / Matched</p>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${sync.badge === 'Complete' ? 'bg-success' : sync.badge === 'Running' ? 'bg-primary animate-pulse' : 'bg-textMuted'}`} />
            <h2 className="font-semibold text-textMain">Historical Sync</h2>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-medium ${badgeCls}`}>{sync.badge}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
          <div><p className="text-xs text-textMuted mb-1">Status</p><p className="text-sm font-bold text-textMain">{sync.status}</p></div>
          <div><p className="text-xs text-textMuted mb-1">Scanned</p><p className="text-sm font-bold text-textMain">{sync.scanned}</p></div>
          <div><p className="text-xs text-textMuted mb-1">Jobs Found</p><p className="text-sm font-bold text-primary">{sync.jobs}</p></div>
          <div><p className="text-xs text-textMuted mb-1">Matched</p><p className="text-sm font-bold text-success">{sync.matched}</p></div>
          <div><p className="text-xs text-textMuted mb-1">Last Sync</p><p className="text-sm font-bold text-textMain">{sync.time}</p></div>
        </div>
        {sync.progressLabel && <p className="text-xs text-textMuted mt-4">{sync.progressLabel}</p>}
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden flex flex-col h-[500px]">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold text-textMain">Live Broadcast Feed</h2>
          <span className="text-xs text-textMuted bg-background px-2 py-1 rounded-full">{feed.length} message(s) visible</span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar space-y-4">
          {feed.length === 0 ? (
            <p className="text-textMuted text-sm">Waiting for Telegram activity...</p>
          ) : (
            feed.map((msg, i) => (
              <div key={i} className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary shrink-0">
                  <i className="fa-brands fa-telegram-plane" />
                </div>
                <div className="bg-background border border-border rounded-2xl rounded-tl-none p-4 max-w-2xl w-full">
                  <div className="flex items-center gap-2 mb-2 flex-wrap text-xs">
                    <span className={`px-2 py-0.5 rounded-full font-medium ${msg._fromSync ? 'bg-primary/10 text-primary' : 'bg-success/10 text-success'}`}>
                      {msg._fromSync ? 'Historical' : 'Live'}
                    </span>
                    <span className="text-textMuted">{new Date(msg.receivedAt || Date.now()).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</span>
                    <span className="text-textMuted">• {msg.channel || 'Telegram'}</span>
                    {msg.messageId && <span className="text-textMuted">• MsgID: {msg.messageId}</span>}
                  </div>
                  <p className="text-sm text-textMain whitespace-pre-wrap break-words">{msg.text || ''}</p>
                  {msg.jobsFound !== undefined && (
                    <p className="text-xs text-textMuted mt-2">Jobs: {msg.jobsFound || 0} — Matches: {msg.matchedJobs || 0}</p>
                  )}
                  {msg.processedJobs?.map((job, ji) => (
                    <div key={ji} className="mt-3 bg-surface border border-border rounded-xl p-3 flex justify-between items-center gap-2">
                      <div>
                        <p className="text-sm font-semibold text-textMain">{job.role}</p>
                        <p className="text-xs text-textMuted">{job.company} • {job.location} • Score: {job.score}</p>
                      </div>
                      {job.applyLink && (
                        <a href={job.applyLink} target="_blank" rel="noopener noreferrer" className="text-xs bg-primary text-white px-3 py-1 rounded-lg">
                          Apply
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
