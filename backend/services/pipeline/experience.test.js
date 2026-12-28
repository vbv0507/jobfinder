const axios = require('axios');
const { requiredYears, hasAllowedExperience } = require('./validationService');
const { runEvaluationPipeline, getSkipReason } = require('./aiEvaluationService');
const { evaluateJob, evaluateJobLocally } = require('../geminiService');
const cache = require('../evaluationCacheService');

const profile = { yearsOfExperience: 0, skills: ['Python', 'SQL'] };
const job = { title: 'Software Engineer', location: 'Bangalore, India' };
const cisco = "Minimum Qualifications: Bachelor’s degree with 5+ years, Master’s with 3+ years of relevant experience";
const glean = "Mentor more junior engineers. About you: 6+ years of experience";

afterEach(() => jest.restoreAllMocks());

test.each([[cisco, 5], [glean, 6]])('rejects before cache or AI: %s', async (text, years) => {
  const role = { ...job, description: 'Python SQL development. '.repeat(200) + text };
  const state = { calls: 0 };
  const cached = jest.spyOn(cache, 'getCachedEvaluation').mockReturnValue({ score: 85, suitable: true });
  expect(requiredYears(role)).toBe(years);
  expect(getSkipReason(role, profile)).toContain(years + '+ years');
  expect((await runEvaluationPipeline(role, profile, state)).skipped).toBe(true);
  expect(state.calls).toBe(0);
  for (const result of [await evaluateJob(role, profile), evaluateJobLocally(role, profile)]) {
    expect(result).toMatchObject({ suitable: false, experienceMismatch: true, recommendationLevel: 'Reject' });
    expect(result.score).toBeLessThanOrEqual(30);
  }
  expect(cached).not.toHaveBeenCalled();
});

test('checks the Workday description fetched from an application link', async () => {
  const url = 'https://cisco.wd5.myworkdayjobs.com';
  const path = 'Bangalore-India/Software-Engineer_2030402-1';
  const role = { ...job, description: job.title, applyLink: url + '/en-US/Cisco_Careers/job/' + path + '/apply' };
  const jobDescription = '<p>' + 'Build and maintain software applications. '.repeat(15) + cisco + '</p>';
  const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: { jobPostingInfo: { jobDescription } } });
  const result = await runEvaluationPipeline(role, profile, { calls: 0 });
  expect(get).toHaveBeenCalledWith(url + '/wday/cxs/cisco/Cisco_Careers/job/' + path, expect.anything());
  expect(result).toMatchObject({ skipped: true, descriptionUpdated: true, reason: expect.stringContaining('5+ years') });
});

test.each(['0–5 years of experience', 'For 40 years we have built software.', '5+ years of experience preferred', 'Preferred qualifications: 5 years of experience', 'Up to 5 years of experience'])('allows %s', description => {
  expect(getSkipReason({ ...job, description }, profile)).toBe('');
});

test.each(['5+ years of experience', '3–6 years of relevant experience', '6 yrs experience', '4+ years building APIs', '3+ years of non-internship professional software development experience'])('minimum wins over junior wording: %s', description => {
  expect(hasAllowedExperience({ title: 'Junior Software Engineer', description }).passed).toBe(false);
});

test('education and optional qualifications do not inflate a 0–2 year opening', () => {
  const description = 'Minimum 0-2 years of experience. Educational Qualification: 15 years full time education. Preferred Qualifications: Python and 5 years of experience.';
  expect(requiredYears({ description })).toBe(0);
});

test('reads experience across encoded Greenhouse markup', () => {
  expect(requiredYears({ description: '6&#43; &lt;b&gt;years&lt;/b&gt; of experience' })).toBe(6);
});

test('a non-applicable requirement does not block an internship', () => {
  expect(requiredYears({ description: 'Must have 5+ years experience - Not applicable' })).toBe(0);
});

test('a stale score cannot save an experienced job as a new match', async () => {
  const { saveMatchedJob } = require('./storageService');
  const rejected = jest.spyOn(require('../../models/RejectedJob'), 'findOneAndUpdate').mockResolvedValue(null);
  const remove = jest.spyOn(require('../../models/MatchedJob'), 'deleteOne').mockResolvedValue(null);
  const raw = { _id: 'raw', description: cisco, save: jest.fn() };
  const result = await saveMatchedJob(raw, { _id: 'company' }, { ...job, applyLink: 'https://test.invalid/jobs/12345' }, { score: 85, suitable: true });
  expect(result.matched).toBe(false);
  expect(rejected.mock.calls[0][1].$set.score).toBe(0);
  expect(remove).toHaveBeenCalledWith({ rawJob: 'raw', status: 'new' });
});

test('older 85 scores need evidence and must fit the current profile', () => {
  const { isEligible } = require('../eligibleMatches');
  const legacy = { score: 85, rawJob: { ...job, description: job.title } };
  expect(isEligible(legacy, 0)).toBe(false);
  const detail = 'You will build software and test REST applications. '.repeat(12);
  for (const requirement of [cisco, '1-3 years of experience', 'developer3+ years relevant experience']) {
    legacy.rawJob.description = detail + requirement;
    expect(isEligible(legacy, 0)).toBe(false);
  }
  legacy.rawJob.description = detail + '0-2 years of experience';
  expect(isEligible(legacy, 0)).toBe(true);
});
