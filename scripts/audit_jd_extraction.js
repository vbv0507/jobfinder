require("dotenv").config();

const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const Company = require("../models/Company");
const AdapterFactory = require("../services/ats/AdapterFactory");
const { fetchJobDescription, getDescriptionQuality } = require("../services/jobDescriptionService");

const PER_COMPANY_TIMEOUT_MS = Number(process.env.JD_AUDIT_COMPANY_TIMEOUT_MS || 45000);
const AUDIT_CONCURRENCY = Math.max(1, Number(process.env.JD_AUDIT_CONCURRENCY || 3));

const overlapRatio = (left = "", right = "") => {
  const normalize = (value) => new Set(String(value).toLowerCase().match(/[a-z]{4,}/g) || []);
  const leftWords = normalize(left);
  const rightWords = normalize(right);
  if (!leftWords.size || !rightWords.size) return 0;
  const overlap = [...leftWords].filter((word) => rightWords.has(word)).length;
  return Math.round((overlap / leftWords.size) * 100);
};

const getVerdict = ({ scraperQuality, officialQuality, overlapPercent }) => {
  if (!scraperQuality.isUsable && officialQuality.isUsable) return "RECOVERED_FROM_OFFICIAL_DETAIL_PAGE";
  if (scraperQuality.isUsable && !officialQuality.isUsable) return "SCRAPER_JD_VALID_OFFICIAL_PAGE_UNAVAILABLE";
  if (!scraperQuality.isUsable && !officialQuality.isUsable) return "JD_NOT_RECOVERED";
  return overlapPercent >= 60 ? "MATCHES_OFFICIAL_DETAIL_PAGE" : "SCRAPER_JD_DIFFERS_FROM_OFFICIAL_PAGE";
};

async function auditCompany(company) {
  const startedAt = Date.now();
  const adapter = AdapterFactory.getAdapter(company);

  try {
    const jobs = await adapter.searchJobs();
    if (!jobs.length) {
      return { company: company.name, ats: company.ats, jobsFound: 0, verdict: "NO_JOBS_RETURNED" };
    }

    // One current job per company is enough to verify that this company's adapter
    // and detail-page route work without hammering every careers website.
    const job = jobs[0];
    const scrapedDescription = job.description || "";
    const scraperQuality = getDescriptionQuality(job);
    // Always fetch the official detail URL, including when the adapter already
    // returned a full description. This keeps the report a real comparison.
    const officialDescription = await fetchJobDescription(job.applyLink || job.url);
    const officialQuality = getDescriptionQuality({ ...job, description: officialDescription });
    const overlapPercent = overlapRatio(scrapedDescription, officialDescription);

    return {
      company: company.name,
      ats: company.ats,
      jobsFound: jobs.length,
      title: job.title,
      scrapedChars: scraperQuality.chars,
      officialPageChars: officialQuality.chars,
      overlapPercent,
      scraperDescriptionUsable: scraperQuality.isUsable,
      officialDescriptionUsable: officialQuality.isUsable,
      verdict: getVerdict({ scraperQuality, officialQuality, overlapPercent }),
      durationMs: Date.now() - startedAt,
      reason: officialQuality.isUsable ? "" : "Official detail page did not provide a usable job description",
    };
  } catch (error) {
    return {
      company: company.name,
      ats: company.ats,
      jobsFound: 0,
      verdict: "AUDIT_ERROR",
      reason: error.message,
      durationMs: Date.now() - startedAt,
    };
  }
}

const withTimeout = (promise, companyName) => Promise.race([
  promise,
  new Promise((resolve) => setTimeout(() => resolve({
    company: companyName,
    verdict: "AUDIT_TIMEOUT",
    reason: `Exceeded ${PER_COMPANY_TIMEOUT_MS}ms audit limit`,
  }), PER_COMPANY_TIMEOUT_MS)),
]);

const buildReport = (results, companiesAudited) => {
  const summary = results.reduce((counts, result) => {
    counts[result.verdict] = (counts[result.verdict] || 0) + 1;
    return counts;
  }, {});
  return { auditedAt: new Date().toISOString(), companiesAudited, completed: results.length, summary, results };
};

async function runAudit() {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 30000 });
  const companies = await Company.find({ active: true }).sort({ name: 1 }).lean();
  const limitIndex = process.argv.indexOf("--limit");
  const limit = limitIndex >= 0 ? Number(process.argv[limitIndex + 1]) : companies.length;
  const selectedCompanies = companies.slice(0, Number.isFinite(limit) && limit > 0 ? limit : companies.length);
  const results = [];
  const reportPath = path.join(__dirname, "..", "reports", "jd-extraction-audit.json");
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });

  console.log(`[JD Audit] Checking ${selectedCompanies.length} active companies with ${AUDIT_CONCURRENCY} workers. No LLM calls and no database writes.`);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < selectedCompanies.length) {
      const index = nextIndex++;
      const company = selectedCompanies[index];
      const result = await withTimeout(auditCompany(company), company.name);
      results.push(result);
      fs.writeFileSync(reportPath, JSON.stringify(buildReport(results, selectedCompanies.length), null, 2));
      console.log(`[${index + 1}/${selectedCompanies.length}] ${result.company}: ${result.verdict} (${result.scrapedChars || 0} → ${result.officialPageChars || 0} chars)`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AUDIT_CONCURRENCY, selectedCompanies.length) }, worker));

  const { summary } = buildReport(results, selectedCompanies.length);
  fs.writeFileSync(reportPath, JSON.stringify(buildReport(results, selectedCompanies.length), null, 2));
  console.log("\n[JD Audit Summary]", summary);
  console.log(`[JD Audit] Report written to ${reportPath}`);
  console.table(results.map(({ company, ats, title, scrapedChars, officialPageChars, overlapPercent, scraperDescriptionUsable, officialDescriptionUsable, verdict, reason }) => ({
    company, ats, title, scrapedChars, officialPageChars, overlapPercent, scraperDescriptionUsable, officialDescriptionUsable, verdict, reason,
  })));

  await mongoose.disconnect();
  if (Object.keys(summary).some((key) => key === "AUDIT_ERROR")) process.exitCode = 1;
}

runAudit().catch(async (error) => {
  console.error("[JD Audit] Failed:", error);
  await mongoose.disconnect();
  process.exit(1);
});
