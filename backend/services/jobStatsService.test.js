jest.mock("../models/MatchedJob", () => ({ find: jest.fn() }));
jest.mock("../models/RejectedJob", () => ({ distinct: jest.fn() }));
jest.mock("../models/RawJob", () => ({ find: jest.fn() }));

const MatchedJob = require("../models/MatchedJob");
const RejectedJob = require("../models/RejectedJob");
const RawJob = require("../models/RawJob");
const { getLifetimeStats } = require("./jobStatsService");

test("counts repeated postings once and keeps different IDs with identical titles", async () => {
    const job = { _id: 1, postingKey: "a", title: "Software Engineer", experience: "0-2 years", aiEvaluated: true };
    const jobs = [job, job, { ...job, _id: 2, postingKey: "b" }, { _id: 3, title: "Accountant" }];
    RawJob.find.mockReturnValue({ lean: () => ({ cursor: () => jobs }) });
    MatchedJob.find.mockReturnValue({ lean: () => [{ rawJob: 1 }, { rawJob: 1 }, { rawJob: 99 }] });
    RejectedJob.distinct.mockResolvedValue([1, 2]);
    const stats = await getLifetimeStats(true);
    expect(stats).toMatchObject({
        totalRawInDatabase: 3, totalScrapedLifetime: 3, totalProcessed: 2,
        totalMatchedToUser: 1, totalRejected: 1, totalSdeFresher: 2,
        totalNonSde: 1, userMatchRate: "33.33"
    });
    expect(stats.scanHistory).toBeUndefined();
});
