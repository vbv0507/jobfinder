const { normalizeJobUrl } = require('./urlNormalizer');

// A Workday posting can move between cities without changing requisition.
function postingKey(company, job) {
  const link = normalizeJobUrl(job.applyLink || job.url);
  if (!link) return job.jobId && job.jobId !== 'unknown' ? company + ':' + job.jobId : null;
  try {
    const { hostname, pathname } = new URL(link);
    if (hostname.endsWith('.myworkdayjobs.com') && pathname.includes('/job/')) {
      const id = pathname.match(/_([a-z0-9-]*\d[a-z0-9-]*)$/i)?.[1];
      if (id) return hostname + ':' + id.toUpperCase();
    }
    // Specific application links can also arrive from Telegram.
    if (/\d{4}|[a-f0-9]{8}-[a-f0-9]{4}-/i.test(pathname)) return link;
  } catch { /* Keep unrecognized links scoped to their company. */ }
  return company + ':' + link;
}

module.exports = { postingKey };
