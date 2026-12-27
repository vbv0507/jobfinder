const MatchedJob = require("../models/MatchedJob");
const RawJob = require("../models/RawJob");
const Company = require("../models/Company");
const pipelineState = require("./pipelineState");
const SearchLog = require("../models/SearchLog");
const { getLifetimeStats } = require("./jobStatsService");
const { getActiveSearchLogSnapshot } = require("./searchLogMetrics");

let cachedAnalyticsData = null;
let lastAnalyticsCacheTime = 0;
let cachedSnapshotVersion = null;
const ANALYTICS_CACHE_TTL = 30 * 1000; // 30 seconds

function invalidateAnalyticsCache() {
    cachedAnalyticsData = null;
    lastAnalyticsCacheTime = 0;
    cachedSnapshotVersion = null;
}

const getAnalyticsData = async (force = false) => {
    try {
        const searchLogSnapshot = await getActiveSearchLogSnapshot();
        const snapshotVersion = searchLogSnapshot
            ? `${new Date(searchLogSnapshot.snapshotAt).getTime()}:${searchLogSnapshot.active}`
            : "none";
        if (!force &&
            cachedAnalyticsData &&
            cachedSnapshotVersion === snapshotVersion &&
            (Date.now() - lastAnalyticsCacheTime < ANALYTICS_CACHE_TTL)) {
            return cachedAnalyticsData;
        }
        
        const getISTStartOfDay = () => {
            const now = new Date();
            const istTime = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
            const utcMidnight = new Date(Date.UTC(istTime.getUTCFullYear(), istTime.getUTCMonth(), istTime.getUTCDate()));
            return new Date(utcMidnight.getTime() - (5.5 * 60 * 60 * 1000));
        };
        const startOfDay = getISTStartOfDay();
        
        const rawJobsToday = await RawJob.countDocuments({ scrapedAt: { $gte: startOfDay } });
        const newJobsToday = await RawJob.countDocuments({ createdAt: { $gte: startOfDay } });
        const pendingRawQueue = await RawJob.countDocuments({ aiEvaluated: { $ne: true } });
        const rawJobsCount = pendingRawQueue;
        const totalRawArchive = await RawJob.countDocuments();
        
        const matchedJobsCount = await MatchedJob.countDocuments();
        
        
        const aiEvaluatedCount = await RawJob.countDocuments({ aiEvaluated: true });
        
        const newJobsCount = await MatchedJob.countDocuments({ status: "new" });
        const savedJobsCount = await MatchedJob.countDocuments({ status: "saved" });
        const appliedJobsCount = await MatchedJob.countDocuments({ status: "applied" });
        const rejectedJobsCount = await MatchedJob.countDocuments({ status: "rejected" });

        const companiesMonitored = await Company.countDocuments({ active: true });

        
        const companyDistribution = await MatchedJob.aggregate([
            {
                $lookup: {
                    from: "companies",
                    localField: "company",
                    foreignField: "_id",
                    as: "companyInfo"
                }
            },
            { $unwind: "$companyInfo" },
            { $group: { _id: "$companyInfo.name", count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 10 }
        ]);

        
        const scoreDistribution = await MatchedJob.aggregate([
            {
                $bucket: {
                    groupBy: "$score",
                    boundaries: [0, 40, 60, 80, 101],
                    default: "Other",
                    output: { count: { $sum: 1 } }
                }
            }
        ]);

        
        const statusDistribution = await MatchedJob.aggregate([
            { $group: { _id: "$status", count: { $sum: 1 } } }
        ]);

        
        const evaluationDistribution = await MatchedJob.aggregate([
            { $group: { _id: "$evaluatedBy", count: { $sum: 1 } } }
        ]);
        
        
        const domainDistribution = await MatchedJob.aggregate([
            { $group: { _id: "$jobDomain", count: { $sum: 1 } } },
            { $match: { _id: { $ne: null } } },
            { $sort: { count: -1 } },
            { $limit: 5 }
        ]);

        const aiProviderStats = await MatchedJob.aggregate([
            { $match: { provider: { $exists: true } } },
            { $group: {
                _id: "$provider",
                count: { $sum: 1 },
                avgTime: { $avg: "$evaluationTimeMs" },
                fallbacks: { $sum: { $cond: [{ $gt: ["$fallbackCount", 0] }, 1, 0] } }
            }}
        ]);
        
        let totalAiEvaluations = 0;
        let totalAiTime = 0;
        let totalFallbacks = 0;
        
        aiProviderStats.forEach(stat => {
            totalAiEvaluations += stat.count;
            totalAiTime += (stat.avgTime * stat.count);
            totalFallbacks += stat.fallbacks;
        });
        
        const aiMetrics = {
            geminiUsage: aiProviderStats.find(s => s._id === 'gemini')?.count || 0,
            groqUsage: aiProviderStats.find(s => s._id === 'groq')?.count || 0,
            localUsage: aiProviderStats.find(s => s._id === 'local')?.count || 0,
            averageEvaluationTimeMs: totalAiEvaluations > 0 ? Math.round(totalAiTime / totalAiEvaluations) : 0,
            fallbackPercentage: totalAiEvaluations > 0 ? Math.round((totalFallbacks / totalAiEvaluations) * 100) : 0,
            providerStats: aiProviderStats
        };

        
        const sevenDaysAgo = getISTStartOfDay();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

        const [rawDaily, matchedDaily, searchLogDaily] = await Promise.all([
            RawJob.aggregate([
                { $match: { scrapedAt: { $gte: sevenDaysAgo } } },
                {
                    $group: {
                        _id: { $dateToString: { format: "%Y-%m-%d", date: "$scrapedAt", timezone: "+05:30" } },
                        jobsFound: { $sum: 1 }
                    }
                },
                { $sort: { _id: 1 } }
            ]),
            MatchedJob.aggregate([
                { $match: { createdAt: { $gte: sevenDaysAgo } } },
                {
                    $group: {
                        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "+05:30" } },
                        jobsMatched: { $sum: 1 }
                    }
                },
                { $sort: { _id: 1 } }
            ]),
            SearchLog.aggregate([
                { $match: { createdAt: { $gte: sevenDaysAgo }, status: { $in: ["Success", "Partial Success"] } } },
                {
                    $group: {
                        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "+05:30" } },
                        jobsFound: { $max: { $ifNull: ["$jobsScraped", "$jobsFound"] } },
                        jobsMatched: { $max: { $ifNull: ["$jobsMatched", 0] } }
                    }
                },
                { $sort: { _id: 1 } }
            ])
        ]);

        const rawMap = new Map(rawDaily.map(d => [d._id, d.jobsFound]));
        const matchMap = new Map(matchedDaily.map(d => [d._id, d.jobsMatched]));
        const logMap = new Map(searchLogDaily.map(d => [d._id, d.jobsFound]));

        const dailyTrend = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date(startOfDay);
            d.setDate(d.getDate() - i);
            const istDate = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
            const dateStr = istDate.toISOString().split('T')[0];
            
            const rawCount = rawMap.get(dateStr) || 0;
            const logCount = logMap.get(dateStr) || 0;
            const foundCount = Math.max(rawCount, logCount);
            const matchedCount = matchMap.get(dateStr) || 0;

            dailyTrend.push({
                _id: dateStr,
                jobsFound: foundCount,
                jobsMatched: matchedCount
            });
        }
        
        const globalSearchLogStats = await SearchLog.aggregate([
            {
                $group: {
                    _id: null,
                    totalRuns: { $sum: 1 },
                    successRuns: { $sum: { $cond: [{ $eq: ["$status", "Success"] }, 1, 0] } },
                    failedRuns: { $sum: { $cond: [{ $eq: ["$status", "Failed"] }, 1, 0] } },
                    skippedRuns: { $sum: { $cond: [{ $eq: ["$status", "Skipped"] }, 1, 0] } },
                    totalJobsArchived: { $sum: "$jobsArchived" },
                    totalJobsRefreshed: { $sum: "$jobsRefreshed" },
                    totalDuplicatePrevention: { $sum: "$duplicatePreventionCount" },
                    avgEvaluationTime: { $avg: "$averageEvaluationTimeMs" },
                    avgMetadataRefreshTime: { $avg: "$averageMetadataRefreshTimeMs" },
                    avgRuntime: { $avg: "$durationMs" },
                    avgJobsFound: { $avg: "$jobsFound" },
                    avgMatches: { $avg: "$jobsMatched" },
                    totalParserOutdated: { $sum: "$parserOutdated" },
                    totalAtsChanged: { $sum: "$atsChanged" },
                    totalHttpFailed: { $sum: "$httpFailed" },
                    totalBlocked: { $sum: "$blocked" },
                    totalRetriedSuccessfully: { $sum: "$retriedSuccessfully" },
                    totalJobsScraped: { $sum: "$jobsScraped" },
                    totalJobsEvaluated: { $sum: "$jobsEvaluated" },
                    totalDuplicates: { $sum: "$duplicates" },
                    totalValidationDrops: { $sum: "$validationDrops" }
                }
            }
        ]);
        const systemMetrics = globalSearchLogStats.length > 0 ? globalSearchLogStats[0] : {};
        const historicalSearchMetrics = searchLogSnapshot ? {
            snapshotAt: searchLogSnapshot.snapshotAt,
            sourceLogCount: searchLogSnapshot.sourceLogCount,
            statusCounts: searchLogSnapshot.statusCounts,
            totals: searchLogSnapshot.totals,
            averages: searchLogSnapshot.averages,
            averageCounts: searchLogSnapshot.averageCounts,
            validationDropsByReason: searchLogSnapshot.validationDropsByReason,
            latestRunAt: searchLogSnapshot.latestRunAt,
            latestRunMetrics: searchLogSnapshot.latestRunMetrics,
            archivedJobMetrics: searchLogSnapshot.archivedJobMetrics
        } : null;
        
        const lastSuccess = await SearchLog.findOne({ status: { $in: ["Success", "Partial Success"] } }).sort({ completedAt: -1 });
        const latestRun = await SearchLog.findOne({ status: { $ne: "Running" } }).sort({ startedAt: -1, createdAt: -1 }).lean();
        const latest = latestRun || {};
        const latestCompaniesScanned = latest.companiesScanned || latest.totalCompanies || 0;
        const latestSuccessfulCompanies = latest.successfulCompanies || 0;
        const latestFailedCompanies = latest.failedCompanies || 0;
        const latestCachedCompanies = latest.skippedRuns || 0;

        // --- Daily Digest & Verification Metrics ---
        const todayJobs = await MatchedJob.find({ createdAt: { $gte: startOfDay } }).populate('rawJob').exec();
        
        let atsMatchesToday = 0;
        let telegramMatchesToday = 0;
        
        todayJobs.forEach(job => {
            if (job.rawJob && (job.rawJob.sources?.length > 0 || job.rawJob.sourceChannel)) {
                telegramMatchesToday++;
            } else {
                atsMatchesToday++;
            }
        });

        const verifiedGemini = await MatchedJob.countDocuments({ provider: 'gemini', needsReEvaluation: { $ne: true } });
        const verifiedGroq = await MatchedJob.countDocuments({ provider: 'groq', needsReEvaluation: { $ne: true } });

        const pendingLocal = await MatchedJob.countDocuments({ $or: [{ provider: { $regex: /^local/i } }, { needsReEvaluation: true }] });
        
        const lastSentJob = await MatchedJob.findOne({ emailSent: true }).sort({ emailSentAt: -1 }).lean();
        const dailyDigestSent = lastSentJob && lastSentJob.emailSentAt && new Date(lastSentJob.emailSentAt) >= startOfDay;
        const dailyDigestSentTime = lastSentJob ? lastSentJob.emailSentAt : null;
        // -------------------------------------------

        const lifetimeStats = await getLifetimeStats();

        const sdeMarketDistribution = [
            { _id: "SDE Fresher", count: lifetimeStats.totalSdeFresher },
            { _id: "SDE · Other or unknown experience", count: lifetimeStats.totalSdeExp },
            { _id: "Non-SDE / Other", count: lifetimeStats.totalNonSde }
        ];

        const userMatchDistribution = [
            { _id: "SDE Fresher", count: lifetimeStats.userMatchedSdeFresher },
            { _id: "SDE · Other or unknown experience", count: lifetimeStats.userMatchedSdeExp },
            { _id: "Non-SDE / Other", count: lifetimeStats.userMatchedNonSde }
        ];

        const analyticsResult = {
            stats: {
                companiesMonitored,
                rawJobsCount,
                rawJobsToday,
                newJobsToday,
                aiEvaluatedCount,
                matchedJobsCount,
                newJobsCount,
                savedJobsCount,
                appliedJobsCount,
                rejectedJobsCount,
                totalJobsArchived: systemMetrics.totalJobsArchived || 0,
                totalJobsRefreshed: systemMetrics.totalJobsRefreshed || 0,
                totalDuplicatePrevention: systemMetrics.totalDuplicatePrevention || 0,
                avgEvaluationTimeMs: Math.round(systemMetrics.avgEvaluationTime || 0),
                avgMetadataRefreshTimeMs: Math.round(systemMetrics.avgMetadataRefreshTime || 0),
                avgRuntimeMs: Math.round(systemMetrics.avgRuntime || 0),
                avgJobsFound: Math.round(systemMetrics.avgJobsFound || 0),
                avgMatches: Math.round(systemMetrics.avgMatches || 0),
                successRate: latestCompaniesScanned > 0 ? Math.round((latestSuccessfulCompanies / latestCompaniesScanned) * 100) : null,
                failureRate: latestCompaniesScanned > 0 ? Math.round((latestFailedCompanies / latestCompaniesScanned) * 100) : null,
                skippedRuns: latestCachedCompanies,
                lastSuccessfulRun: lastSuccess ? lastSuccess.completedAt : null,
                nextScheduledRun: pipelineState.nextRunTime,
                atsMatchesToday,
                telegramMatchesToday,
                verifiedGemini,
                verifiedGroq,

                pendingLocal,
                dailyDigestSent,
                dailyDigestSentTime,

                // Lifetime & SDE Market Stats
                totalRawInDatabase: totalRawArchive,
                scanHistory: lifetimeStats.scanHistory,
                totalProcessed: lifetimeStats.totalProcessed,
                totalRejected: lifetimeStats.totalRejected,
                archivedMatchedCount: lifetimeStats.archivedMatchedCount,
                totalScrapedLifetime: lifetimeStats.totalScrapedLifetime,
                cumulativeScrapedRuns: lifetimeStats.cumulativeScrapedRuns,
                totalMatchedToUser: lifetimeStats.totalMatchedToUser,
                totalSdeFresher: lifetimeStats.totalSdeFresher,
                totalSdeExp: lifetimeStats.totalSdeExp,
                totalNonSde: lifetimeStats.totalNonSde,
                userMatchedSdeFresher: lifetimeStats.userMatchedSdeFresher,
                userMatchedSdeExp: lifetimeStats.userMatchedSdeExp,
                userMatchedNonSde: lifetimeStats.userMatchedNonSde,
                lifetimeHistoryComplete: lifetimeStats.lifetimeHistoryComplete,
                lifetimeSnapshotAt: lifetimeStats.lifetimeSnapshotAt,
                sdeMarketShare: lifetimeStats.sdeMarketShare,
                fresherPercentageOfSde: lifetimeStats.fresherPercentageOfSde,
                userMatchRate: lifetimeStats.userMatchRate
            },
            lifetime: lifetimeStats,
            systemMetrics,
            historicalSearchMetrics,
            metrics: {
                "Actually Scraped": latestCompaniesScanned,
                "Cached Companies": latestCachedCompanies,
                "Successful Companies": latestSuccessfulCompanies,
                "Failed Companies": latestFailedCompanies,
                "Recovered Nodes": latest.retriedSuccessfully || 0,
                "Raw Jobs": latest.jobsScraped ?? latest.jobsFound ?? latest.totalJobs ?? 0,
                "New Jobs Today": newJobsToday,
                "Matched Jobs": latest.jobsMatched || latest.matchedJobs || 0,
                "AI Evaluations": latest.aiEvaluations || latest.jobsEvaluated || aiEvaluatedCount || 0,
                "Parser Failures": latest.parserOutdated || 0,
                "Validation Failures": latest.validationDrops || 0,
                "ATS Changed": latest.atsChanged || 0,
                "Cloudflare Blocks": latest.blocked || 0,
                "Average Runtime": latestRun ? latest.durationMs : null,
                "Average Company Time": latestRun ? latest.averageCompanyTime : null,
                "Axios Requests": latest.axiosSuccessCount || 0,
                "Puppeteer Fallbacks": latest.puppeteerFallbackCount || 0,
                "Headers Sanitized": latest.headerSanitizedCount || 0
            },
            charts: {
                companyDistribution,
                scoreDistribution,
                statusDistribution,
                evaluationDistribution,
                domainDistribution,
                dailyTrend,
                sdeMarketDistribution,
                userMatchDistribution
            },
            aiMetrics
        };

        cachedAnalyticsData = analyticsResult;
        lastAnalyticsCacheTime = Date.now();
        cachedSnapshotVersion = snapshotVersion;

        return analyticsResult;
    } catch (error) {
        console.error("Analytics Error:", error);
        if (cachedAnalyticsData) return cachedAnalyticsData;
        throw error;
    }
};

module.exports = {
    getAnalyticsData,
    invalidateAnalyticsCache
};
