import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export default function AdminConfigPage() {
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/admin/api/config')
      .then((res) => setConfig(res?.config || {}))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-textMain">System Configuration</h1>
        <p className="text-textMuted text-sm mt-1">Read-only allow-list of non-secret runtime environment variables.</p>
      </div>

      <div className="bg-surface rounded-xl shadow-sm border border-border p-6">
        {error ? (
          <p className="text-sm text-error">{error}</p>
        ) : !config ? (
          <p className="text-sm text-textMuted"><i className="fa-solid fa-spinner fa-spin mr-2" />Loading configuration...</p>
        ) : (
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
            {Object.entries(config).map(([key, val]) => (
              <div key={key} className="border-b border-border pb-3">
                <dt className="text-xs font-mono text-textMuted uppercase">{key}</dt>
                <dd className="text-sm font-mono text-textMain mt-1 break-all">{val === null ? '(not set)' : String(val)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
