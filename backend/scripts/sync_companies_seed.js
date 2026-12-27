require('dotenv').config();
const mongoose = require('mongoose');
const Company = require('../models/Company');
const companies = require('../utils/companies');
const { seedCompanies } = require('../services/companyService');

async function syncSeedCompanies() {
  const names = process.argv.slice(2);
  const activeSeeds = companies.filter(c => c.active !== false && (!names.length || names.includes(c.name)));
  if (names.some(name => !activeSeeds.some(c => c.name === name))) {
    throw new Error('Unknown or inactive company. Check the exact name in utils/companies.js');
  }
  console.log('[Sync] Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  console.log('[Sync] Connected to MongoDB.');

  if (!names.length) return seedCompanies();

  // Targeted refreshes preserve local filters and enabled state.
  for (const { name, ats, careerUrl, scraperConfig } of activeSeeds) {
    const result = await Company.updateOne({ name }, {
      $set: { ats, careerUrl, scraperConfig },
      $unset: { adapter: '' },
    });
    console.log(name, result.matchedCount ? 'refreshed' : 'not found');
  }
}

syncSeedCompanies().finally(() => mongoose.disconnect()).catch(err => {
  console.error('[Sync] Error syncing companies:', err);
  process.exit(1);
});
