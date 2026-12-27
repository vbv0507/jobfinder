const { setTimeout: wait } = require('node:timers/promises');
const BaseAdapter = require('../../BaseAdapter');
const { normalizeDate } = require('../../../../utils/dateNormalizer');

// Eightfold's search pages return ten positions at a time.
class PositionSearchAdapter extends BaseAdapter {
  get parserName() { return 'Eightfold position search'; }

  async searchJobs() {
    const config = this.company.scraperConfig || {};
    const origin = new URL(this.company.careerUrl).origin;
    const netflix = origin === 'https://explore.jobs.netflix.net';
    const url = origin + (netflix ? '/api/apply/v2/jobs' : '/api/pcsx/search');
    const jobs = new Map();
    const domain = config.domain || (netflix ? 'netflix.com' : 'infineon.com');
    const query = config.keywords || 'software';
    const location = config.location || 'India';
    let total;

    for (let start = 0; start < 150; start += 10) {
      // Space out pages. Keep earlier results if a later page is rate limited.
      if (start) await wait(1500);
      let data;
      try {
        ({ data } = await this.fetch(url, { params: { domain, query, location, start, num: 10 } }));
      } catch (err) {
        if (!jobs.size) throw err;
        this.warning = 'Partial results. ' + err.message;
        break;
      }
      const result = data?.data || data;
      if (!Array.isArray(result?.positions)) throw new Error('Missing positions array');
      total ??= result.count;
      const previousSize = jobs.size;
      for (const item of result.positions) {
        const jobId = (netflix && item.ats_job_id) || item.id || item.displayJobId;
        if (!jobId) continue;
        const date = item.postedTs || item.creationTs || item.t_create;
        const job = this.normalizeJob({
          jobId: String(jobId),
          title: item.name || item.posting_name,
          location: item.locations?.join(', ') || item.location || location,
          description: [item.name, item.department, item.displayJobId].filter(Boolean).join(' - '),
          url: item.canonicalPositionUrl || new URL(item.positionUrl || '/careers/job/' + item.id, origin).href,
          postedAt: date ? normalizeDate(new Date(date * 1000)) : undefined,
          employmentType: item.type || item.workLocationOption,
          source: 'eightfold',
        });
        if (job) jobs.set(job.jobId, job);
      }
      if (jobs.size >= total || jobs.size === previousSize || result.positions.length < 10) break;
    }
    if (!this.warning && total > jobs.size) this.warning = 'Read ' + jobs.size + ' of ' + total + ' search results.';
    return [...jobs.values()];
  }
}

module.exports = PositionSearchAdapter;
