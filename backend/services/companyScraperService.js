const AdapterFactory = require("./ats/AdapterFactory");

const normalizeCompany = (input) => {
  if (!input || typeof input !== "object") {
    throw new TypeError("Each company must be an object");
  }

  const name = input.name || input.companyName || input.company;
  const careerUrl = input.careerUrl || input.careerPageUrl || input.careersUrl || input.url;

  if (!name) {
    throw new Error("Company name is required");
  }
  if (!careerUrl) {
    throw new Error(`Career page URL is required for ${name}`);
  }

  return {
    ...input,
    name,
    careerUrl,
    ats: input.ats || input.scraperConfig?.ats || "custom",
  };
};

const scrapeCompanies = async (companies) => {
  if (!Array.isArray(companies)) {
    throw new TypeError("Companies must be provided as an array");
  }

  const results = [];

  for (const [index, input] of companies.entries()) {
    let company;

    try {
      company = normalizeCompany(input);
      const adapter = AdapterFactory.getAdapter(company);
      const jobs = await adapter.searchJobs();
      if (!Array.isArray(jobs)) {
        throw new TypeError(`Scraper returned an invalid jobs result for ${company.name}`);
      }

      results.push({
        name: company.name,
        careerUrl: company.careerUrl,
        adapter: adapter.constructor.name,
        jobs,
        warning: adapter.warning,
        error: null,
      });
    } catch (error) {
      results.push({
        name: company?.name || input?.name || input?.companyName || `Company ${index + 1}`,
        careerUrl: company?.careerUrl || input?.careerUrl || input?.careerPageUrl || input?.careersUrl || input?.url || null,
        adapter: null,
        jobs: [],
        error: error.message,
      });
    }
  }

  return results;
};

module.exports = { scrapeCompanies };
