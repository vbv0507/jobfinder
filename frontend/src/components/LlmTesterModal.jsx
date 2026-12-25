import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

function getProviderIcon(id = '') {
  if (id.includes('gemini')) return 'fab fa-google text-blue-400';
  if (id.includes('groq')) return 'fas fa-bolt text-orange-400';
  if (id.includes('cerebras')) return 'fas fa-microchip text-rose-400';
  if (id.includes('openrouter')) return 'fas fa-network-wired text-purple-400';
  if (id.includes('deepseek')) return 'fas fa-compass text-cyan-400';
  if (id.includes('zai')) return 'fas fa-cube text-emerald-400';
  if (id.includes('litellm')) return 'fas fa-server text-teal-400';
  return 'fas fa-brain text-indigo-400';
}

function getStatusBadge(item) {
  if (!item.configured) return { text: 'Not Configured', cls: 'bg-gray-800 text-gray-400 border-gray-700' };
  if (item.status === 'healthy') return { text: 'Active & Credits Available', cls: 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40' };
  if (item.status === 'quota_exceeded') return { text: 'Quota Exhausted / Rate Limit', cls: 'bg-rose-950/70 text-rose-300 border-rose-500/40' };
  if (item.status === 'invalid_key') return { text: 'Invalid Key / 401', cls: 'bg-amber-950/70 text-amber-300 border-amber-500/40' };
  if (item.status) return { text: `Unavailable (${item.status})`, cls: 'bg-red-950/70 text-red-300 border-red-500/40' };
  return { text: 'Ready', cls: 'bg-gray-700 text-gray-300 border-gray-600' };
}

export default function LlmTesterModal({ open, initialProviderId = null, onClose }) {
  const [prompt, setPrompt] = useState("Hello! Reply with 'OK - Connected' and confirm your status.");
  const [items, setItems] = useState([]);
  const [pinging, setPinging] = useState(false);
  const [pingingId, setPingingId] = useState(null);
  const [lastTested, setLastTested] = useState('Not tested yet');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    apiFetch('/api/system/llm/providers')
      .then((res) => {
        if (res?.success && Array.isArray(res.providers)) {
          setItems(res.providers);
          if (initialProviderId) pingOne(initialProviderId);
        }
      })
      .catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialProviderId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function pingAll() {
    setPinging(true);
    setError('');
    try {
      const res = await apiFetch('/api/system/llm/ping', {
        method: 'POST',
        body: { provider: 'all', prompt },
      });
      if (res?.success && Array.isArray(res.results)) {
        setItems(res.results);
        setLastTested(`Last tested: ${new Date().toLocaleTimeString()}`);
      } else {
        setError(res?.error || 'Failed to ping LLM engines.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPinging(false);
    }
  }

  async function pingOne(id) {
    setPingingId(id);
    setError('');
    try {
      const res = await apiFetch('/api/system/llm/ping', {
        method: 'POST',
        body: { provider: id, prompt },
      });
      if (res?.success && res.results?.[0]) {
        const result = res.results[0];
        setItems((prev) => prev.map((item) => (item.id === id ? result : item)));
        setLastTested(`Last tested: ${new Date().toLocaleTimeString()}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPingingId(null);
    }
  }

  const configured = items.filter((i) => i.configured).length;
  const healthy = items.filter((i) => i.status === 'healthy').length;
  const exhausted = items.filter((i) => i.status === 'quota_exceeded' || i.status === 'invalid_key').length;
  const fastest = items.reduce((min, i) => (i.status === 'healthy' && i.latencyMs > 0 && i.latencyMs < min ? i.latencyMs : min), Infinity);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-gray-950/80 backdrop-blur-sm" onClick={onClose} />
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-gray-900 border border-gray-800 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-500 flex items-center justify-center text-white">
                <i className="fas fa-brain text-lg" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  LLM API Health & Credit Tester
                  {pinging && <span className="text-xs px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 animate-pulse">Pinging...</span>}
                </h2>
                <p className="text-xs text-gray-400">Ping AI models live to check connection, speed & API credits</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-gray-400 hover:text-white p-2 rounded-lg hover:bg-gray-800">
              <i className="fas fa-times text-lg" />
            </button>
          </div>

          <div className="p-6 border-b border-gray-800 shrink-0 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && pingAll()}
                className="flex-1 bg-gray-800/80 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                disabled={pinging}
                onClick={pingAll}
                className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-medium px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <i className={`fas ${pinging ? 'fa-spinner fa-spin' : 'fa-satellite-dish'}`} />
                {pinging ? 'Pinging...' : 'Ping All LLMs'}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-gray-800/60 border border-gray-700/50 rounded-lg p-2.5 flex justify-between">
                <span className="text-gray-400">Configured</span>
                <span className="font-bold text-white">{configured}</span>
              </div>
              <div className="bg-gray-800/60 border border-gray-700/50 rounded-lg p-2.5 flex justify-between">
                <span className="text-green-400">Credits Ready</span>
                <span className="font-bold text-green-400">{healthy}</span>
              </div>
              <div className="bg-gray-800/60 border border-gray-700/50 rounded-lg p-2.5 flex justify-between">
                <span className="text-red-400">Quota / Out</span>
                <span className="font-bold text-red-400">{exhausted}</span>
              </div>
              <div className="bg-gray-800/60 border border-gray-700/50 rounded-lg p-2.5 flex justify-between">
                <span className="text-gray-400">Fastest</span>
                <span className="font-bold text-indigo-300">{fastest !== Infinity ? `${fastest}ms` : '-'}</span>
              </div>
            </div>
            {error && <p className="text-xs text-error">{error}</p>}
          </div>

          <div className="p-6 overflow-y-auto flex-1 space-y-3 custom-scrollbar">
            {items.length === 0 ? (
              <div className="text-center py-10 text-gray-500 text-sm">Loading LLM providers...</div>
            ) : (
              items.map((r) => {
                const badge = getStatusBadge(r);
                const busy = pinging || pingingId === r.id;
                return (
                  <div key={r.id} className={`bg-gray-800/40 border border-gray-700/60 rounded-xl p-4 ${busy ? 'opacity-70 animate-pulse' : ''}`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gray-800 border border-gray-700 flex items-center justify-center shrink-0">
                          <i className={getProviderIcon(r.id)} />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-bold text-white">{r.name}</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-gray-800 text-gray-300 font-mono border border-gray-700">
                              {r.model || 'default'}
                            </span>
                            {r.category && <span className="text-[10px] text-gray-500">{r.category}</span>}
                          </div>
                          <p className="text-xs text-gray-400 mt-0.5">
                            {r.message || (r.configured ? 'Configured and ready to ping' : 'API Key not configured')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {r.configured && r.latencyMs > 0 && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-gray-700 text-gray-300">
                            {r.latencyMs}ms
                          </span>
                        )}
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${badge.cls}`}>{badge.text}</span>
                        {r.configured && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => pingOne(r.id)}
                            className="px-2.5 py-1 bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded-lg text-xs"
                          >
                            <i className="fas fa-play text-[10px]" />
                          </button>
                        )}
                      </div>
                    </div>
                    {r.reply && (
                      <div className="mt-3 pt-2.5 border-t border-gray-800 text-xs">
                        <div className="p-2.5 rounded-lg bg-gray-950/60 border border-gray-800 text-gray-300 font-mono text-[11px] whitespace-pre-wrap break-words">
                          "{r.reply}"
                        </div>
                      </div>
                    )}
                    {r.error && (
                      <div className="mt-3 pt-2.5 border-t border-rose-900/30 text-xs">
                        <div className="p-2.5 rounded-lg bg-rose-950/30 border border-rose-800/40 text-rose-300 font-mono text-[11px] break-words">
                          {r.error}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="px-6 py-3.5 bg-gray-900 border-t border-gray-800 shrink-0 flex items-center justify-between text-xs text-gray-400">
            <span>{lastTested}</span>
            <button type="button" onClick={onClose} className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
