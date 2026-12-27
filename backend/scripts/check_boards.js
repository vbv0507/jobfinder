// Read-only check. No database, credentials, notifications or scoring.
const companies = require('../utils/companies');
const { scrapeCompanies } = require('../services/companyScraperService');

async function main() {
  const [company, query = ''] = process.argv.slice(2);
  const selected = companies.filter(c => company
    ? c.name.toLowerCase() === company.toLowerCase()
    : c.active !== false);
  if (!selected.length) throw new Error('Company not found in utils/companies.js');

  for (const seed of selected) {
    const [result] = await scrapeCompanies([seed]);
    if (result.error) {
      console.error(seed.name, 'FAILED', result.error);
      process.exitCode = 1;
      continue;
    }
    if (result.warning) console.warn(seed.name, 'PARTIAL', result.warning);
    const matches = result.jobs.filter(job => job.title.toLowerCase().includes(query.trim().toLowerCase()));
    console.log(seed.name, matches.length, 'of', result.jobs.length);
    if (company) {
      for (const job of matches) console.log(job.title, '|', job.location, '|', job.applyLink);
    }
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
