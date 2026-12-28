const MatchedJob = require('../models/MatchedJob');
const CandidateProfile = require('../models/CandidateProfile');
const { getDescriptionQuality } = require('./jobDescriptionService');
const { experienceReason, descriptionText } = require('./pipeline/validationService');

// A score can predate the current profile or be based on a title-only record.
function isEligible(match, years) {
  if (!match.rawJob || match.experienceMismatch) return false;
  const job = { ...match.rawJob, description: descriptionText(match.rawJob.description) };
  return getDescriptionQuality(job).isUsable && !experienceReason(job, years);
}

async function eligibleMatches(company) {
  const filter = { status: 'new', score: { $gte: 70 }, jobStatus: { $ne: 'Closed' }, isActive: { $ne: false } };
  if (company) filter.company = company;
  const [profile, jobs] = await Promise.all([
    CandidateProfile.findOne({ active: true }, 'yearsOfExperience').sort({ updatedAt: -1 }).lean(),
    MatchedJob.find(filter).populate('company', 'name logo')
      .populate('rawJob', 'title experience description').sort({ score: -1 }).lean(),
  ]);
  return jobs.filter(job => isEligible(job, profile?.yearsOfExperience))
    .map(job => ({ ...job, rawJob: job.rawJob._id }));
}

module.exports = { eligibleMatches, isEligible };
