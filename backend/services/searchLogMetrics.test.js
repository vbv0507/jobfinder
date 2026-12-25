const {
    createSearchLogAccumulator,
    addSearchLog,
    finalizeSearchLogSnapshot,
    getSearchLogSnapshot
} = require("./searchLogMetrics");
const SearchLogSnapshot = require("../models/SearchLogSnapshot");

describe("search log metric snapshots", () => {
    test("preserves numeric totals, status counts, averages, and latest-run values", () => {
        const accumulator = createSearchLogAccumulator();
        const firstRun = new Date("2026-12-10T10:00:00Z");
        const latestRun = new Date("2026-12-11T10:00:00Z");

        addSearchLog(accumulator, {
            status: "Success",
            startedAt: firstRun,
            jobsScraped: 12,
            jobsFound: 10,
            durationMs: 100,
            averageEvaluationTimeMs: 20
        });
        addSearchLog(accumulator, {
            status: "Partial Success",
            startedAt: latestRun,
            jobsScraped: 8,
            jobsFound: 6,
            durationMs: 300,
            averageEvaluationTimeMs: 40,
            blocked: 2,
            validationDropsByReason: {
                duplicate: 3,
                invalidUrl: 2,
                unknown: "not-a-number"
            }
        });
        addSearchLog(accumulator, {
            status: "Skipped",
            startedAt: new Date("2026-12-09T10:00:00Z"),
            jobsScraped: "not-a-number"
        });

        const snapshot = finalizeSearchLogSnapshot(accumulator, new Date("2026-12-11T12:00:00Z"));

        expect(snapshot.sourceLogCount).toBe(3);
        expect(snapshot.statusCounts).toEqual({
            totalRuns: 3,
            successRuns: 1,
            partialSuccessRuns: 1,
            failedRuns: 0,
            skippedRuns: 1,
            runningRuns: 0
        });
        expect(snapshot.totals.jobsScraped).toBe(20);
        expect(snapshot.totals.blocked).toBe(2);
        expect(snapshot.averages.durationMs).toBe(200);
        expect(snapshot.averages.averageEvaluationTimeMs).toBe(30);
        expect(snapshot.latestRunAt).toEqual(latestRun);
        expect(snapshot.latestRunMetrics.jobsScraped).toBe(8);
        expect(snapshot.validationDropsByReason).toEqual({ duplicate: 3, invalidUrl: 2 });
    });

    test("does not invent averages when no log has a numeric value", () => {
        const accumulator = createSearchLogAccumulator();
        addSearchLog(accumulator, { status: "Failed" });

        const snapshot = finalizeSearchLogSnapshot(accumulator);

        expect(snapshot.averages.durationMs).toBeNull();
        expect(snapshot.averageCounts.durationMs).toBeUndefined();
        expect(snapshot.totals.jobsScraped).toBe(0);
    });

    test("preserves validation reasons that contain MongoDB map-key characters", async () => {
        const reason = 'Title missing target keywords (e.g. "software engineer")';
        const record = new SearchLogSnapshot({
            _id: "search-log-history",
            active: true,
            snapshotAt: new Date("2026-12-11T12:00:00Z"),
            sourceLogCount: 1,
            backupSha256: "a".repeat(64),
            backupBytes: 10,
            validationDropsByReason: [{ reason, count: 4 }]
        });
        await record.validate();

        jest.spyOn(SearchLogSnapshot, "findById").mockReturnValue({
            lean: () => Promise.resolve({
                ...record.toObject(),
                validationDropsByReason: [{ reason, count: 4 }]
            })
        });

        const snapshot = await getSearchLogSnapshot();
        expect(snapshot.validationDropsByReason).toEqual({ [reason]: 4 });
    });
});
