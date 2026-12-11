const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const readline = require("node:readline");
const { once } = require("node:events");
const { EJSON } = require("bson");
require("dotenv").config({ quiet: true });

const mongoose = require("mongoose");
const SearchLog = require("../models/SearchLog");
const SearchLogSnapshot = require("../models/SearchLogSnapshot");
const PipelineLock = require("../models/PipelineLock");
const MatchedJob = require("../models/MatchedJob");
const RejectedJob = require("../models/RejectedJob");
const { classifyJob } = require("../services/jobStatsService");
const {
    createSearchLogAccumulator,
    addSearchLog,
    finalizeSearchLogSnapshot
} = require("../services/searchLogMetrics");

const ROOT = path.resolve(__dirname, "..");
const SEARCH_LOG_BACKUP_PATH = path.join(ROOT, "searchlogs-backup-2026-12-11.jsonl");
const REJECTED_JOBS_BACKUP_PATH = path.join(ROOT, "rejected-jobs-backup-2026-12-11.jsonl");
const REJECTED_JOBS_BACKUP_SHA256 = "e3aa66d7f348ad5561d6dc2695dec5d40eca0ae361d56ba1f9d5be4dd1b58334";
const SNAPSHOT_ID = "search-log-history";
const PIPELINE_LOCK_ID = "global_pipeline_lock";
const ARCHIVE_RUNNER = "SearchLogArchive";
const PIPELINE_LOCK_MS = 180 * 60 * 1000;

async function hashFile(filePath) {
    const hash = crypto.createHash("sha256");
    for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk);
    return hash.digest("hex");
}

async function writeLine(stream, value) {
    if (!stream.write(`${EJSON.stringify(value, { relaxed: false })}\n`)) {
        await new Promise((resolve, reject) => {
            const cleanup = () => {
                stream.removeListener("drain", onDrain);
                stream.removeListener("error", onError);
            };
            const onDrain = () => {
                cleanup();
                resolve();
            };
            const onError = (error) => {
                cleanup();
                reject(error);
            };
            stream.once("drain", onDrain);
            stream.once("error", onError);
        });
    }
}

async function acquirePipelineLock() {
    const now = new Date();
    await PipelineLock.updateOne(
        { lockId: PIPELINE_LOCK_ID },
        { $setOnInsert: { status: "Idle", startedAt: null, runner: "none", expiresAt: null } },
        { upsert: true }
    );

    const lock = await PipelineLock.findOneAndUpdate(
        {
            lockId: PIPELINE_LOCK_ID,
            $or: [
                { status: "Idle" },
                { expiresAt: { $lt: now } }
            ]
        },
        {
            $set: {
                status: "Running",
                startedAt: now,
                runner: ARCHIVE_RUNNER,
                expiresAt: new Date(now.getTime() + PIPELINE_LOCK_MS)
            }
        },
        { returnDocument: "after" }
    );

    if (!lock) throw new Error("The scraper is running; retry after it finishes.");
    return now;
}

async function releasePipelineLock(lockStartedAt) {
    if (!lockStartedAt) return;
    await PipelineLock.updateOne(
        {
            lockId: PIPELINE_LOCK_ID,
            runner: ARCHIVE_RUNNER,
            startedAt: lockStartedAt
        },
        {
            $set: {
                status: "Idle",
                startedAt: null,
                runner: "none",
                expiresAt: null
            }
        }
    );
}

async function summarizePreviouslyArchivedJobs() {
    if (!fs.existsSync(REJECTED_JOBS_BACKUP_PATH)) {
        throw new Error("The verified rejected-jobs backup is required to preserve lifetime dashboard counts.");
    }
    const digest = await hashFile(REJECTED_JOBS_BACKUP_PATH);
    if (digest !== REJECTED_JOBS_BACKUP_SHA256) {
        throw new Error("The rejected-jobs backup checksum does not match; refusing to create lifetime metrics.");
    }

    const counts = {
        matchedjobs: 0,
        rejectedjobs: 0
    };
    const metrics = {
        matchedCount: 0,
        aiRejectedCount: 0,
        reviewRejectedCount: 0,
        matchedSdeFresher: 0,
        matchedSdeExp: 0,
        matchedNonSdeFresher: 0,
        matchedNonSdeExp: 0,
        rejectedSdeFresher: 0,
        rejectedSdeExp: 0,
        rejectedNonSdeFresher: 0,
        rejectedNonSdeExp: 0
    };
    let expectedCounts = null;
    const input = fs.createReadStream(REJECTED_JOBS_BACKUP_PATH, { encoding: "utf8" });
    const lines = readline.createInterface({ input, crlfDelay: Infinity });
    let lineNumber = 0;

    for await (const line of lines) {
        lineNumber += 1;
        const item = EJSON.parse(line);
        if (lineNumber === 1) {
            if (item.kind !== "manifest") throw new Error("Rejected-jobs backup manifest is invalid.");
            expectedCounts = item.expected;
            continue;
        }
        if (item.kind !== "document") continue;
        if (item.collection !== MatchedJob.collection.name && item.collection !== RejectedJob.collection.name) {
            throw new Error("Rejected-jobs backup contains an unexpected collection.");
        }

        const isMatched = item.collection === MatchedJob.collection.name;
        const category = isMatched ? "matched" : "rejected";
        const classified = classifyJob(item.document);
        const bucket = `${category}${classified.isSde ? "Sde" : "NonSde"}${classified.isFresher ? "Fresher" : "Exp"}`;

        counts[item.collection] += 1;
        metrics[isMatched ? "matchedCount" : "aiRejectedCount"] += 1;
        if (isMatched && item.document.status === "rejected") metrics.reviewRejectedCount += 1;
        metrics[bucket] += 1;
    }

    if (!expectedCounts ||
        counts[MatchedJob.collection.name] !== expectedCounts[MatchedJob.collection.name] ||
        counts[RejectedJob.collection.name] !== expectedCounts[RejectedJob.collection.name]) {
        throw new Error("Rejected-jobs backup record counts do not match its manifest.");
    }
    return metrics;
}

async function createVerifiedSearchLogBackup() {
    const expectedCount = await SearchLog.countDocuments();
    if (expectedCount === 0) throw new Error("No SearchLog documents exist to archive.");

    if (fs.existsSync(SEARCH_LOG_BACKUP_PATH)) {
        const reuseHash = process.argv
            .find((argument) => argument.startsWith("--reuse-backup-sha256="))
            ?.slice("--reuse-backup-sha256=".length)
            .toLowerCase();
        const backupHash = await hashFile(SEARCH_LOG_BACKUP_PATH);
        if (!reuseHash || backupHash !== reuseHash) {
            throw new Error("SearchLog backup exists; pass its verified SHA-256 with --reuse-backup-sha256 to reuse it.");
        }

        const { documentCount, summary } = await verifySearchLogBackup(expectedCount);
        if (documentCount !== expectedCount) {
            throw new Error(`Existing SearchLog backup count mismatch; expected ${expectedCount}, verified ${documentCount}.`);
        }
        return {
            expectedCount,
            summary,
            backupHash,
            backupBytes: fs.statSync(SEARCH_LOG_BACKUP_PATH).size
        };
    }

    const fileDescriptor = fs.openSync(SEARCH_LOG_BACKUP_PATH, "wx");
    const output = fs.createWriteStream(SEARCH_LOG_BACKUP_PATH, { fd: fileDescriptor });
    let savedCount = 0;

    try {
        await writeLine(output, {
            kind: "manifest",
            format: "MongoDB Extended JSON Lines",
            sourceCollection: SearchLog.collection.name,
            expectedDocumentCount: expectedCount,
            createdAt: new Date()
        });

        const cursor = mongoose.connection.db.collection(SearchLog.collection.name).find({}).batchSize(200);
        try {
            for await (const document of cursor) {
                await writeLine(output, {
                    kind: "document",
                    collection: SearchLog.collection.name,
                    document
                });
                savedCount += 1;
            }
        } finally {
            await cursor.close();
        }

        output.end();
        await once(output, "finish");
        const { documentCount, summary } = await verifySearchLogBackup(expectedCount);
        if (savedCount !== expectedCount || documentCount !== expectedCount) {
            throw new Error(`SearchLog backup count mismatch; expected ${expectedCount}, wrote ${savedCount}, verified ${documentCount}.`);
        }

        const backupHash = await hashFile(SEARCH_LOG_BACKUP_PATH);
        return {
            expectedCount,
            summary,
            backupHash,
            backupBytes: fs.statSync(SEARCH_LOG_BACKUP_PATH).size
        };
    } catch (error) {
        await new Promise(resolve => output.destroy(resolve));
        if (fs.existsSync(SEARCH_LOG_BACKUP_PATH)) fs.unlinkSync(SEARCH_LOG_BACKUP_PATH);
        throw error;
    }
}

async function verifySearchLogBackup(expectedCount) {
    const input = fs.createReadStream(SEARCH_LOG_BACKUP_PATH, { encoding: "utf8" });
    const lines = readline.createInterface({ input, crlfDelay: Infinity });
    let manifest = null;
    let documentCount = 0;
    const accumulator = createSearchLogAccumulator();

    for await (const line of lines) {
        const item = EJSON.parse(line);
        if (!manifest) {
            if (item.kind !== "manifest" ||
                item.sourceCollection !== SearchLog.collection.name ||
                item.expectedDocumentCount !== expectedCount) {
                throw new Error("SearchLog backup manifest is invalid.");
            }
            manifest = item;
            continue;
        }
        if (item.kind !== "document" || item.collection !== SearchLog.collection.name) {
            throw new Error("SearchLog backup contains an unexpected record.");
        }
        addSearchLog(accumulator, item.document);
        documentCount += 1;
    }

    if (!manifest || manifest.expectedDocumentCount !== expectedCount) {
        throw new Error("SearchLog backup manifest count mismatch.");
    }
    return {
        documentCount,
        summary: finalizeSearchLogSnapshot(
            accumulator,
            manifest.createdAt ? new Date(manifest.createdAt) : new Date()
        )
    };
}

async function main() {
    if (!process.argv.includes("--confirm")) {
        throw new Error("Run this only after the updated dashboard is deployed: node scripts/archive_search_logs.js --confirm");
    }
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required.");
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 20000 });
    let lockStartedAt = null;

    try {
        const existingSnapshot = await SearchLogSnapshot.findById(SNAPSHOT_ID);
        if (existingSnapshot?.active) {
            throw new Error("A SearchLog snapshot already exists; refusing to overwrite it.");
        }
        if (existingSnapshot) {
            const remainingCount = await SearchLog.countDocuments();
            if (remainingCount !== 0) {
                throw new Error("An incomplete SearchLog snapshot exists while logs remain; inspect the backup before retrying.");
            }
            const { documentCount: verifiedCount } = await verifySearchLogBackup(existingSnapshot.sourceLogCount);
            const backupHash = await hashFile(SEARCH_LOG_BACKUP_PATH);
            const backupBytes = fs.statSync(SEARCH_LOG_BACKUP_PATH).size;
            if (verifiedCount !== existingSnapshot.sourceLogCount ||
                backupHash !== existingSnapshot.backupSha256 ||
                backupBytes !== existingSnapshot.backupBytes) {
                throw new Error("The existing SearchLog backup does not match the saved snapshot.");
            }
            const activation = await SearchLogSnapshot.updateOne(
                { _id: SNAPSHOT_ID, active: false },
                { $set: { active: true } }
            );
            if (activation.matchedCount !== 1) {
                throw new Error("The incomplete SearchLog snapshot could not be activated.");
            }
            console.log(JSON.stringify({
                snapshotActivated: true,
                archivedSearchLogs: existingSnapshot.sourceLogCount,
                remainingSearchLogs: remainingCount
            }));
            return;
        }

        lockStartedAt = await acquirePipelineLock();
        const archivedJobMetrics = await summarizePreviouslyArchivedJobs();
        const { expectedCount, summary, backupHash, backupBytes } = await createVerifiedSearchLogBackup();

        const snapshot = new SearchLogSnapshot({
            _id: SNAPSHOT_ID,
            active: false,
            backupSha256: backupHash,
            backupBytes,
            ...summary,
            validationDropsByReason: Object.entries(summary.validationDropsByReason)
                .map(([reason, count]) => ({ reason, count })),
            archivedJobMetrics
        });
        await snapshot.save();

        const savedSnapshot = await SearchLogSnapshot.findById(SNAPSHOT_ID).lean();
        if (!savedSnapshot || savedSnapshot.sourceLogCount !== expectedCount || savedSnapshot.active) {
            throw new Error("Numeric snapshot verification failed; SearchLog documents were not removed.");
        }

        const deleteResult = await SearchLog.deleteMany({});
        const remainingCount = await SearchLog.countDocuments();
        if (deleteResult.deletedCount !== expectedCount || remainingCount !== 0) {
            throw new Error(`SearchLog deletion was incomplete; deleted ${deleteResult.deletedCount}, remaining ${remainingCount}.`);
        }

        const activation = await SearchLogSnapshot.updateOne(
            { _id: SNAPSHOT_ID, active: false },
            { $set: { active: true } }
        );
        if (activation.matchedCount !== 1) {
            throw new Error("SearchLog metrics were archived, but the numeric snapshot could not be activated.");
        }

        console.log(JSON.stringify({
            backup: path.basename(SEARCH_LOG_BACKUP_PATH),
            backupBytes,
            backupSha256: backupHash,
            archivedSearchLogs: expectedCount,
            snapshotAt: summary.snapshotAt,
            statusCounts: summary.statusCounts,
            jobsScraped: summary.totals.jobsScraped || 0,
            jobsEvaluated: summary.totals.jobsEvaluated || 0,
            archivedMatchedJobs: archivedJobMetrics.matchedCount,
            archivedAiRejectedJobs: archivedJobMetrics.aiRejectedCount,
            remainingSearchLogs: remainingCount
        }));
    } finally {
        try {
            if (lockStartedAt) await releasePipelineLock(lockStartedAt);
        } finally {
            await mongoose.disconnect();
        }
    }
}

main().catch((error) => {
    const message = String(error.message || error).replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, "[redacted MongoDB URI]");
    console.error(`${error.name || "Error"}: ${message}`);
    process.exitCode = 1;
});
