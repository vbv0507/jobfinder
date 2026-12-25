const SUM_FIELDS = [
    "companiesScanned",
    "jobsFound",
    "jobsMatched",
    "jobsArchived",
    "jobsRefreshed",
    "duplicatePreventionCount",
    "totalCompanies",
    "successfulCompanies",
    "failedCompanies",
    "totalJobs",
    "newJobs",
    "aiEvaluations",
    "skippedRuns",
    "companiesWithJobs",
    "companiesWithoutJobs",
    "parserOutdated",
    "atsChanged",
    "httpFailed",
    "blocked",
    "retriedSuccessfully",
    "axiosSuccessCount",
    "puppeteerFallbackCount",
    "headerSanitizedCount",
    "jobsScraped",
    "jobsSaved",
    "jobsEvaluated",
    "validationDrops",
    "matchedJobs",
    "duplicates",
    "geminiCount",
    "geminiSuccess",
    "geminiFailed",
    "geminiFallbacks",
    "groqCount",
    "groqSuccess",
    "groqFailed",
    "groqFallbacks",
    "zaiCount",
    "zaiSuccess",
    "zaiFailed",
    "zaiFallbacks",
    "localCount",
    "localSuccess"
];

const AVERAGE_FIELDS = [
    "durationMs",
    "averageEvaluationTimeMs",
    "averageMetadataRefreshTimeMs",
    "averageCompanyTime",
    "averageAiTime",
    "jobsFound",
    "jobsMatched"
];

const LATEST_RUN_FIELDS = [
    "companiesScanned",
    "totalCompanies",
    "successfulCompanies",
    "failedCompanies",
    "skippedRuns",
    "jobsScraped",
    "jobsFound",
    "jobsMatched",
    "jobsSaved",
    "aiEvaluations",
    "jobsEvaluated",
    "parserOutdated",
    "validationDrops",
    "atsChanged",
    "httpFailed",
    "blocked",
    "retriedSuccessfully",
    "durationMs",
    "averageCompanyTime",
    "averageEvaluationTimeMs",
    "averageMetadataRefreshTimeMs",
    "axiosSuccessCount",
    "puppeteerFallbackCount",
    "headerSanitizedCount"
];

const STATUS_FIELDS = {
    Success: "successRuns",
    "Partial Success": "partialSuccessRuns",
    Failed: "failedRuns",
    Skipped: "skippedRuns",
    Running: "runningRuns"
};

const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);

function createSearchLogAccumulator() {
    return {
        sourceLogCount: 0,
        statusCounts: {
            totalRuns: 0,
            successRuns: 0,
            partialSuccessRuns: 0,
            failedRuns: 0,
            skippedRuns: 0,
            runningRuns: 0
        },
        totals: Object.fromEntries(SUM_FIELDS.map((field) => [field, 0])),
        averageSums: {},
        averageCounts: {},
        validationDropsByReason: {},
        latestRunAt: null,
        latestRunMetrics: {}
    };
}

function addSearchLog(accumulator, log) {
    accumulator.sourceLogCount += 1;
    accumulator.statusCounts.totalRuns += 1;

    const statusField = STATUS_FIELDS[log.status];
    if (statusField) accumulator.statusCounts[statusField] += 1;

    for (const field of SUM_FIELDS) {
        if (isFiniteNumber(log[field])) {
            accumulator.totals[field] = (accumulator.totals[field] || 0) + log[field];
        }
    }

    for (const field of AVERAGE_FIELDS) {
        if (isFiniteNumber(log[field])) {
            accumulator.averageSums[field] = (accumulator.averageSums[field] || 0) + log[field];
            accumulator.averageCounts[field] = (accumulator.averageCounts[field] || 0) + 1;
        }
    }

    for (const [reason, count] of Object.entries(log.validationDropsByReason || {})) {
        if (isFiniteNumber(count)) {
            accumulator.validationDropsByReason[reason] =
                (accumulator.validationDropsByReason[reason] || 0) + count;
        }
    }

    const runAt = log.startedAt || log.createdAt || log.runDate;
    const runTime = runAt ? new Date(runAt) : null;
    const latestTime = accumulator.latestRunAt ? new Date(accumulator.latestRunAt) : null;
    if (runTime && Number.isFinite(runTime.getTime()) && (!latestTime || runTime > latestTime)) {
        accumulator.latestRunAt = runTime;
        accumulator.latestRunMetrics = Object.fromEntries(
            LATEST_RUN_FIELDS
                .filter((field) => isFiniteNumber(log[field]))
                .map((field) => [field, log[field]])
        );
    }
}

function finalizeSearchLogSnapshot(accumulator, snapshotAt = new Date()) {
    const averages = {};
    for (const field of AVERAGE_FIELDS) {
        const count = accumulator.averageCounts[field] || 0;
        averages[field] = count > 0 ? accumulator.averageSums[field] / count : null;
    }

    return {
        snapshotAt,
        sourceLogCount: accumulator.sourceLogCount,
        statusCounts: { ...accumulator.statusCounts },
        totals: { ...accumulator.totals },
        averages,
        averageCounts: { ...accumulator.averageCounts },
        validationDropsByReason: { ...accumulator.validationDropsByReason },
        latestRunAt: accumulator.latestRunAt,
        latestRunMetrics: { ...accumulator.latestRunMetrics }
    };
}

function toPlainNumericMap(value) {
    const entries = value instanceof Map ? Array.from(value.entries()) : Object.entries(value || {});
    return Object.fromEntries(entries.filter(([, metric]) => isFiniteNumber(metric)));
}

function toValidationDropReasonMap(value) {
    if (!Array.isArray(value)) return toPlainNumericMap(value);

    return Object.fromEntries(value
        .filter((entry) => typeof entry.reason === "string" && isFiniteNumber(entry.count))
        .map((entry) => [entry.reason, entry.count]));
}

async function getSearchLogSnapshot() {
    const SearchLogSnapshot = require("../models/SearchLogSnapshot");
    const snapshot = await SearchLogSnapshot.findById("search-log-history").lean();
    if (!snapshot) return null;

    return {
        ...snapshot,
        statusCounts: toPlainNumericMap(snapshot.statusCounts),
        totals: toPlainNumericMap(snapshot.totals),
        averages: toPlainNumericMap(snapshot.averages),
        averageCounts: toPlainNumericMap(snapshot.averageCounts),
        validationDropsByReason: toValidationDropReasonMap(snapshot.validationDropsByReason),
        latestRunMetrics: toPlainNumericMap(snapshot.latestRunMetrics),
        archivedJobMetrics: toPlainNumericMap(snapshot.archivedJobMetrics)
    };
}

async function getActiveSearchLogSnapshot() {
    const snapshot = await getSearchLogSnapshot();
    return snapshot?.active ? snapshot : null;
}

module.exports = {
    SUM_FIELDS,
    AVERAGE_FIELDS,
    LATEST_RUN_FIELDS,
    createSearchLogAccumulator,
    addSearchLog,
    finalizeSearchLogSnapshot,
    getSearchLogSnapshot,
    getActiveSearchLogSnapshot
};
