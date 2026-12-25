import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { apiFetch } from '../lib/api';

export default function AdminAiPage() {
  const { openLlmTesterModal } = useOutletContext();
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/system/llm/providers')
      .then((res) => setProviders(res?.providers || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-textMain">AI Providers Dashboard</h1>
          <p className="text-textMuted text-sm mt-1">Status, diagnostics, and credit availability of AI evaluation engines.</p>
        </div>
        <button type="button" onClick={() => openLlmTesterModal(null)} className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl font-medium text-sm">
          <i className="fas fa-brain" /> Open LLM Credit Tester
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-textMuted text-sm"><i className="fas fa-spinner fa-spin text-2xl text-indigo-500 mb-2 block" />Loading AI diagnostics...</div>
      ) : error ? (
        <div className="p-12 text-center text-error text-sm">{error}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {providers.map((p) => (
            <div key={p.id} className="bg-surface rounded-xl shadow-sm border border-border p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3 gap-2">
                  <h3 className="text-base font-bold text-textMain">{p.name}</h3>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${p.configured ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/30' : 'bg-surfaceHover text-textMuted'}`}>
                    {p.configured ? 'Configured' : 'Not Set'}
                  </span>
                </div>
                <p className="text-xs text-textMuted font-mono mb-3">{p.model || 'Default model'}</p>
                <p className="text-xs text-textMuted">{p.category || 'AI Tier'}</p>
              </div>
              <div className="mt-4 pt-4 border-t border-border flex items-center justify-between">
                <span className="text-xs text-textMuted">{p.configured ? 'Ready for live tests' : 'Missing API Key'}</span>
                {p.configured && (
                  <button type="button" onClick={() => openLlmTesterModal(p.id)} className="text-xs text-primary hover:underline font-semibold flex items-center gap-1">
                    <i className="fas fa-play text-[10px]" /> Ping
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
