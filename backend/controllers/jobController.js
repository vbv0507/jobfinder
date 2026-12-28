const { eligibleMatches } = require('../services/eligibleMatches');
const mongoose = require("mongoose");
const RawJob = require("../models/RawJob");
const MatchedJob = require("../models/MatchedJob");
const RejectedJob = require("../models/RejectedJob");
const Company = require("../models/Company");
const { getCompanyLogo } = require("../utils/companyBranding");

const runSearch = require("../cron/jobSearchCron");
const {
    generateReport,
    generateGroupedReport,
    generateMatchedCompanyReport,
} = require("../services/reportService");
const { invalidateAnalyticsCache } = require("../services/analyticsService");
const pipelineState = require("../services/pipelineState");
const { logAuditAction } = require("../services/auditService");
const CacheManager = require("../services/cacheManager");
const { fetchJobsByScope, generateExcelBuffer, generatePdfBuffer } = require("../services/exportService");
const { sendServerError } = require("../utils/controllerResponses");

const sendError = sendServerError;

const getRawJobs = async (req, res) => {
    try {
        const jobs = await RawJob.find().sort({ scrapedAt: -1 });
        res.status(200).json({
            success: true,
            count: jobs.length,
            jobs,
        });
    } catch (error) {
        sendError(res, error);
    }
};

const getMatchedJobs = async (req, res) => {
    try {
        const jobs = await MatchedJob.find().populate("company", "name").sort({ score: -1 });
        res.status(200).json({
            success: true,
            count: jobs.length,
            jobs,
        });
    } catch (error) {
        sendError(res, error);
    }
};

const attachLogo = (job) => {
    const companyName = job.company?.name || "Unknown";
    return {
        ...job,
        logoUrl: job.company?.logo || getCompanyLogo(companyName)
    };
};

const getRejectedJobs = async (req, res) => {
    try {
        const jobs = await RejectedJob.find()
            .populate("company", "name logo domain")
            .populate("rawJob")
            .sort({ score: -1, lastScrapedAt: -1 })
            .lean();

        res.status(200).json({
            success: true,
            count: jobs.length,
            jobs: jobs.map(attachLogo),
        });
    } catch (error) {
        sendError(res, error);
    }
};

const getJobsByView = async (req, res) => {
    try {
        const view = String(req.params.view || "").toLowerCase();
        let filter;
        let sort;
        let populateRaw = false;

        if (view === "matched") {
            filter = {};
        } else if (view === "saved") {
            filter = { status: "saved" };
            sort = { score: -1 };
        } else if (view === "applied") {
            filter = { status: "applied" };
            sort = { appliedAt: -1 };
        } else if (view === "rejected") {
            filter = { status: "rejected" };
            sort = { updatedAt: -1 };
        } else if (view === "local") {
            filter = { status: "new", provider: /^local/i };
            sort = { score: -1 };
        } else if (view === "closed") {
            filter = {
                $or: [
                    { jobStatus: "Closed" },
                    { isActive: false },
                    { closedAt: { $exists: true, $ne: null } }
                ]
            };
            sort = { closedAt: -1, updatedAt: -1 };
            populateRaw = true;
        } else {
            return res.status(400).json({ success: false, message: "Unknown job view" });
        }

        if (req.query.company) {
            const escaped = String(req.query.company).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const matches = await Company.find({ name: new RegExp(escaped, "i") }, "_id").lean();
            filter.company = { $in: matches.map((c) => c._id) };
        }

        if (view === 'matched') {
            const jobs = await eligibleMatches(filter.company);
            res.set('Cache-Control', 'private, no-store');
            return res.json({ success: true, count: jobs.length, jobs: jobs.map(attachLogo) });
        }

        let query = MatchedJob.find(filter).populate("company", "name logo").sort(sort);
        if (populateRaw) query = query.populate("rawJob", "scrapedAt postedAt");
        const jobs = await query.lean();

        res.status(200).json({
            success: true,
            count: jobs.length,
            jobs: jobs.map(attachLogo),
        });
    } catch (error) {
        sendError(res, error);
    }
};

const getJobById = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid job ID" });
        }
        const job = await MatchedJob.findById(req.params.id).populate("company", "name logo").lean();
        if (!job) {
            return res.status(404).json({ success: false, message: "Job not found" });
        }
        res.status(200).json({
            success: true,
            job: attachLogo(job),
        });
    } catch (error) {
        sendError(res, error);
    }
};

const getGroupedJobs = async (req, res) => {
    try {
        const jobs = await generateGroupedReport();
        res.status(200).json({
            success: true,
            jobs,
        });
    } catch (error) {
        sendError(res, error);
    }
};

const getCompleteJobs = async (req, res) => {
    try {
        
        const jobs = await generateMatchedCompanyReport();
        res.status(200).json({
            success: true,
            jobs,
        });
    } catch (error) {
        sendError(res, error);
    }
};

const getReport = async (req, res) => {
    try {
        const jobs = await generateReport();
        res.status(200).json({
            success: true,
            count: jobs.length,
            jobs,
        });
    } catch (error) {
        sendError(res, error);
    }
};

const runJobSearch = async (req, res) => {
    try {
        if (pipelineState.running) {
            console.log(`[Controller] 409 Conflict: Pipeline is already running.`);
            await logAuditAction(req, 'Pipeline Trigger', 'Skipped - Already running');
            return res.status(409).json({
                success: false,
                message: "Pipeline is already running."
            });
        }

        const { isSuperAdminUser } = require("../middleware/authMiddleware");
        const User = require("../models/User");
        const isSuperAdmin = isSuperAdminUser(req.user);

        // Calculate today's date in IST (YYYY-MM-DD)
        const now = new Date();
        const istOffset = 5.5 * 60 * 60 * 1000;
        const istDateStr = new Date(now.getTime() + istOffset).toISOString().split('T')[0];

        if (!isSuperAdmin && req.user && req.user._id) {
            const user = await User.findById(req.user._id);
            if (user) {
                const isSameDay = user.lastPipelineRunDate === istDateStr;
                const runsToday = isSameDay ? (user.dailyPipelineRuns || 0) : 0;

                if (runsToday >= 1) {
                    return res.status(429).json({
                        success: false,
                        limitReached: true,
                        message: "Daily Pipeline Run Limit Reached (1/1 used today). Your run limit resets at midnight IST. (Super-Admin vbvrai1407 has unlimited runs)."
                    });
                }

                user.dailyPipelineRuns = runsToday + 1;
                user.lastPipelineRunDate = istDateStr;
                user.lastPipelineRunAt = now;
                await user.save();
            }
        }

        const force = req.query.force === 'true' || (req.body && (req.body.force === true || req.body.force === 'true'));
        
        // Start async execution
        runSearch(`Manual (${req.user?.fullName || req.user?.email || 'User'})`, force).catch(e => console.error("Manual pipeline failed", e));
        
        await logAuditAction(req, 'Pipeline Trigger', `Success by ${req.user?.email || 'User'}`);
        
        res.status(202).json({
            success: true,
            message: "Job search started",
            runsRemaining: isSuperAdmin ? "Unlimited" : 0
        });
    } catch (error) {
        sendError(res, error);
    }
};

const stopJobSearch = async (req, res) => {
    try {
        if (!pipelineState.running) {
            return res.status(400).json({ success: false, message: "Pipeline is not currently running." });
        }
        pipelineState.cancel();
        await logAuditAction(req, 'Pipeline Cancel', 'Success');
        res.status(200).json({ success: true, message: "Cancellation requested." });
    } catch (error) {
        sendError(res, error);
    }
};

const updateJobStatus = async (req, res) => {
    try {
        const { status, notes } = req.body;
        const updateData = { $set: {} };
        const pushData = { timeline: { status, date: new Date() } };

        if (status) {
            updateData.$set.status = status;
            if (status === "applied") {
                updateData.$set.appliedAt = new Date();
            }
        }
        
        if (notes !== undefined) {
            updateData.$set.notes = notes;
        }

        const job = await MatchedJob.findByIdAndUpdate(
            req.params.id,
            { ...updateData, $push: pushData },
            { returnDocument: "after" }
        );

        if (!job) {
            return res.status(404).json({ success: false, message: "Job not found" });
        }

        CacheManager.invalidate();
        invalidateAnalyticsCache();

        res.status(200).json({ success: true, job });
    } catch (error) {
        sendError(res, error);
    }
};

const deleteRawJobs = async (req, res) => {
    try {
        const result = await RawJob.deleteMany({});
        await logAuditAction(req, 'Raw DB Delete', `Success - Deleted ${result.deletedCount}`);
        res.status(200).json({
            success: true,
            message: "All raw jobs deleted",
            deletedCount: result.deletedCount,
        });
    } catch (error) {
        sendError(res, error);
    }
};

const exportJobsExcel = async (req, res) => {
    try {
        const scope = (req.query.scope || 'all').toLowerCase();
        const jobs = await fetchJobsByScope(scope, req.query);
        const rawBuffer = await generateExcelBuffer(jobs, scope);
        const buffer = Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer);

        const filename = `RoleNova_${scope}_jobs_${new Date().toISOString().slice(0, 10)}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Length', buffer.length);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        return res.status(200).end(buffer);
    } catch (error) {
        console.error("[Export Excel Error]:", error);
        return res.status(500).json({ success: false, message: "Excel export failed: " + error.message });
    }
};

const exportJobsPdf = async (req, res) => {
    try {
        const scope = (req.query.scope || 'all').toLowerCase();
        const jobs = await fetchJobsByScope(scope, req.query);
        const rawBuffer = await generatePdfBuffer(jobs, scope);
        const buffer = Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer);

        const filename = `RoleNova_${scope}_jobs_${new Date().toISOString().slice(0, 10)}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Length', buffer.length);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        return res.status(200).end(buffer);
    } catch (error) {
        console.error("[Export PDF Error]:", error);
        return res.status(500).json({ success: false, message: "PDF export failed: " + error.message });
    }
};

module.exports = {
    getRawJobs,
    getMatchedJobs,
    getJobsByView,
    getJobById,
    getGroupedJobs,
    getCompleteJobs,
    getReport,
    getRejectedJobs,
    runJobSearch,
    stopJobSearch,
    updateJobStatus,
    deleteRawJobs,
    exportJobsExcel,
    exportJobsPdf,
};
