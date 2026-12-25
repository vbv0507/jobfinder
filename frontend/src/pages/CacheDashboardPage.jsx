import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { createAppSocket } from '../lib/socket';

export default function CacheDashboardPage() {
  const { getToken } = useAuth();
  const [cache, setCache] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const socket = createAppSocket(getToken);
    socket.on('dashboard:init', (p) => p.cache && setCache(p.cache));
    socket.on('cache:init', (c) => c && setCache(c));
    socket.on('cache:update', (c) => c && setCache(c));
    socket.emit('dashboard:refresh');

    apiFetch('/api/system/cache-metrics')
      .then((res) => res?.metrics && setCache((prev) => prev || res.metrics))
      .catch(() => {});

    return () => socket.disconnect();
  }, [getToken]);

  async function clearCache() {
    if (!window.confirm('Clear the global pipeline cache? This forces all companies to be scraped on the next run.')) return;
    setClearing(true);
    setMessage('');
    try {
      const res = await apiFetch('/api/system/cache/clear', { method: 'POST' });
      setMessage(res?.message || 'Cache cleared.');
    } catch (err) {
      setMessage(`Error: ${err.message}`);
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">Smart Cache Layer</h1>
          <p className="text-textMuted text-sm">Monitor TTL efficiency, cache hit ratios, and clear the 12-hour company cache.</p>
          {message && <p className={`text-xs mt-2 ${message.startsWith('Error') ? 'text-error' : 'text-success'}`}>{message}</p>}
        </div>
        <button type="button" disabled={clearing} onClick={clearCache} className="px-4 py-2 bg-error/10 hover:bg-error/20 border border-error/20 text-error rounded-md text-sm font-medium disabled:opacity-50 self-start">
          <i className={`fa-solid ${clearing ? 'fa-spinner fa-spin' : 'fa-trash'} mr-2`} />
          {clearing ? 'Clearing...' : 'Clear Global Cache'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Cache Hit Ratio</h3>
          <p className="text-3xl font-bold text-success">{cache ? `${cache.hitRate || 0}%` : '--%'}</p>
          <p className="text-xs text-textMuted mt-1">Based on global cache bounds</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Global TTL</h3>
          <p className="text-3xl font-bold text-textMain">{cache?.ttl || '12 Hours'}</p>
          <p className="text-xs text-textMuted mt-1">Expiration window</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Companies Cached</h3>
          <p className="text-3xl font-bold text-primary">{cache?.cachedCompanies ?? '--'}</p>
          <p className="text-xs text-textMuted mt-1">Total out of {cache?.totalCompanies ?? '--'}</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Time Saved</h3>
          <p className="text-3xl font-bold text-success">{cache ? `${((cache.cacheSavings || 0) / 1000).toFixed(1)}s` : '--'}</p>
          <p className="text-xs text-textMuted mt-1">Estimated compute saved</p>
        </div>
      </div>
    </div>
  );
}
