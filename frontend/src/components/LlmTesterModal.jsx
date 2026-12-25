import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

function getProviderIcon(id = '') {
  if (id.includes('gemini')) return 'fab fa-google text-info';
  if (id.includes('groq')) return 'fas fa-bolt text-warning';
  if (id.includes('cerebras')) return 'fas fa-microchip text-error';
  if (id.includes('openrouter')) return 'fas fa-network-wired text-primary';
  if (id.includes('deepseek')) return 'fas fa-compass text-info';
  if (id.includes('zai')) return 'fas fa-cube text-success';
  if (id.includes('litellm')) return 'fas fa-server text-primary';
  return 'fas fa-brain text-primary';
}

function getStatusBadge(item) {
  if (!item.configured) return { text: 'Not Configured', cls: 'bg-surfaceHover text-textMuted border-border' };
  if (item.status === 'healthy') return { text: 'Active & Credits Available', cls: 'bg-[#eaf5ee] text-success border-border' };
  if (item.status === 'quota_exceeded') return { text: 'Quota Exhausted / Rate Limit', cls: 'bg-[#fbefef] text-error border-border' };
  if (item.status === 'invalid_key') return { text: 'Invalid Key / 401', cls: 'bg-[#fbf3e2] text-warning border-border' };
  if (item.status) return { text: `Unavailable (${item.status})`, cls: 'bg-[#fbefef] text-error border-border' };
  return { text: 'Ready', cls: 'bg-surfaceHover text-textMuted border-border' };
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
      <div className="fixed inset-0 bg-[#202a2570] backdrop-blur-[2px]" onClick={onClose} />
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-lg bg-surface border border-border overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-[#e9f2ec] text-primary flex items-center justify-center">
                <i className="fas fa-brain" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-textMain flex items-center gap-2">
                  LLM API Health &amp; Credit Tester
                  {pinging && <span className="text-xs px-2 py-0.5 rounded bg-[#e9f2ec] text-primary">Pinging...</span>}
                </h2>
                <p className="text-xs text-textMuted">Ping AI models live to check connection, speed &amp; API credits</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-textMuted hover:text-textMain p-2 rounded-md hover:bg-surfaceHover">
              <i className="fas fa-times" />
            </button>
          </div>

          <div className="p-6 border-b border-border bg-surfaceHover/40 shrink-0 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && pingAll()}
                className="flex-1 bg-surface border border-border rounded-md px-4 py-2 text-sm text-textMain focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                disabled={pinging}
                onClick={pingAll}
                className="bg-primary hover:bg-primaryHover text-white font-medium px-5 py-2 rounded-md flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <i className={`fas ${pinging ? 'fa-spinner fa-spin' : 'fa-satellite-dish'}`} />
                {pinging ? 'Pinging...' : 'Ping All LLMs'}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-surface border border-border rounded-md p-2.5 flex justify-between">
                <span className="text-textMuted">Configured</span>
                <span className="font-semibold text-textMain">{configured}</span>
              </div>
              <div className="bg-surface border border-border rounded-md p-2.5 flex justify-between">
                <span className="text-success">Credits Ready</span>
                <span className="font-semibold text-success">{healthy}</span>
              </div>
              <div className="bg-surface border border-border rounded-md p-2.5 flex justify-between">
                <span className="text-error">Quota / Out</span>
                <span className="font-semibold text-error">{exhausted}</span>
              </div>
              <div className="bg-surface border border-border rounded-md p-2.5 flex justify-between">
                <span className="text-textMuted">Fastest</span>
                <span className="font-semibold text-primary">{fastest !== Infinity ? `${fastest}ms` : '-'}</span>
              </div>
            </div>
            {error && <p className="text-xs text-error">{error}</p>}
          </div>

          <div className="p-6 overflow-y-auto flex-1 space-y-3 custom-scrollbar bg-background">
            {items.length === 0 ? (
              <div className="text-center py-10 text-textMuted text-sm">Loading LLM providers...</div>
            ) : (
              items.map((r) => {
                const badge = getStatusBadge(r);
                const busy = pinging || pingingId === r.id;
                return (
                  <div key={r.id} className={`bg-surface border border-border rounded-lg p-4 ${busy ? 'opacity-70' : ''}`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-md bg-surfaceHover border border-border flex items-center justify-center shrink-0">
                          <i className={getProviderIcon(r.id)} />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-semibold text-textMain">{r.name}</h4>
                            <span className="text-[11px] px-2 py-0.5 rounded bg-surfaceHover text-textMuted font-mono border border-border">
                              {r.model || 'default'}
                            </span>
                            {r.category && <span className="text-[11px] text-textMuted">{r.category}</span>}
                          </div>
                          <p className="text-xs text-textMuted mt-0.5">
                            {r.message || (r.configured ? 'Configured and ready to ping' : 'API Key not configured')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {r.configured && r.latencyMs > 0 && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-border text-textMuted">
                            {r.latencyMs}ms
                          </span>
                        )}
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${badge.cls}`}>{badge.text}</span>
                        {r.configured && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => pingOne(r.id)}
                            className="px-2.5 py-1 bg-[#e9f2ec] hover:bg-primary text-primary hover:text-white rounded-md text-xs"
                          >
                            <i className="fas fa-play text-[10px]" />
                          </button>
                        )}
                      </div>
                    </div>
                    {r.reply && (
                      <div className="mt-3 pt-2.5 border-t border-border text-xs">
                        <div className="p-2.5 rounded-md bg-surfaceHover border border-border text-textMain font-mono text-[11px] whitespace-pre-wrap break-words">
                          &ldquo;{r.reply}&rdquo;
                        </div>
                      </div>
                    )}
                    {r.error && (
                      <div className="mt-3 pt-2.5 border-t border-border text-xs">
                        <div className="p-2.5 rounded-md bg-[#fbefef] border border-border text-error font-mono text-[11px] break-words">
                          {r.error}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="px-6 py-3.5 bg-surface border-t border-border shrink-0 flex items-center justify-between text-xs text-textMuted">
            <span>{lastTested}</span>
            <button type="button" onClick={onClose} className="px-3 py-1.5 bg-surfaceHover hover:bg-border text-textMain rounded-md border border-border">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
