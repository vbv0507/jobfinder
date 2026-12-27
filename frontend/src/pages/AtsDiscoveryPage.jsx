import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export default function AtsDiscoveryPage() {
  const [search, setSearch] = useState('');
  const [companies, setCompanies] = useState([]);
  const [message, setMessage] = useState('Loading job sources…');

  useEffect(() => {
    apiFetch('/api/companies').then(({ companies }) => {
      setCompanies(companies.filter(company => company.active));
      setMessage('');
    }).catch(error => setMessage(error.message));
  }, []);

  const filtered = companies.filter(row => row.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-textMain">Job sources</h1>
      <p className="text-textMuted">{message || filtered.length + ' of ' + companies.length + ' active companies'}</p>
      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between gap-3">
          <h2 className="font-semibold text-textMain">Latest scan by company</h2>
          <div className="relative">
            <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-textMuted text-xs" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search companies..."
              className="bg-background border border-border rounded-md pl-8 pr-3 py-1.5 text-sm text-textMain focus:outline-none focus:border-primary"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surfaceHover border-b border-border text-xs uppercase tracking-wider text-textMuted">
                <th className="p-4 font-semibold">Company</th>
                <th className="p-4 font-semibold">ATS</th>
                <th className="p-4 font-semibold">Jobs found</th>
                <th className="p-4 font-semibold">Last scan</th>
                <th className="p-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="text-sm text-textMain divide-y divide-border">
              {filtered.map((row) => (
                <tr key={row._id} className="hover:bg-surfaceHover">
                  <td className="p-4 font-medium flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] text-primary">{row.ats?.[0]}</div>
                    {row.name}
                  </td>
                  <td className="p-4"><span className="px-2 py-1 rounded bg-surface border border-border text-xs text-textMuted">{row.ats}</span></td>
                  <td className="p-4">{row.jobsFound ?? 0}</td>
                  <td className="p-4 font-mono text-xs text-primary">{row.lastScrapedAt ? new Date(row.lastScrapedAt).toLocaleString() : '—'}</td>
                  <td className="p-4">{row.lastRunStatus || 'Pending'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
