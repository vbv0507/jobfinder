import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiDownload, apiFetch } from '../lib/api';

export default function EvidencePage() {
  const { isAdmin } = useAuth();
  const [evidence, setEvidence] = useState([]);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/api/evidence')
      .then((res) => setEvidence(res?.evidence || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const current = evidence[selected];
  const jsonText = current ? JSON.stringify(current, null, 2) : '';

  const copyContent = () => {
    if (!jsonText) return;
    navigator.clipboard.writeText(jsonText).then(() => alert('Copied to clipboard!'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">Pipeline Debug Center</h1>
          <p className="text-textMuted text-sm">Inspect structured JSON payloads from the pipeline run.</p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => apiDownload('/api/evidence/download/json', 'evidence.json').catch((e) => alert(e.message))}
            className="bg-surface hover:bg-surfaceHover border border-border text-textMain px-3 py-1.5 rounded-md text-sm font-medium self-start"
          >
            <i className="fa-solid fa-file-code mr-1.5" /> Download JSON
          </button>
        )}
      </div>

      {error && <p className="text-sm text-error">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[650px]">
        <div className="bg-surface border border-border rounded-xl shadow-sm flex flex-col overflow-hidden">
          <div className="p-4 border-b border-border"><h3 className="font-semibold text-textMain text-sm">Evidence Artifacts</h3></div>
          <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
            {loading ? (
              <p className="px-3 py-2 text-textMuted text-sm">Loading...</p>
            ) : evidence.length === 0 ? (
              <p className="px-3 py-2 text-textMuted text-sm">No evidence found.</p>
            ) : (
              <ul className="space-y-1">
                {evidence.map((item, idx) => (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => setSelected(idx)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-left transition-colors ${
                        selected === idx ? 'bg-primary/10 text-primary' : 'text-textMuted hover:text-textMain hover:bg-surfaceHover'
                      }`}
                    >
                      <i className="fa-solid fa-file-code" /> {item.company || `artifact-${idx + 1}`}.json
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 bg-surface border border-border rounded-lg flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 bg-surfaceHover border-b border-border flex items-center justify-between text-xs text-textMuted">
            <span className="font-mono">{current ? `${current.company || `artifact-${selected + 1}`}.json` : 'Select an artifact'}</span>
            <button type="button" onClick={copyContent} className="hover:text-textMain"><i className="fa-regular fa-copy" /></button>
          </div>
          <div className="flex-1 overflow-auto p-4 custom-scrollbar bg-surface">
            <pre className="font-mono text-xs text-textMain whitespace-pre-wrap break-words">{jsonText}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
