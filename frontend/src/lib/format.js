export function formatIST(value) {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return (
    date.toLocaleString('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }) + ' IST'
  );
}

export function formatShortDate(value, withTime = false) {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  const opts = { month: 'short', day: 'numeric', year: 'numeric' };
  if (withTime) {
    opts.hour = '2-digit';
    opts.minute = '2-digit';
  }
  return date.toLocaleDateString('en-US', opts);
}

export function timeAgo(dateStr) {
  if (!dateStr) return 'Never';
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 0) return 'Just now';
  const units = [
    [31536000, 'years'],
    [2592000, 'months'],
    [86400, 'days'],
    [3600, 'hours'],
    [60, 'minutes'],
  ];
  for (const [size, label] of units) {
    const val = Math.floor(seconds / size);
    if (val > 1) return `${val} ${label} ago`;
  }
  return `${seconds} seconds ago`;
}

export function getCompanyAvatar(name) {
  if (!name) return '/logos/default.svg';
  const colors = ['#00a4ef', '#f25022', '#4285f4', '#34a853', '#ff9900', '#6366f1', '#8b5cf6', '#10b981', '#f59e0b', '#3b82f6'];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const color = colors[Math.abs(hash) % colors.length];
  const initial = name.charAt(0).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%"><circle cx="50" cy="50" r="50" fill="${color}" /><text x="50%" y="50%" text-anchor="middle" dy=".3em" font-family="Inter, Arial, sans-serif" font-size="50" font-weight="bold" fill="#ffffff">${initial}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getScoreClasses(score) {
  if (score == null) return 'text-textMuted bg-surfaceHover border-border';
  if (score < 40) return 'text-error bg-error/10 border-error/20';
  if (score < 70) return 'text-warning bg-warning/10 border-warning/20';
  return 'text-success bg-success/10 border-success/20';
}

export function getProviderBadge(provider, evaluatedBy) {
  const name = provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : evaluatedBy || 'Gemini';
  if (provider === 'groq' || evaluatedBy === 'Groq') {
    return { name, className: 'text-warning bg-warning/10' };
  }
  if (!provider || /^local/i.test(provider) || provider === 'unknown' || evaluatedBy === 'Local') {
    return { name, className: 'text-textMuted bg-surfaceHover' };
  }
  return { name, className: 'text-success bg-success/10' };
}
