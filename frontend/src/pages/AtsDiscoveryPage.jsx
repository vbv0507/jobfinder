import { useState } from 'react';

const SAMPLE_LOGS = [
  { company: 'Workday', ats: 'Workday', method: 'Network Interceptor', endpoint: '/wday/cxs/mastercard/Mastercard/jobs', status: 'Success' },
  { company: 'OpenAI', ats: 'Greenhouse', method: 'Regex Native Fallback', endpoint: '/boards/openai/jobs', status: 'Success' },
];

export default function AtsDiscoveryPage() {
  const [search, setSearch] = useState('');
  const filtered = SAMPLE_LOGS.filter((row) => row.company.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-textMain mb-2">ATS Discovery Engine</h1>
        <p className="text-textMuted text-sm">Insights into the Network Interceptor, Auto-Healing, and Header Sanitization layers.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Discovery Success</h3>
          <p className="text-3xl font-bold text-[#8b5cf6]">98.5%</p>
          <p className="text-xs text-textMuted mt-1">Across 100+ endpoints</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Headers Sanitized</h3>
          <p className="text-3xl font-bold text-success">14,230</p>
          <p className="text-xs text-textMuted mt-1">HTTP/2 properties stripped</p>
        </div>
        <div className="bg-surface border border-border rounded-xl p-5">
          <h3 className="text-sm font-medium text-textMuted mb-2">Axios Replay Rate</h3>
          <p className="text-3xl font-bold text-primary">92%</p>
          <p className="text-xs text-textMuted mt-1">Puppeteer avoided</p>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between gap-3">
          <h2 className="font-semibold text-textMain">Recent Discovery Logs</h2>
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
                <th className="p-4 font-semibold">Discovery Method</th>
                <th className="p-4 font-semibold">Endpoint</th>
                <th className="p-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="text-sm text-textMain divide-y divide-border">
              {filtered.map((row) => (
                <tr key={row.company} className="hover:bg-surfaceHover">
                  <td className="p-4 font-medium flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] text-primary">{row.ats[0]}</div>
                    {row.company}
                  </td>
                  <td className="p-4"><span className="px-2 py-1 rounded bg-surface border border-border text-xs text-textMuted">{row.ats}</span></td>
                  <td className="p-4">{row.method}</td>
                  <td className="p-4 font-mono text-xs text-primary">{row.endpoint}</td>
                  <td className="p-4"><span className="text-success text-xs font-medium bg-success/10 px-2 py-1 rounded-full"><i className="fa-solid fa-check mr-1" />{row.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
