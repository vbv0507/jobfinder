import { useEffect, useState } from 'react';
import { apiDownload } from '../lib/api';

const SCOPES = [
  { value: 'all', label: 'All Jobs (Universal)', icon: 'fa-globe text-cyan-400', desc: 'All matched, applied, saved, rejected & raw discovered jobs.' },
  { value: 'matched', label: 'Matched Jobs Only', icon: 'fa-check-circle text-success', desc: 'High-scoring AI approved positions with match rationales.' },
  { value: 'applied', label: 'Applied Jobs Only', icon: 'fa-paper-plane text-sky-400', desc: 'Positions you have applied for with timestamp & notes.' },
  { value: 'saved', label: 'Saved Bookmarks', icon: 'fa-bookmark text-purple-400', desc: 'Roles bookmarked for later review and application.' },
  { value: 'rejected', label: 'Rejected Jobs Only', icon: 'fa-ban text-rose-400', desc: 'AI and user disqualified roles with missing skills & reasons.' },
  { value: 'local', label: 'Local Evaluation Queue', icon: 'fa-clock text-amber-400', desc: 'Jobs evaluated locally pending cloud AI verification.' },
];

export async function downloadJobsExport(scope = 'all', format = 'excel') {
  const ext = format === 'excel' ? 'xlsx' : 'pdf';
  const url = `/api/jobs/export/${format}?scope=${encodeURIComponent(scope)}`;
  await apiDownload(url, `RoleNova_${scope}_jobs_${new Date().toISOString().slice(0, 10)}.${ext}`);
}

export default function ExportModal({ open, defaultScope = 'all', defaultFormat = 'excel', onClose }) {
  const [scope, setScope] = useState(defaultScope);
  const [format, setFormat] = useState(defaultFormat);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (open) {
      setScope(defaultScope);
      setFormat(defaultFormat);
      setStatus('');
    }
  }, [open, defaultScope, defaultFormat]);

  if (!open) return null;

  async function handleDownload() {
    setBusy(true);
    setStatus('');
    try {
      await downloadJobsExport(scope, format);
      setStatus('Downloaded!');
      setTimeout(onClose, 800);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-[#202a2570] backdrop-blur-[2px]" onClick={onClose} />
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="relative w-full max-w-2xl rounded-2xl bg-surface border border-border shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-5 border-b border-border bg-gradient-to-r from-surface to-surfaceHover/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/30 flex items-center justify-center text-primary">
                <i className="fa-solid fa-file-export text-lg" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-textMain flex items-center gap-2">
                  Export Job Intelligence
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                    Excel & PDF
                  </span>
                </h3>
                <p className="text-xs text-textMuted mt-0.5">
                  Generate audits with full JD requirements, AI scores & match reasons.
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="text-textMuted hover:text-textMain p-2 rounded-lg hover:bg-surfaceHover">
              <i className="fa-solid fa-times text-base" />
            </button>
          </div>

          <div className="px-6 py-5 space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-textMuted mb-3">
                <i className="fa-solid fa-layer-group text-primary mr-1" /> 1. Select Export Scope
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SCOPES.map((item) => (
                  <label
                    key={item.value}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      scope === item.value ? 'border-primary bg-primary/5' : 'border-border bg-background/50 hover:bg-surfaceHover/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="exportScope"
                      value={item.value}
                      checked={scope === item.value}
                      onChange={() => setScope(item.value)}
                      className="mt-1 h-4 w-4 text-primary"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-textMain flex items-center gap-1.5">
                        <i className={`fa-solid ${item.icon}`} /> {item.label}
                      </div>
                      <div className="text-[11px] text-textMuted mt-0.5">{item.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-textMuted mb-3">
                <i className="fa-solid fa-file-lines text-primary mr-1" /> 2. Select File Format
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { value: 'excel', label: 'Microsoft Excel (.xlsx)', icon: 'fa-file-excel text-emerald-400', box: 'bg-emerald-500/10 border-emerald-500/20', desc: 'Multi-column spreadsheet with frozen headers.' },
                  { value: 'pdf', label: 'Adobe PDF (.pdf)', icon: 'fa-file-pdf text-rose-400', box: 'bg-rose-500/10 border-rose-500/20', desc: 'Print-ready report with analytics summary.' },
                ].map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-3.5 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                      format === opt.value ? 'border-primary bg-primary/5' : 'border-border bg-background/50 hover:border-primary/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="exportFormat"
                      value={opt.value}
                      checked={format === opt.value}
                      onChange={() => setFormat(opt.value)}
                      className="h-4 w-4 text-primary"
                    />
                    <div className={`w-9 h-9 rounded-lg border flex items-center justify-center text-lg shrink-0 ${opt.box}`}>
                      <i className={`fa-solid ${opt.icon}`} />
                    </div>
                    <div className="text-xs">
                      <div className="font-bold text-textMain">{opt.label}</div>
                      <div className="text-[11px] text-textMuted mt-0.5">{opt.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {status && (
              <p className={`text-xs font-medium ${status.startsWith('Error') ? 'text-error' : 'text-success'}`}>
                {status}
              </p>
            )}
          </div>

          <div className="px-6 py-4 border-t border-border bg-background/50 flex items-center justify-between gap-3">
            <span className="text-xs text-textMuted flex items-center gap-1.5">
              <i className="fa-solid fa-shield-halved text-success" /> Authenticated download
            </span>
            <div className="flex items-center gap-2.5">
              <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-textMuted hover:text-textMain bg-surface hover:bg-surfaceHover border border-border rounded-xl">
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDownload}
                className="px-5 py-2 text-xs font-bold text-white bg-primary hover:bg-primaryHover rounded-xl flex items-center gap-2 disabled:opacity-50"
              >
                <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-download'}`} />
                {busy ? `Generating ${format.toUpperCase()}...` : 'Download Export'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
