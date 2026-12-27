const RawJob = require('../../models/RawJob');
const MatchedJob = require('../../models/MatchedJob');
const { postingKey } = require('../../utils/postingKey');

async function selectUnseen(company, jobs) {
  const unique = new Map();
  const ids = new Set();
  for (const job of jobs) {
    const key = postingKey(company, job);
    const id = job.jobId && job.jobId !== 'unknown' ? String(job.jobId) : null;
    if (!key || unique.has(key) || (id && ids.has(id))) continue;
    unique.set(key, job);
    if (id) ids.add(id);
  }

  // One lookup before the per-company limit. Pending work remains eligible.
  const existing = await RawJob.find({ $or: [
    { postingKey: { $in: [...unique.keys()] } },
    { company, jobId: { $in: [...ids] } },
    { company, applyLink: { $in: jobs.map(j => j.applyLink).filter(Boolean) } },
  ] }, 'jobId company applyLink postingKey aiEvaluated aiMatched').lean();
  const matched = [];
  const done = new Set();
  for (const row of existing) {
    const key = row.postingKey || postingKey(row.company, row);
    if (row.aiMatched) matched.push(row._id);
    if (row.aiMatched || row.aiEvaluated) {
      unique.delete(key);
      if (String(row.company) === String(company)) done.add(row.jobId);
    }
  }
  if (matched.length) {
    await MatchedJob.updateMany({ rawJob: { $in: matched }, isActive: false },
      { $set: { isActive: true, jobStatus: 'Open' }, $unset: { closedAt: 1 } });
  }
  return [...unique.values()].filter(j => !done.has(String(j.jobId)));
}

module.exports = { selectUnseen };
