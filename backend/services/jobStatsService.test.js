jest.mock("../models/MatchedJob", () => ({ find: jest.fn() }));
jest.mock("../models/RejectedJob", () => ({ find: jest.fn() }));
jest.mock("../models/RawJob", () => ({ countDocuments: jest.fn() }));
jest.mock("../models/SearchLog", () => ({ aggregate: jest.fn() }));
jest.mock("./searchLogMetrics", () => ({ getSearchLogSnapshot: jest.fn() }));

const MatchedJob = require("../models/MatchedJob");
const RejectedJob = require("../models/RejectedJob");
const RawJob = require("../models/RawJob");
const SearchLog = require("../models/SearchLog");
const { getSearchLogSnapshot } = require("./searchLogMetrics");
const { getLifetimeStats } = require("./jobStatsService");

describe("lifetime job statistics", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        MatchedJob.find.mockReturnValue({
            lean: () => Promise.resolve([{
                role: "Software Engineer",
                jobDomain: "backend",
                experienceMatch: "fresher",
                status: "rejected"
            }])
        });
        RejectedJob.find.mockReturnValue({
            lean: () => Promise.resolve([{
                role: "Senior Accountant",
                experienceMatch: "5 years"
            }])
        });
        RawJob.countDocuments
            .mockResolvedValueOnce(4)
            .mockResolvedValueOnce(20);
        SearchLog.aggregate.mockResolvedValue([{ totalJobsScraped: 7, runCount: 2 }]);
        getSearchLogSnapshot.mockResolvedValue({
            active: true,
            sourceLogCount: 3,
            snapshotAt: new Date("2026-12-11T12:00:00Z"),
            totals: { jobsScraped: 5 },
            archivedJobMetrics: {
                matchedCount: 2,
                aiRejectedCount: 3,
                reviewRejectedCount: 1,
                matchedSdeFresher: 2,
                matchedSdeExp: 0,
                matchedNonSdeFresher: 0,
                matchedNonSdeExp: 0,
                rejectedSdeFresher: 0,
                rejectedSdeExp: 0,
                rejectedNonSdeFresher: 0,
                rejectedNonSdeExp: 3
            }
        });
    });

    test("combines verified archived counts with current records and scrape logs", async () => {
        const stats = await getLifetimeStats(true);

        expect(stats.scanHistory).toEqual({ recentListings: 7, recentRuns: 2, archivedListings: 5, archivedRuns: 3 });
        expect(stats.totalProcessed).toBe(7);
        expect(stats.totalRawInDatabase).toBe(20);
        expect(stats.archivedMatchedCount).toBe(2);
        expect(stats.totalScrapedLifetime).toBe(12);
        expect(stats.totalMatchedToUser).toBe(3);
        expect(stats.totalRejected).toBe(4);
        expect(stats.reviewRejectedCount).toBe(2);
        expect(stats.totalSdeFresher).toBe(3);
        expect(stats.totalNonSde).toBe(4);
        expect(stats.userMatchRate).toBe("42.86");
        expect(stats.lifetimeHistoryComplete).toBe(true);
    });
});
