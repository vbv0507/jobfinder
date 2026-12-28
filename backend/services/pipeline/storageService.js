const { requiredYears } = require("./validationService");
const { postingKey } = require("../../utils/postingKey");
const crypto = require("crypto");
const RawJob = require("../../models/RawJob");
const MatchedJob = require("../../models/MatchedJob");
const RejectedJob = require("../../models/RejectedJob");
const SearchLog = require("../../models/SearchLog");
const TelegramChannel = require("../../models/TelegramChannel");
const { normalizeDate } = require("../../utils/dateNormalizer");

const MATCH_THRESHOLD = Number(process.env.MATCH_THRESHOLD || 70);

const savePreFilteredRejection = async (rawJob, company, job, reason) => {
  const evaluatedAt = new Date();

  rawJob.aiEvaluated = true;
  rawJob.aiMatched = false;
  rawJob.aiEvaluatedAt = evaluatedAt;
  await rawJob.save();

  await RejectedJob.findOneAndUpdate(
    { $or: [{ rawJob: rawJob._id }, { postingKey: postingKey(company._id, job) }] },
    {
      $set: {
        postingKey: postingKey(company._id, job),
        rawJob: rawJob._id,
        company: company._id,
        role: job.title,
        location: job.location,
        score: 0,
        suitable: false,
        reason: `Pre-AI Heuristic Filter: ${reason}`,
        primaryReasons: [reason],
        evaluatedBy: "HeuristicFilter",
        provider: "pre-filter",
        model: "heuristic",
        applyLink: job.applyLink,
        postedAt: normalizeDate(job.postedAt),
        lastScrapedAt: evaluatedAt,
        lastAIEvaluation: evaluatedAt,
        jobStatus: "Open",
        isActive: true,
      },
    },
    { upsert: true },
  );

  // Do not erase an application the user has already acted on, but remove an
  // obsolete open recommendation when the same job no longer fits the profile.
  await MatchedJob.deleteOne({ rawJob: rawJob._id, status: "new" });
};

const saveRawJob = async (company, job, stats = null) => {
  const saveStartTime = performance.now();
  const key = postingKey(company._id, job);

  const logValidationFailure = (rule, reason) => {
      if (stats) stats.validationDrops++;
      let hostname = "Unknown";
      let protocol = "Unknown";
      let path = "Unknown";
      try {
          if (job.applyLink) {
              const p = new URL(job.applyLink.toString().trim());
              hostname = p.hostname;
              protocol = p.protocol;
              path = p.pathname;
          }
      } catch (e) {}

      // Ensure it prints even if console.log was mutated by the caller
      const logger = console.log.name !== "" ? console.log : require('console').log; 
      
      logger("\n[saveRawJob]\nValidation Failed");
      logger("Validation Rule:\n" + rule);
      logger("URL:\n" + (job.applyLink || "Undefined"));
      logger("Hostname:\n" + hostname);
      logger("Protocol:\n" + protocol);
      logger("Path:\n" + path);
      logger("Reason:\n" + reason);
      logger("Returning null\n");
  };

  if (!job.applyLink) {
    logValidationFailure("Missing applyLink", "No applyLink provided for job");
    return null;
  }
  
  if (!job.applyLink.startsWith('https://')) {
    logValidationFailure("Invalid protocol", "URL must start with https://");
    return null;
  }

  const invalidSubstrings = ['undefined', '//job/', 'samecorp', 'example', 'localhost', 'error=true'];
  if (invalidSubstrings.some(sub => job.applyLink.toLowerCase().includes(sub))) {
    logValidationFailure("Malformed URL", "Contains blocked substring");
    return null;
  }
  
  if (job.applyLink.includes('null')) {
      logValidationFailure("Null placeholder", "URL string literally contains 'null'");
      return null;
  }
  
  try {
    const parsedUrl = new URL(job.applyLink);
    if (!parsedUrl.hostname) {
      logValidationFailure("Missing hostname", "Hostname could not be parsed");
      return null;
    }
    if (parsedUrl.hostname === 'api.smartrecruiters.com') {
      logValidationFailure("Backend API rejected", "api.smartrecruiters.com is blocked");
      return null;
    }
  } catch (e) {
    logValidationFailure("Unparseable URL", "new URL() constructor threw an exception");
    return null;
  }

  const sourceData = job.sourceChannel ? {
      sourceName: job.sourceName || job.sourceChannel,
      sourceChannel: job.sourceChannel,
      telegramMessageId: job.telegramMessageId,
      firstSeen: new Date(),
      lastSeen: new Date()
  } : null;

  const updateData = {
    $setOnInsert: {
      company: company._id,
      postingKey: key,
      title: job.title,
      location: job.location,
      salary: job.salary,
      experience: job.experience,
      description: job.description,
      applyLink: job.applyLink,
      employmentType: job.employmentType,
      postedAt: normalizeDate(job.postedAt),
      scrapedAt: new Date(),
    }
  };

  let resolvedJobId = job.jobId;
  if (!resolvedJobId || resolvedJobId === "unknown") {
      resolvedJobId = crypto.createHash("md5").update(job.applyLink).digest("hex");
  }

  updateData.$setOnInsert.jobId = resolvedJobId;
  let rawJob;
  let inserted;
  try {
    const result = await RawJob.findOneAndUpdate(
      { $or: [{ postingKey: key }, { company: company._id, jobId: resolvedJobId }, { company: company._id, applyLink: job.applyLink }] },
      updateData,
      { upsert: true, returnDocument: "after", includeResultMetadata: true }
    );
    rawJob = result.value;
    inserted = Boolean(result.lastErrorObject.upserted);
  } catch (err) {
    if (err.code === 11000) {
      if (stats) stats.duplicates++;
      return null;
    }
    console.error(`[saveRawJob] Mongo Error: ${err.message}`);
    return null;
  }

  if (!inserted && !sourceData && (rawJob.aiEvaluated || rawJob.aiMatched)) {
    if (stats) stats.duplicates++;
    return null;
  }
  if (stats) {
    if (inserted) stats.jobsSaved++;
    stats.totalSaveTime = (stats.totalSaveTime || 0) + (performance.now() - saveStartTime);
    if (inserted) {
      stats.newJobs = (stats.newJobs || 0) + 1;
      try {
        const pipelineState = require('../pipelineState');
        if (pipelineState) pipelineState.newJobs = stats.newJobs;
      } catch (_) {}
    }
  }

  if (sourceData) {
    const updated = await RawJob.findOneAndUpdate(
        { _id: rawJob._id, "sources.sourceChannel": sourceData.sourceChannel },
        { $set: { "sources.$.lastSeen": new Date() } },
        { returnDocument: "after" }
    );
    if (!updated) {
        await RawJob.findByIdAndUpdate(rawJob._id, {
            $push: { sources: sourceData }
        });
        if (job.sourceChannel) {
           await TelegramChannel.findOneAndUpdate(
              { username: job.sourceChannel },
              { $inc: { jobsFound: 1 } }
           );
        }
    }
  }

  return rawJob;
};

const saveMatchedJob = async (rawJob, company, job, analysis) => {
  // An old score or a direct import must not override a fresher eligibility check.
  const years = Math.max(requiredYears(job), requiredYears(rawJob));
  if (years >= 3 || analysis.experienceMismatch === true) {
    const reason = years >= 3 ? "Requires " + years + "+ years experience" : "Experience mismatch";
    await savePreFilteredRejection(rawJob, company, job, reason);
    return { matched: false, isDuplicate: false };
  }
  const score = Number(analysis.score);
  const evaluatedAt = new Date();

  
  rawJob.aiEvaluatedAt = evaluatedAt;
  rawJob.aiEvaluated = true;

  // Preserve a previously matched job in the Closed Jobs view when its listing
  // is later reported as closed, instead of leaving an old open match behind.
  if (analysis.isClosed) {
    await MatchedJob.updateOne(
      { rawJob: rawJob._id },
      { $set: { isActive: false, jobStatus: "Closed", closedAt: evaluatedAt } },
    );
  }

  if (analysis.suitable !== true || score < MATCH_THRESHOLD) {
    await RejectedJob.findOneAndUpdate(
      { $or: [{ rawJob: rawJob._id }, { postingKey: postingKey(company._id, job) }] },
      {
        $set: {
          postingKey: postingKey(company._id, job),
          rawJob: rawJob._id,
          company: company._id,
          role: job.title,
          location: job.location,
          score,
          scoringBreakdown: analysis.scoringBreakdown || {},
          confidence: analysis.confidence,
          suitable: false,
          reason: analysis.reason,
          primaryReasons: analysis.primaryReasons || [],
          matchedSkills: analysis.matchedSkills || [],
          missingSkills: analysis.missingSkills || [],
          strengths: analysis.strengths || [],
          weaknesses: analysis.weaknesses || [],
          mandatoryRequirements: analysis.mandatoryRequirements || [],
          optionalRequirements: analysis.optionalRequirements || [],
          domainMismatch: analysis.domainMismatch,
          domainExplanation: analysis.domainExplanation || "",
          experienceMismatch: analysis.experienceMismatch,
          roleMatch: analysis.roleMatch,
          experienceMatch: analysis.experienceMatch,
          recommendation: analysis.recommendation,
          applyLink: job.applyLink,
          postedAt: normalizeDate(job.postedAt),
          evaluatedBy: analysis.evaluatedBy || "Gemini",
          provider: analysis.provider || "gemini",
          model: analysis.model || "unknown",
          evaluationTimeMs: analysis.evaluationTimeMs || 0,
          fallbackCount: analysis.fallbackCount || 0,
          fallbackReason: analysis.fallbackReason || null,
          lastScrapedAt: new Date(),
          lastMetadataUpdate: new Date(),
          lastAIEvaluation: new Date(),
          isActive: analysis.isClosed ? false : true,
          jobStatus: analysis.isClosed ? "Closed" : "Open",
          ...(analysis.isClosed ? { closedAt: evaluatedAt } : {}),
          providerChain: analysis.providerChain || []
        }
      },
      { upsert: true }
    );
    rawJob.aiMatched = false;
    await rawJob.save();
    return { matched: false, isDuplicate: false };
  }

  const existingJob = await MatchedJob.findOne({ rawJob: rawJob._id });
  if (existingJob) {
      console.log(`[Dedup] Existing job detected for ${job.title}`);
      if (existingJob.status && existingJob.status !== 'new') {
          console.log(`[Dedup] Status preserved: ${existingJob.status}`);
      }
      console.log(`[Dedup] Metadata updated | No duplicate created`);
  }

  await MatchedJob.findOneAndUpdate(
    { rawJob: rawJob._id },
    {
      $set: {
        rawJob: rawJob._id,
        company: company._id,
        role: job.title,
        location: job.location,
        score,
        scoringBreakdown: analysis.scoringBreakdown || {},
        confidence: analysis.confidence,
        suitable: true,
        reason: analysis.reason,
        primaryReasons: analysis.primaryReasons || [],
        matchedSkills: analysis.matchedSkills || [],
        missingSkills: analysis.missingSkills || [],
        strengths: analysis.strengths || [],
        weaknesses: analysis.weaknesses || [],
        mandatoryRequirements: analysis.mandatoryRequirements || [],
        optionalRequirements: analysis.optionalRequirements || [],
        domainMismatch: analysis.domainMismatch,
        domainExplanation: analysis.domainExplanation || "",
        experienceMismatch: analysis.experienceMismatch,
        roleMatch: analysis.roleMatch,
        experienceMatch: analysis.experienceMatch,
        recommendation: analysis.recommendation,
        applyLink: job.applyLink,
        postedAt: normalizeDate(job.postedAt),
        evaluatedBy: analysis.evaluatedBy || "Gemini",
        provider: analysis.provider || "gemini",
        model: analysis.model || "unknown",
        evaluationTimeMs: analysis.evaluationTimeMs || 0,
        fallbackCount: analysis.fallbackCount || 0,
        fallbackReason: analysis.fallbackReason || null,
        evaluationMetrics: analysis.evaluationMetrics || {
            provider: "Gemini",
            latencyMs: analysis.evaluationTimeMs || 0,
            tokens: 0
        },
        lastScrapedAt: new Date(),
        lastMetadataUpdate: new Date(),
        lastAIEvaluation: new Date(),
        isActive: analysis.isClosed ? false : true,
        jobStatus: analysis.isClosed ? "Closed" : "Open",
        ...(analysis.isClosed ? { closedAt: evaluatedAt } : {}),
        providerChain: analysis.providerChain || [],
        isDuplicate: !!existingJob,
        needsReEvaluation: (analysis.provider || "gemini").toLowerCase() === "local",
        emailEligible: (analysis.provider || "gemini").toLowerCase() !== "local",
        verificationStatus: (analysis.provider || "gemini").toLowerCase() === "local" ? "none" : "verified"
      },
      $setOnInsert: {
        status: "new"
      },
      $push: {
        evaluationHistory: {
          provider: analysis.provider || "gemini",
          model: analysis.model || "unknown",
          score,
          evaluatedAt: evaluatedAt,
          durationMs: analysis.evaluationTimeMs || 0,
          fallbackCount: analysis.fallbackCount || 0,
          fallbackReason: analysis.fallbackReason || null
        }
      }
    },
    {
      upsert: true,
      returnDocument: "after",
    },
  );

  rawJob.aiMatched = true;
  await rawJob.save();

  if (job.sourceChannel) {
      await TelegramChannel.findOneAndUpdate(
          { username: job.sourceChannel },
          { $inc: { matchedJobs: 1 } }
      );
  }

  return { matched: true, isDuplicate: !!existingJob };
};

const hasExistingMatch = async (rawJob) =>
  MatchedJob.exists({ rawJob: rawJob._id });
const saveSearchLog = async (logId, startedAt, stats, errors) => {
  const completedAt = new Date();
  const durationMs = completedAt - startedAt;
  const status = errors.length ? "Partial Success" : "Success";
  
  const message = `[${status}] Scanned ${stats.companiesScanned} companies, scraped ${stats.jobsScraped} raw jobs, ${stats.jobsFound} passed validation, matched ${stats.jobsMatched} jobs. Duration: ${(durationMs/1000).toFixed(1)}s`;

  // Pre-save validation: ensure no stats are NaN
  const numericFields = [
      'companiesScanned', 'jobsFound', 'jobsMatched', 'jobsArchived', 'jobsRefreshed',
      'duplicatePreventionCount', 'totalCompanies', 'successfulCompanies', 'failedCompanies',
      'cachedCompanies', 'parserOutdated', 'atsChanged', 'httpFailed', 'blocked',
      'retriedSuccessfully', 'companiesWithJobs', 'companiesWithoutJobs', 'newJobs',
      'jobsScraped', 'jobsSaved', 'aiEvaluations', 'workersFailed'
  ];
  
  for (const field of numericFields) {
      if (stats[field] !== undefined && !Number.isFinite(stats[field])) {
          throw new Error(`Invalid numeric value for ${field}: ${stats[field]}`);
      }
  }
  
  await SearchLog.findByIdAndUpdate(logId, {
    completedAt,
    durationMs,
    companiesScanned: stats.companiesScanned,
    jobsFound: stats.jobsFound,
    jobsMatched: stats.jobsMatched,
    jobsArchived: stats.jobsArchived,
    jobsRefreshed: stats.jobsRefreshed,
    duplicatePreventionCount: stats.duplicatePreventionCount,
    averageEvaluationTimeMs: stats.jobsMatched > 0 ? Math.round(stats.totalEvaluationTimeMs / stats.jobsMatched) : 0,
    averageMetadataRefreshTimeMs: stats.jobsRefreshed > 0 ? Math.round(stats.totalMetadataRefreshTimeMs / stats.jobsRefreshed) : 0,
    totalCompanies: stats.companiesScanned,
    successfulCompanies: stats.successfulCompanies,
    failedCompanies: stats.failedCompanies,
    skippedRuns: stats.cachedCompanies,
    parserOutdated: stats.parserOutdated,
    atsChanged: stats.atsChanged,
    httpFailed: stats.httpFailed,
    blocked: stats.blocked,
    retriedSuccessfully: stats.retriedSuccessfully,
    companiesWithJobs: stats.companiesWithJobs,
    companiesWithoutJobs: stats.companiesWithoutJobs,
    totalJobs: stats.jobsFound,
    newJobs: stats.newJobs,
    jobsScraped: stats.jobsScraped,
    jobsSaved: stats.jobsSaved,
    jobsEvaluated: stats.jobsEvaluated,
    validationDrops: stats.validationDrops,
    validationDropsByReason: stats.validationDropsByReason,
    duplicates: stats.duplicates,
    aiEvaluations: stats.aiEvaluations,
    geminiCount: stats.geminiCount,
    geminiSuccess: stats.geminiSuccess,
    geminiFailed: stats.geminiFailed,
    geminiFallbacks: stats.geminiFallbacks,
    groqCount: stats.groqCount,
    groqSuccess: stats.groqSuccess,
    groqFailed: stats.groqFailed,
    groqFallbacks: stats.groqFallbacks,
    localCount: stats.localCount,
    localSuccess: stats.localSuccess,
    axiosSuccessCount: stats.axiosSuccessCount,
    puppeteerFallbackCount: stats.puppeteerFallbackCount,
    headerSanitizedCount: stats.headerSanitizedCount,
    averageCompanyTime: stats.companiesScanned > 0 ? Math.round(durationMs / stats.companiesScanned) : 0,
    status,
    message,
    errorDetails: errors,
    aiProviderUsed: stats.aiProviderUsed || "None",
  });

  return logId;
};

module.exports = { saveRawJob, saveMatchedJob, savePreFilteredRejection, hasExistingMatch, saveSearchLog };
