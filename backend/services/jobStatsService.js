const MatchedJob = require("../models/MatchedJob");
const RejectedJob = require("../models/RejectedJob");
const RawJob = require("../models/RawJob");
let cachedStats = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 60 * 1000; // 1 minute in-memory cache

const SDE_REGEX = /sde|software|developer|backend|frontend|fullstack|full-stack|web|engineer|node|react|java|python|golang|c\+\+|api|cloud|devops|data engineer|systems engineer|programmer/i;
const FRESHER_REGEX = /0-|0 to|0-1|0-2|0 - 1|0 - 2|fresher|intern|graduate|entry|trainee|2024|2025|2026|2027|^0\s*y|associate|junior/i;

function classifyJob(job) {
    const title = (job.role || job.title || "").toLowerCase();
    const exp = (job.experienceMatch || job.experience || "").toLowerCase();
    const reason = (job.reason || "").toLowerCase();
    const domain = (job.jobDomain || "").toLowerCase();

    const isSde = SDE_REGEX.test(title) || domain.includes("backend") || domain.includes("frontend") || domain.includes("fullstack") || domain.includes("sde");

    const isFresher = FRESHER_REGEX.test(exp) || FRESHER_REGEX.test(title) || /fresher|intern|entry level|0-1|0-2|new grad/i.test(reason);
    return { isSde, isFresher };
}

// Archived run totals have no posting IDs, so they cannot be deduplicated.
async function computeLifetimeStats() {
    const [matches, rejections] = await Promise.all([
        MatchedJob.find({ rawJob: { $ne: null } }, "rawJob status").lean(),
        RejectedJob.distinct("rawJob", { rawJob: { $ne: null } })
    ]);
    const statuses = new Map(matches.map(job => [String(job.rawJob), job.status]));
    const rejected = new Set(rejections.map(String));
    const seen = new Set();
    const all = { fresher: 0, otherSde: 0, nonSde: 0 };
    const matched = { ...all };
    let totalProcessed = 0, totalRejected = 0, reviewRejectedCount = 0;
    const jobs = RawJob.find({}, "postingKey title experience aiEvaluated").lean().cursor({ batchSize: 2000 });
    for await (const job of jobs) {
        const id = String(job._id);
        const key = job.postingKey || id;
        if (seen.has(key)) continue;
        seen.add(key);

        const { isSde, isFresher } = classifyJob(job);
        const group = !isSde ? "nonSde" : isFresher ? "fresher" : "otherSde";
        all[group]++;
        if (job.aiEvaluated) totalProcessed++;
        if (statuses.has(id)) {
            matched[group]++;
            if (statuses.get(id) === "rejected") reviewRejectedCount++;
        } else if (rejected.has(id)) totalRejected++;
    }

    const totalMatched = matched.fresher + matched.otherSde + matched.nonSde;
    const totalSde = all.fresher + all.otherSde;
    return {
        lifetimeHistoryComplete: false,
        lifetimeSnapshotAt: null,
        totalProcessed,
        totalScrapedLifetime: seen.size,
        totalRawInDatabase: seen.size,
        rawQueueCount: seen.size - totalProcessed,
        totalMatchedToUser: totalMatched,
        totalRejected,
        reviewRejectedCount,
        totalSde,
        totalSdeFresher: all.fresher,
        totalSdeExp: all.otherSde,
        totalNonSde: all.nonSde,
        userMatchedSdeFresher: matched.fresher,
        userMatchedSdeExp: matched.otherSde,
        userMatchedNonSde: matched.nonSde,
        sdeMarketShare: seen.size ? Math.round(totalSde * 100 / seen.size) : 0,
        fresherPercentageOfSde: totalSde ? Math.round(all.fresher * 100 / totalSde) : 0,
        userMatchRate: seen.size ? (totalMatched * 100 / seen.size).toFixed(2) : null,
        lastCalculatedAt: new Date()
    };
}

let pending;
async function getLifetimeStats(force = false) {
    if (!force && cachedStats && Date.now() - lastCacheTime < CACHE_TTL_MS) return cachedStats;
    if (!pending) {
        pending = computeLifetimeStats().then(stats => {
            lastCacheTime = Date.now();
            cachedStats = stats;
            return stats;
        }).finally(() => { pending = null; });
    }
    return pending;
}

module.exports = { getLifetimeStats, classifyJob };
