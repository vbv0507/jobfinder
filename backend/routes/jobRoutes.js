const express = require("express");

const {
    getRawJobs,
    getMatchedJobs,
    getJobsByView,
    getJobById,
    getGroupedJobs,
    getRejectedJobs,
    getCompleteJobs,
    getReport,
    runJobSearch,
    stopJobSearch,
    updateJobStatus,
    deleteRawJobs,
    exportJobsExcel,
    exportJobsPdf,
} = require("../controllers/jobController");

const { requireAdmin, requireExtendedViewer } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/raw", requireExtendedViewer, getRawJobs);
router.get("/matched", requireExtendedViewer, getMatchedJobs);
router.get("/rejected", requireExtendedViewer, getRejectedJobs);
router.get("/grouped", requireExtendedViewer, getGroupedJobs);
router.get("/complete", requireExtendedViewer, getCompleteJobs);
router.get("/report", requireExtendedViewer, getReport);
router.get("/export/excel", requireExtendedViewer, exportJobsExcel);
router.get("/export/pdf", requireExtendedViewer, exportJobsPdf);
router.get("/view/:view", requireExtendedViewer, getJobsByView);
router.post("/run", requireAdmin, runJobSearch);
router.post("/stop", requireAdmin, stopJobSearch);
router.patch("/:id/status", requireAdmin, updateJobStatus);
router.delete("/raw", requireAdmin, deleteRawJobs);
router.get("/:id", requireExtendedViewer, getJobById);

module.exports = router;
