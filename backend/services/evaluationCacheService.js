const crypto = require("crypto");

const EVALUATION_POLICY_VERSION = "strict-role-v1";
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const evaluationCache = new Map();

const createCacheKey = (job, profile) => {
  const title = (job.title || job.role || "").trim().toLowerCase();
  const description = (job.description || "").slice(0, 4000).trim().toLowerCase();
  const experience = (job.experience || "").trim().toLowerCase();
  const profileFingerprint = [
    job.jobId || job.applyLink || '',
    job.location || '',
    profile.graduationYear,
    profile.yearsOfExperience,
    ...(profile.preferredLocations || []),
    ...(profile.preferredDomains || []),
    ...(profile.excludedDomains || []),
    profile.profileVersion || "default",
    profile.strictRoleMatch ? "strict" : "standard",
    ...(profile.skills || []),
    ...(profile.preferredRoles || []),
    ...(profile.roleAllowlist || []),
    ...(profile.roleDenylist || []),
  ].join(",");

  return crypto
    .createHash("md5")
    .update(`${EVALUATION_POLICY_VERSION}|${title}|${description}|${experience}|${profileFingerprint}`)
    .digest("hex");
};

const getCachedEvaluation = (job, profile) => {
  const key = createCacheKey(job, profile);
  const cached = evaluationCache.get(key);

  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    evaluationCache.delete(key);
    return null;
  }

  return cached.analysis;
};

const setCachedEvaluation = (job, profile, analysis, ttlMs = CACHE_TTL_MS) => {
  const key = createCacheKey(job, profile);
  // Limit memory on small Render instances. Map iterates oldest entries first.
  if (evaluationCache.size >= 1000) evaluationCache.delete(evaluationCache.keys().next().value);
  evaluationCache.set(key, {
    analysis,
    expiresAt: Date.now() + ttlMs,
  });
};

module.exports = {
  getCachedEvaluation,
  setCachedEvaluation,
};
