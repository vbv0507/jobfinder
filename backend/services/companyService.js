const Company = require("../models/Company");
const companies = require("../utils/companies");

// Store filters on the company document for the search pipeline.
const normalizeSeedCompany = (company) => {
    const scraperConfig = company.scraperConfig || {};

    return {
        ...company,
        targetLocations: company.targetLocations?.length
            ? company.targetLocations
            : (scraperConfig.allowedLocations || []),
        targetKeywords: company.targetKeywords?.length
            ? company.targetKeywords
            : (scraperConfig.targetKeywords || []),
        excludedKeywords: company.excludedKeywords?.length
            ? company.excludedKeywords
            : (scraperConfig.excludedKeywords || []),
    };
};

const seedCompanies = async () => {
    for (const seedCompany of companies) {
        const company = normalizeSeedCompany(seedCompany);
        const updateDoc = {
            $set: { ...company, isSeedCompany: true }
        };

        // If no explicit adapter override in seed data, unset any stale adapter field from Mongo
        if (!company.adapter) {
            updateDoc.$unset = { adapter: "" };
        }

        await Company.findOneAndUpdate(
            { name: company.name },
            updateDoc,
            { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
        );
    }

    // Retire only managed seeds. Keep custom companies and job history intact.
    const activeSeedNames = companies.filter(c => c.active !== false).map(c => c.name);
    await Company.updateMany(
        {
            name: { $nin: activeSeedNames },
            isSeedCompany: true
        },
        { $set: { active: false, isSeedCompany: false } }
    );

    console.log(`[Seed] Companies Seeded Successfully: ${companies.length} (${activeSeedNames.length} active)`);

    return companies.length;
};

module.exports = {
    seedCompanies
};
