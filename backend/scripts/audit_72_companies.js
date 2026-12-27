#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const pLimitModule = require('p-limit');
const pLimit = pLimitModule.default || pLimitModule;
const seedCompanies = require('../utils/companies');
const AdapterFactory = require('../services/ats/AdapterFactory');
const { applyJobFilters } = require('../services/pipeline/validationService');

const REPORT_DATE = new Date().toISOString().slice(0, 10);
const REPORT_DIR = path.join(__dirname, '..', '..', 'tmp', 'reports');
const JSON_REPORT_PATH = path.join(REPORT_DIR, `job-board-audit.json`);
const MARKDOWN_REPORT_PATH = path.join(REPORT_DIR, `job-board-audit.md`);
const CONCURRENCY = 4;
const TIMEOUT_MS = 120000;

const runWithTimeout = async (fn, timeoutMs) => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs);
    Promise.resolve()
      .then(fn)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
};

const auditSingleCompany = async (company, index, total) => {
  console.log(`[Audit ${index}/${total}] Starting: ${company.name} (${company.ats})`);
  const t0 = Date.now();

  const entry = {
    index,
    name: company.name,
    category: company.category || 'Product',
    industry: company.industry || 'Technology',
    ats: company.ats,
    careerUrl: company.careerUrl,
    scraper: {
      adapterUsed: 'Unknown',
      parserName: 'Unknown',
      parserVersion: '1.0.0',
      durationMs: 0,
      status: 'PENDING',
      rawJobsFound: 0,
      sampleJobs: [],
      error: null
    },
    validation: {
      validJobsCount: 0,
      droppedJobsCount: 0,
      droppedReasons: [],
      sampleValidJobs: []
    }
  };

  try {
    const adapter = AdapterFactory.getAdapter(company);
    entry.scraper.adapterUsed = adapter.constructor.name;
    entry.scraper.parserName = adapter.parserName || adapter.constructor.name;
    entry.scraper.parserVersion = adapter.parserVersion || '1.0.0';

    const rawJobs = await runWithTimeout(() => adapter.searchJobs(), TIMEOUT_MS);
    const jobs = Array.isArray(rawJobs) ? rawJobs : [];
    entry.scraper.durationMs = Date.now() - t0;
    entry.scraper.rawJobsFound = jobs.length;
    entry.scraper.sampleJobs = jobs.slice(0, 3).map(j => ({
      title: j.title,
      location: j.location,
      applyLink: j.applyLink,
      jobId: j.jobId,
      postedDate: j.postedDate
    }));

    const dropped = [];
    const valid = applyJobFilters(jobs, company, dropped);
    entry.validation.validJobsCount = valid.length;
    entry.validation.droppedJobsCount = dropped.length;
    entry.validation.droppedReasons = [...new Set(dropped.map(d => d.reason))];
    entry.validation.sampleValidJobs = valid.slice(0, 3).map(j => ({
      title: j.title,
      location: j.location,
      applyLink: j.applyLink
    }));

    entry.scraper.status = jobs.length ? 'SUCCESS' : 'ZERO_JOBS';
    if (adapter.searchCounts) entry.scraper.searchCounts = adapter.searchCounts;
    if (adapter.warning) {
      entry.scraper.status = 'PARTIAL';
      entry.scraper.warning = adapter.warning;
    }
  } catch (err) {
    entry.scraper.durationMs = Date.now() - t0;
    entry.scraper.status = 'ERROR';
    entry.scraper.error = err.message || String(err);
  }

  console.log(`[Audit ${index}/${total}] ${entry.name}: ${entry.scraper.status} (${entry.scraper.rawJobsFound} raw, ${entry.validation.validJobsCount} valid in ${entry.scraper.durationMs}ms)`);
  return entry;
};

const buildMarkdownReport = (results) => {
  const lines = [];
  lines.push('# Automated job board audit');
  lines.push('');
  lines.push(`- **Audit Date**: ${REPORT_DATE}`);
  lines.push(`- **Total Seeded Active Companies Audited**: ${results.length}`);
  lines.push(`- **Companies returning jobs**: ${results.filter(r => r.scraper.rawJobsFound > 0).length}`);
  lines.push(`- **Flagged partial**: ${results.filter(r => r.scraper.status === 'PARTIAL').length}`);
  lines.push(`- **Companies with Scraper Errors**: ${results.filter(r => r.scraper.status === 'ERROR').length}`);
  lines.push(`- **Total Raw Jobs Discovered Across Active Companies**: ${results.reduce((acc, r) => acc + r.scraper.rawJobsFound, 0)}`);
  lines.push(`- **Total Filter-Validated Jobs**: ${results.reduce((acc, r) => acc + r.validation.validJobsCount, 0)}`);
  lines.push('');
  lines.push('Counts are from automated requests. Workday scans up to 200 listings per company. Limits per search are 150 for Eightfold, 300 for IBM and 1,000 for Amazon and SmartRecruiters.');
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('## Results by company');
  lines.push('');

  results.forEach((r) => {
    lines.push(`### ${r.index}. ${r.name}`);
    lines.push(`- **Industry / Category**: ${r.industry} (${r.category})`);
    lines.push(`- **ATS Provider**: \`${r.ats}\``);
    lines.push(`- **Career Website**: [${r.careerUrl}](${r.careerUrl})`);
    lines.push(`- **Scraper Execution**:`);
    lines.push(`  - **Adapter Used**: \`${r.scraper.adapterUsed}\` (\`${r.scraper.parserName}\` v${r.scraper.parserVersion})`);
    lines.push(`  - **Scraper Status**: **${r.scraper.status}** (${r.scraper.durationMs}ms)`);
    lines.push(`  - **Raw Jobs Scraped**: **${r.scraper.rawJobsFound}**`);
    if (r.scraper.sampleJobs.length > 0) {
      lines.push(`  - **Sample Scraped Jobs**:`);
      r.scraper.sampleJobs.forEach(sj => {
        lines.push(`    - *${sj.title}* — Location: \`${sj.location || 'Remote/Global'}\` | [Job Link](${sj.applyLink || r.careerUrl})`);
      });
    }
    lines.push(`- **Pipeline Validation**:`);
    lines.push(`  - **Valid Jobs (Passed Filters)**: **${r.validation.validJobsCount}**`);
    lines.push(`  - **Dropped Jobs Count**: ${r.validation.droppedJobsCount}`);
    if (r.validation.droppedReasons.length > 0) {
      lines.push(`  - **Drop Reasons**: ${r.validation.droppedReasons.slice(0, 3).join('; ')}`);
    }
    if (r.scraper.warning) lines.push('- Warning — ' + r.scraper.warning);
    if (r.scraper.error) lines.push('- Error — ' + r.scraper.error);
    lines.push('');
  });

  return lines.join('\n');
};

const main = async () => {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const activeCompanies = seedCompanies.filter(c => c.active !== false);
  console.log(`[Audit] Auditing all ${activeCompanies.length} active seeded companies...`);

  const limit = pLimit(CONCURRENCY);
  const positions = pLimit(1);
  const results = [];
  let completed = 0;

  const tasks = activeCompanies.map((company, i) => limit(async () => {
    const run = () => auditSingleCompany(company, i + 1, activeCompanies.length);
    const result = await (company.ats === 'pcsx' ? positions(run) : run());
    results[i] = result;
    completed++;
    console.log(`[Audit Progress] Completed ${completed}/${activeCompanies.length}`);
  }));

  await Promise.all(tasks);

  const reportData = {
    generatedAt: new Date().toISOString(),
    totalCompanies: results.length,
    successCount: results.filter(r => r.scraper.status === 'SUCCESS').length,
    partialCount: results.filter(r => r.scraper.status === 'PARTIAL').length,
    errorCount: results.filter(r => r.scraper.status === 'ERROR').length,
    companies: results
  };

  fs.writeFileSync(JSON_REPORT_PATH, JSON.stringify(reportData, null, 2));
  fs.writeFileSync(MARKDOWN_REPORT_PATH, buildMarkdownReport(results));

  console.log(`\n========================================`);
  console.log(`Audit Complete!`);
  console.log(`JSON Report: ${JSON_REPORT_PATH}`);
  console.log(`Markdown Report: ${MARKDOWN_REPORT_PATH}`);
  console.log(`Total Companies: ${reportData.totalCompanies}`);
  console.log(`Success: ${reportData.successCount} / ${reportData.totalCompanies}`);
  console.log(`Partial: ${reportData.partialCount}`);
  console.log(`Errors: ${reportData.errorCount}`);
  console.log(`========================================\n`);
};

main().catch(err => {
  console.error('[Audit] Fatal error:', err);
  process.exit(1);
});
