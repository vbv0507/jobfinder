const BaseAdapter = require('../../BaseAdapter');
const { normalizeDate } = require('../../../../utils/dateNormalizer');

class SmartRecruitersAdapter extends BaseAdapter {
  get parserName() { return "SmartRecruiters API"; }
  get parserVersion() { return "1.3.0"; }
  get parserRevisionDate() { return "2026-09-01"; }

  static get NetworkSignatures() {
    return [
      {
        ats: 'smartrecruiters',
        urlRegex: /api\.smartrecruiters\.com\/v1\/companies\/[^/]+\/postings/i,
        validatePayload: (json) => json && Array.isArray(json.content)
      }
    ];
  }

  getCountryName(country = "") {
    const value = country.toLowerCase();
    if (value === "in") return "India";
    return country;
  }

  async searchJobs() {
    let url = this.company.scraperConfig?.apiUrl;
    const board = this.company.scraperConfig?.boardToken || this.company.scraperConfig?.board;
    const method = this.company.scraperConfig?.apiMethod || 'GET';
    const headers = this.company.scraperConfig?.apiHeaders;

    if (!url && board) {
      url = `https://api.smartrecruiters.com/v1/companies/${board}/postings`;
    }

    if (!url) {
      const match = this.company.careerUrl.match(/careers\.smartrecruiters\.com\/([^/?]+)/i) || 
                    this.company.careerUrl.match(/jobs\.smartrecruiters\.com\/([^/?]+)/i) ||
                    this.company.careerUrl.match(/smartrecruiters\.com\/([^/?]+)/i);
      if (match && match[1]) {
        url = `https://api.smartrecruiters.com/v1/companies/${match[1]}/postings`;
      } else {
        throw new Error(`Unable to build SmartRecruiters API URL for ${this.company.name}`);
      }
    }

    // Paginate: SmartRecruiters caps at 100 per page
    const PAGE_SIZE = 100;
    const country = this.company.scraperConfig?.country?.toLowerCase();
    let offset = 0;
    let allJobs = [];
    let totalFound = null;

    while (true) {
      const response = await this.fetch(url, { method, headers, params: { limit: PAGE_SIZE, offset, country } });
      const page = response.data?.content;
      if (!Array.isArray(page)) throw new Error('Invalid SmartRecruiters jobs response');

      if (totalFound === null) {
        totalFound = response.data?.totalFound ?? null;
      }

      allJobs = allJobs.concat(page);
      offset += PAGE_SIZE;

      // Stop if: partial page (last page), all fetched, or safety cap
      if (page.length < PAGE_SIZE) break;
      if (totalFound !== null && allJobs.length >= totalFound) break;
      if (offset >= 1000) break;
    }

    this.completeBoard = !country && totalFound === allJobs.length;
    if (totalFound > allJobs.length) this.warning = 'Partial SmartRecruiters results';
    return allJobs.map(item => this.normalizeJob({
      title: item.name,
      location: [
        item.location?.city,
        item.location?.region,
        this.getCountryName(item.location?.country),
        item.location?.remote ? "Remote" : "",
      ].filter(Boolean).join(", "),
      jobId: item.id || item.uuid || item.ref,
      description: [item.name, item.department?.label, item.location?.city, item.location?.country].filter(Boolean).join(" "),
      url: (item.company?.identifier && item.id) 
        ? `https://jobs.smartrecruiters.com/${item.company.identifier}/${item.id}` 
        : (item.ref || item.url),
      employmentType: item.typeOfEmployment?.label,
      postedAt: normalizeDate(item.releasedDate || item.updatedOn),
      source: 'smartrecruiters'
    })).filter(Boolean);
  }
}

module.exports = SmartRecruitersAdapter;
