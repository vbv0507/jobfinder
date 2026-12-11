const mongoose = require("mongoose");

const numericMap = () => ({
    type: Map,
    of: Number,
    default: () => new Map()
});

const searchLogSnapshotSchema = new mongoose.Schema({
    _id: { type: String, default: "search-log-history" },
    active: { type: Boolean, default: false },
    snapshotAt: { type: Date, required: true },
    sourceLogCount: { type: Number, required: true, min: 0 },
    backupSha256: { type: String, required: true },
    backupBytes: { type: Number, required: true, min: 0 },
    statusCounts: numericMap(),
    totals: numericMap(),
    averages: numericMap(),
    averageCounts: numericMap(),
    validationDropsByReason: numericMap(),
    latestRunAt: Date,
    latestRunMetrics: numericMap(),
    archivedJobMetrics: numericMap()
}, { versionKey: false });

module.exports = mongoose.model("SearchLogSnapshot", searchLogSnapshotSchema);
