const BaseAdapter = require('../../BaseAdapter');
const { normalizeDate } = require('../../../../utils/dateNormalizer');

// Amazon uses three-letter country codes and a zero-based offset.
class AmazonAdapter extends BaseAdapter {
  get parserName() { return 'Amazon Jobs API'; }
  get parserVersion() { return '1.0.0'; }
  get parserRevisionDate() { return '2026-08-19'; }

  async searchJobs() {
    const config   = this.company.scraperConfig || {};
    const apiUrl   = config.apiUrl || 'https://www.amazon.jobs/en/search.json';
    const keywords = config.keywords || 'software development engineer';
    const country = (config.country || 'IN').toUpperCase();
    const allJobs = [];
    const pageSize = 50;
    let total = Infinity;

    while (allJobs.length < total) {
      const { data } = await this.fetch(apiUrl, {
        params: {
          base_query: keywords,
          'normalized_country_code[]': country === 'IN' ? 'IND' : country,
          sort: 'relevant',
          offset: allJobs.length,
          result_limit: pageSize,
        }
      });
      if (!Array.isArray(data?.jobs)) throw new Error('Invalid Amazon search response');
      if (!data.jobs.length) break;
      total = Math.min(data.hits ?? data.jobs.length, 1000);
      allJobs.push(...data.jobs);
    }

    return allJobs.map(item => {
      const basicQuals = (item.basic_qualifications || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const preferredQuals = (item.preferred_qualifications || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const mainDesc = (item.description || item.description_short || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

      const fullDescription = [
        mainDesc,
        basicQuals ? `Basic Qualifications:\n${basicQuals}` : '',
        preferredQuals ? `Preferred Qualifications:\n${preferredQuals}` : ''
      ].filter(Boolean).join('\n\n');

      // Extract explicit years of experience from basic_qualifications
      const expMatch = basicQuals.match(/(\d+)\+?\s*years?\s*(?:of)?\s*(?:non-internship|professional|software|development|engineering|industry)?/i);
      const experience = expMatch ? `${expMatch[1]}+ years` : '';

      return this.normalizeJob({
        title         : item.title,
        location      : item.location || item.city || (item.locations || []).join(', '),
        jobId         : item.id || item.id_icims,
        experience    : experience,
        description   : fullDescription,
        url           : item.job_path ? `https://www.amazon.jobs${item.job_path}` : '',
        postedAt      : normalizeDate(item.posted_date || item.updated_time),
        employmentType: item.job_schedule_type,
        source        : 'amazon',
      });
    }).filter(Boolean);
  }
}

module.exports = AmazonAdapter;
