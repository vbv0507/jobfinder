import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { createAppSocket } from '../lib/socket';

function extractSystem(msg = '') {
  const m = msg.match(/^\[(.*?)\]/);
  return m ? m[1] : 'App';
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function LogsPage() {
  const { getToken } = useAuth();
  const [logs, setLogs] = useState([]);
  const [startTime, setStartTime] = useState(null);
  const [paused, setPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [useUTC, setUseUTC] = useState(false);
  const [search, setSearch] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [systemFilter, setSystemFilter] = useState('ALL');

  const pausedRef = useRef(paused);
  const viewportRef = useRef(null);
  const searchRef = useRef(null);
  pausedRef.current = paused;

  useEffect(() => {
    const socket = createAppSocket(getToken);
    const normalize = (entry) => ({
      ...entry,
      time: new Date(entry.time || entry.timestamp || Date.now()),
      system: extractSystem(entry.message || ''),
      message: entry.message || '',
    });

    socket.on('dashboard:init', (p) => {
      if (p.pipeline?.logs) setLogs(p.pipeline.logs.map(normalize).slice(-500));
      if (p.pipeline?.startTime) setStartTime(new Date(p.pipeline.startTime));
    });
    socket.on('logs:init', (initial) => setLogs((initial || []).map(normalize).slice(-500)));
    socket.on('logs:new', (entry) => {
      if (!pausedRef.current) {
        setLogs((prev) => [...prev, normalize(entry)].slice(-500));
      }
    });
    socket.emit('dashboard:refresh');
    return () => socket.disconnect();
  }, [getToken]);

  const filtered = useMemo(() => {
    return logs.filter((log) => {
      if (levelFilter !== 'ALL' && log.level !== levelFilter) return false;
      if (systemFilter !== 'ALL') {
        const sys = log.system.toUpperCase();
        const target = systemFilter.toUpperCase();
        if (target === 'AI' && !sys.includes('AI') && !sys.includes('GEMINI') && !sys.includes('GROQ')) return false;
        if (target !== 'AI' && sys !== target) return false;
      }
      if (!search) return true;
      if (useRegex) {
        try {
          const pattern = wholeWord ? `\\b${search}\\b` : search;
          return new RegExp(pattern, matchCase ? 'g' : 'gi').test(log.message);
        } catch {
          return false;
        }
      }
      const hay = matchCase ? log.message : log.message.toLowerCase();
      const needle = matchCase ? search : search.toLowerCase();
      if (wholeWord) {
        return new RegExp(`\\b${escapeRegExp(needle)}\\b`, matchCase ? '' : 'i').test(log.message);
      }
      return hay.includes(needle);
    });
  }, [logs, levelFilter, systemFilter, search, useRegex, matchCase, wholeWord]);

  useEffect(() => {
    if (autoScroll && viewportRef.current) {
      viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
    }
  }, [filtered, autoScroll]);

  const stats = useMemo(() => {
    let errors = 0;
    let warnings = 0;
    const companies = new Set();
    logs.forEach((l) => {
      if (l.level === 'ERROR') errors += 1;
      if (l.level === 'WARNING' || l.level === 'WARN') warnings += 1;
      const m = l.message.match(/scraping\s+([^\[]+)\[/i) || l.message.match(/Saved matched job.*?at\s+([^.]+)/i);
      if (m) companies.add(m[1].trim());
    });
    const duration = startTime && logs.length ? `${Math.max(0, (logs[logs.length - 1].time.getTime() - startTime.getTime()) / 1000).toFixed(1)}s` : '0s';
    const mem = performance?.memory ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(1)} MB` : 'N/A';
    return { errors, warnings, companies: companies.size, duration, mem };
  }, [logs, startTime]);

  const formatRows = () =>
    filtered.map((l) => ({
      timestamp: l.time.toISOString(),
      level: l.level || 'INFO',
      system: l.system,
      message: l.message,
    }));

  const exportFile = (type) => {
    const data = formatRows();
    if (!data.length) return alert('No logs to export.');
    let content = '';
    let mime = 'text/plain';
    if (type === 'json') {
      content = JSON.stringify(data, null, 2);
      mime = 'application/json';
    } else if (type === 'csv') {
      content = ['Timestamp,Level,System,Message', ...data.map((r) => `"${r.timestamp}","${r.level}","${r.system}","${r.message.replace(/"/g, '""')}"`)].join('\n');
      mime = 'text/csv';
    } else {
      content = data.map((r) => `[${r.timestamp}] [${r.level}] ${r.message}`).join('\n');
    }
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `rolenova_logs_${new Date().toISOString().replace(/[:.]/g, '-')}.${type}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPDF = () => {
    if (!window.jspdf?.jsPDF) return alert('PDF library not loaded yet.');
    const data = formatRows();
    if (!data.length) return alert('No logs to export.');
    const doc = new window.jspdf.jsPDF('landscape');
    doc.setFontSize(18);
    doc.text('RoleNova Runtime Logs Report', 14, 22);
    doc.setFontSize(10);
    doc.text(`Generated at: ${new Date().toISOString()} | Total: ${data.length} | Errors: ${stats.errors} | Warnings: ${stats.warnings}`, 14, 30);
    doc.autoTable({
      startY: 38,
      head: [['Time', 'Level', 'System', 'Message']],
      body: data.map((l) => [l.timestamp.split('T')[1].replace('Z', ''), l.level, l.system, l.message]),
      styles: { fontSize: 8, font: 'courier' },
    });
    doc.save(`rolenova_report_${new Date().toISOString().replace(/[:.]/g, '-')}.pdf`);
  };

  const copyAll = () => {
    const text = formatRows().map((r) => `[${r.timestamp}] [${r.level}] ${r.message}`).join('\n');
    navigator.clipboard.writeText(text).then(() => alert(`Copied ${filtered.length} logs to clipboard!`));
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-textMain mb-1">Runtime Logs Explorer</h1>
          <p className="text-textMuted text-sm">Live log stream with regex filtering and exports.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={copyAll} className="bg-surface hover:bg-surfaceHover border border-border text-textMain px-3 py-1.5 rounded-md text-xs font-medium"><i className="fa-regular fa-copy mr-1" />Copy</button>
          <button type="button" onClick={exportPDF} className="bg-primary hover:bg-primaryHover text-white px-3 py-1.5 rounded-md text-xs font-medium"><i className="fa-solid fa-file-pdf mr-1" />PDF</button>
          <button type="button" onClick={() => exportFile('json')} className="bg-surface hover:bg-surfaceHover border border-border text-textMain px-3 py-1.5 rounded-md text-xs font-medium">JSON</button>
          <button type="button" onClick={() => exportFile('csv')} className="bg-surface hover:bg-surfaceHover border border-border text-textMain px-3 py-1.5 rounded-md text-xs font-medium">CSV</button>
          <button type="button" onClick={() => exportFile('txt')} className="bg-surface hover:bg-surfaceHover border border-border text-textMain px-3 py-1.5 rounded-md text-xs font-medium">TXT</button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="bg-surface border border-border rounded-lg p-3"><p className="text-textMuted text-xs uppercase mb-1">Total Logs</p><p className="text-xl font-bold">{logs.length}</p></div>
        <div className="bg-surface border border-border rounded-lg p-3"><p className="text-textMuted text-xs uppercase mb-1">Errors</p><p className="text-xl font-bold text-error">{stats.errors}</p></div>
        <div className="bg-surface border border-border rounded-lg p-3"><p className="text-textMuted text-xs uppercase mb-1">Warnings</p><p className="text-xl font-bold text-warning">{stats.warnings}</p></div>
        <div className="bg-surface border border-border rounded-lg p-3"><p className="text-textMuted text-xs uppercase mb-1">Duration</p><p className="text-xl font-bold">{stats.duration}</p></div>
        <div className="bg-surface border border-border rounded-lg p-3"><p className="text-textMuted text-xs uppercase mb-1">Companies</p><p className="text-xl font-bold">{stats.companies}</p></div>
        <div className="bg-surface border border-border rounded-lg p-3"><p className="text-textMuted text-xs uppercase mb-1">Memory</p><p className="text-xl font-bold">{stats.mem}</p></div>
      </div>

      <div className="bg-surface border border-border rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <i className="fa-solid fa-search absolute left-3 top-1/2 -translate-y-1/2 text-textMuted text-xs" />
            <input ref={searchRef} type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search logs... (Ctrl+F)" className="w-full bg-background border border-border rounded-md pl-8 pr-24 py-2 text-sm text-textMain font-mono focus:outline-none focus:border-primary" />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
              {[
                ['.*', useRegex, setUseRegex, 'Regex'],
                ['Aa', matchCase, setMatchCase, 'Match Case'],
                ['W', wholeWord, setWholeWord, 'Whole Word'],
              ].map(([lbl, active, setter, title]) => (
                <button key={lbl} type="button" title={title} onClick={() => setter((v) => !v)} className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${active ? 'text-primary bg-primary/20' : 'text-textMuted hover:text-primary'}`}>{lbl}</button>
              ))}
            </div>
          </div>
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} className="bg-background border border-border rounded-md px-3 py-2 text-sm">
            <option value="ALL">All Levels</option>
            <option value="INFO">INFO</option>
            <option value="WARNING">WARNING</option>
            <option value="WARN">WARN</option>
            <option value="ERROR">ERROR</option>
            <option value="SUCCESS">SUCCESS</option>
          </select>
          <select value={systemFilter} onChange={(e) => setSystemFilter(e.target.value)} className="bg-background border border-border rounded-md px-3 py-2 text-sm">
            <option value="ALL">All Systems</option>
            <option value="Pipeline">Pipeline</option>
            <option value="Telegram">Telegram</option>
            <option value="AI">AI Evaluation</option>
            <option value="Cache">Cache</option>
            <option value="Socket">Socket</option>
            <option value="ATS">ATS</option>
          </select>
        </div>
        <div className="flex items-center justify-between text-xs text-textMuted border-t border-border pt-2">
          <span className="font-medium text-primary">{filtered.length} matches</span>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={useUTC} onChange={(e) => setUseUTC(e.target.checked)} className="accent-primary" /> UTC Time
          </label>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-lg overflow-hidden h-[620px] flex flex-col font-mono text-[11px]">
        <div className="flex items-center justify-between px-4 py-2.5 bg-surfaceHover border-b border-border text-textMuted">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-error/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-warning/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-success/70" />
          </div>
          <div className="flex items-center gap-4 text-[10px] uppercase font-semibold">
            <button type="button" onClick={() => setPaused((v) => !v)} className={paused ? 'text-warning' : 'hover:text-warning'}>
              <i className={`fa-solid ${paused ? 'fa-play' : 'fa-pause'} mr-1`} />
              {paused ? 'Resume Stream' : 'Pause Stream'}
            </button>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)} className="accent-primary" /> Auto-scroll
            </label>
          </div>
        </div>
        <div ref={viewportRef} className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-0.5 bg-surface">
          {filtered.length === 0 ? (
            <p className="text-textMuted text-center p-4 italic">No logs match the current filters.</p>
          ) : (
            filtered.map((log, i) => {
              const timeStr = useUTC ? log.time.toISOString() : `${log.time.toLocaleTimeString()}.${String(log.time.getMilliseconds()).padStart(3, '0')}`;
              const color = log.level === 'ERROR' ? 'text-error bg-[#fbefef] border-l-2 border-error' : log.level === 'WARNING' || log.level === 'WARN' ? 'text-warning bg-[#fbf3e2] border-l-2 border-warning' : log.level === 'SUCCESS' ? 'text-success bg-[#eaf5ee] border-l-2 border-success' : 'text-textMain';
              return (
                <div key={i} className={`flex items-start gap-3 hover:bg-surfaceHover px-2 py-0.5 rounded-r ${color}`}>
                  <span className="text-textMuted shrink-0 w-[160px] select-none">[{timeStr}]</span>
                  <span className="font-bold shrink-0 w-12 select-none">[{(log.level || 'INFO').slice(0, 4)}]</span>
                  <span className="flex-1 break-words">{log.message}</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
