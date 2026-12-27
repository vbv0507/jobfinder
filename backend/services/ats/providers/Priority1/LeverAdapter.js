const BaseAdapter = require('../../BaseAdapter');
const { normalizeDate } = require('../../../../utils/dateNormalizer');

class LeverAdapter extends BaseAdapter {
  get parserName() { return "Lever API"; }
  get parserVersion() { return "1.2.0"; }
  get parserRevisionDate() { return "2026-09-01"; }

  static get NetworkSignatures() {
    return [
      {
        ats: 'lever',
        urlRegex: /api\.lever\.co\/v0\/postings\/[^/?]+/i,
        validatePayload: (json) => Array.isArray(json) && json[0] && json[0].id
      }
    ];
  }

  async searchJobs() {
    let url = this.company.scraperConfig?.apiUrl;
    const board = this.company.scraperConfig?.boardToken || this.company.scraperConfig?.board;
    const method = this.company.scraperConfig?.apiMethod || 'GET';
    const headers = this.company.scraperConfig?.apiHeaders;
    const data = this.company.scraperConfig?.apiPayload || null;
    
    if (!url && board) {
      url = `https://api.lever.co/v0/postings/${board}?mode=json`;
    }

    if (!url) {
      const match = this.company.careerUrl.match(/jobs\.lever\.co\/([^/?]+)/i);
      if (match && match[1]) {
        url = `https://api.lever.co/v0/postings/${match[1]}?mode=json`;
      } else {
        throw new Error(`Unable to build Lever API URL for ${this.company.name}`);
      }
    }

    const response = await this.fetch(url, { method, headers, data });
    if (!Array.isArray(response.data)) throw new Error('Invalid Lever jobs response');
    const jobsFromApi = response.data;

    this.completeBoard = !new URL(url).searchParams.has('limit');
    return jobsFromApi.map(item => {
      const lists = (item.lists || []).map(l => `${l.text || ""} ${l.content || ""}`).join(" ");

      return this.normalizeJob({
        title: item.text,
        location: item.categories?.location || "Remote",
        jobId: item.id?.toString(),
        description: [item.descriptionPlain, lists, item.categories?.team, item.categories?.commitment].filter(Boolean).join(" "),
        url: item.hostedUrl || item.applyUrl,
        employmentType: item.categories?.commitment,
        postedAt: normalizeDate(item.createdAt),
        source: 'lever'
      });
    }).filter(Boolean);
  }
}

module.exports = LeverAdapter;
