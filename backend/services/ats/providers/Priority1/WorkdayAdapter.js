const BaseAdapter = require('../../BaseAdapter');
const { normalizeDate } = require('../../../../utils/dateNormalizer');
const axios = require('axios');

// Workday tenants use different field names and IDs. Read them from the board.
function indiaFilters(facets, jobFamily) {
  const fields = facets.flatMap(field => [field, ...(field.values || [])]);
  const country = fields.find(f => f.facetParameter && f.values?.some(v => v.descriptor === 'India'));
  const field = country || fields.find(f => f.facetParameter === 'locations');
  const indianOffice = /\b(India|Bengaluru|Bangalore|Hyderabad|Chennai|Mumbai|Pune|Gurugram|Gurgaon|Delhi|Noida|Kolkata|Ahmedabad|Jaipur|Bhubaneswar|Kochi|Coimbatore|Mohali|Indore|Trivandrum|Chandigarh|Lucknow|Vadodara)\b|^IND-/i;
  const sites = field?.values.filter(v => country ? v.descriptor === 'India' : indianOffice.test(v.descriptor));
  if (!sites?.length) throw new Error('Workday has no identifiable India filter');
  const filters = { [field.facetParameter]: sites.map(site => site.id) };
  if (jobFamily) {
    const group = fields.find(f => f.facetParameter === 'jobFamilyGroup');
    const family = group?.values.find(v => v.descriptor === jobFamily);
    if (!family) throw new Error('Workday job family unavailable: ' + jobFamily);
    filters.jobFamilyGroup = [family.id];
  }
  return filters;
}

class WorkdayAdapter extends BaseAdapter {
  get parserName() { return "Workday API"; }
  get parserVersion() { return "2.2.0"; }
  get parserRevisionDate() { return "2026-09-01"; }

  static get NetworkSignatures() {
    return [
      {
        ats: 'workday',
        urlRegex: /\/wday\/cxs\/[^/]+\/[^/]+\/jobs/i,
        validatePayload: (json) => json && Array.isArray(json.jobPostings)
      }
    ];
  }

  async searchJobs() {
    this.warning = null;
    const config = this.company.scraperConfig || {};
    const siteUrl = config.siteUrl || this.company.careerUrl;
    const { origin, hostname, pathname } = new URL(siteUrl);
    const tenant = hostname.split('.')[0];
    const board = pathname.replace(/^\/(?:[a-z]{2}-[A-Z]{2}\/)?/, '').split('/')[0];
    const apiUrl = config.apiUrl || origin + '/wday/cxs/' + tenant + '/' + board + '/jobs';
    const endpoint = new URL(apiUrl);
    const boardName = endpoint.pathname.split('/')[4] || board;
    const applyBaseUrl = endpoint.origin + '/en-US/' + boardName;

    // Some boards require a session cookie or a token from the landing page.
    let cookies = '';
    let csrfToken = '';
    try {
      // Never forward cookies between unrelated sites.
      if (origin !== endpoint.origin) throw new Error('Cross-origin landing page');
      const pageRes = await axios.get(siteUrl, {
        timeout: 10000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        }
      });
      const rawCookies = pageRes.headers['set-cookie'];
      if (Array.isArray(rawCookies)) {
        cookies = rawCookies.map(c => c.split(';')[0]).join('; ');
      }
      const match = String(pageRes.data).match(/(?:csrfToken|X-CALYPSO-CSRF-TOKEN|token)["']?\s*:\s*["']([^"']+)["']|calypso-csrf-token["']?\s*content=["']([^"']+)["']/i);
      csrfToken = match?.[1] || match?.[2];
    } catch {
      // Public boards may still serve the JSON feed.
    }

    const postHeaders = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
      Origin: origin,
      Referer: siteUrl,
      ...(csrfToken ? { 'X-CALYPSO-CSRF-TOKEN': csrfToken } : {}),
      ...(cookies ? { 'Cookie': cookies } : {}),
    };

    // Share one budget across searches, including duplicate listings.
    const maxJobs = 200;
    let remaining = maxJobs;
    const page = async (appliedFacets, searchText, offset) => {
      const limit = Math.min(20, remaining);
      const { data } = await this.fetch(apiUrl, {
        method: 'POST', headers: postHeaders, timeout: 15000,
        data: { appliedFacets, limit, offset, searchText },
      });
      const jobs = data?.jobPostings || data?.jobPostingsData;
      if (!Array.isArray(jobs)) throw new Error('Invalid Workday jobs response');
      return { jobs: jobs.slice(0, limit), limit, total: data.total, facets: data.facets || [] };
    };

    const india = config.country === 'IN';
    const filters = india ? indiaFilters((await page({}, '', 0)).facets, config.jobFamily) : {};
    const searches = config.searches?.length ? config.searches : [''];
    const results = new Map();
    this.searchCounts = [];
    for (const term of searches) {
      const seen = new Set();
      let total, offset = 0;
      try {
        do {
          const batch = await page(filters, term, offset);
          total ??= batch.total;
          const before = seen.size;
          for (const job of batch.jobs) {
            const key = job.externalPath || job.id || job.bulletFields?.[0];
            if (key) {
              seen.add(key);
              results.set(key, job);
            }
          }
          remaining -= batch.jobs.length;
          offset += batch.jobs.length;
          if (seen.size === before || (total == null && batch.jobs.length < batch.limit)) break;
        } while (remaining > 0 && (total == null || offset < total));
      } catch (err) {
        if (!results.size) throw err;
        this.warning = 'Partial Workday results. ' + err.message;
        this.searchCounts.push({ term, total, received: seen.size });
        break;
      }
      this.searchCounts.push({ term, total, received: seen.size });
      if (!remaining) {
        if (total == null || offset < total || term !== searches.at(-1)) {
          this.warning = 'Workday scan limited to ' + maxJobs + ' listings per company.';
        }
        break;
      }
      if (seen.size < total) this.warning ||= 'Workday returned an incomplete page sequence.';
    }
    this.completeBoard = !india && !config.searches && !this.warning && this.searchCounts[0].total === results.size;

    return [...results.values()].map(item => {
      const jobId = item.externalPath || item.bulletFields?.[0] || item.id;
      const jobUrl = item.externalPath
        ? `${applyBaseUrl}${item.externalPath}` 
        : (jobId ? `${applyBaseUrl}/job/${jobId}` : (this.company.careerUrl || apiUrl));

      return this.normalizeJob({
        title: item.title,
        location: india && !/\bIndia\b/i.test(item.locationsText)
          ? [item.locationsText, 'India'].filter(Boolean).join(', ')
          : item.locationsText || item.location || 'Remote / Global',
        jobId: jobId || `${this.company.name.toLowerCase()}-${Buffer.from(item.title || '').toString('hex').slice(0, 10)}`,
        description: item.title,
        url: jobUrl,
        postedAt: normalizeDate(item.postedOn),
        source: 'workday'
      });
    }).filter(Boolean);
  }
}

module.exports = WorkdayAdapter;
