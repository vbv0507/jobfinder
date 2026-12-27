jest.mock('../../models/RawJob', () => ({ find: jest.fn() }));
jest.mock('../../models/MatchedJob', () => ({ updateMany: jest.fn() }));
const RawJob = require('../../models/RawJob');
const MatchedJob = require('../../models/MatchedJob');
const { selectUnseen } = require('./distinctJobs');
const { postingKey } = require('../../utils/postingKey');

const job = (id, city = 'Pune') => ({
  title: 'Engineer', jobId: id, applyLink: 'https://abc.wd1.myworkdayjobs.com/jobs/job/' + city + '/Engineer_' + id,
});

test('same requisition in different cities is one job, different requisitions survive', async () => {
  RawJob.find.mockReturnValue({ lean: async () => [] });
  expect(await selectUnseen('c', [job('R123'), job('R123', 'Delhi'), job('R124')]))
    .toEqual([job('R123'), job('R124')]);
});

test('skip evaluated matches and rejections before limiting, retain pending work', async () => {
  RawJob.find.mockReturnValue({ lean: async () => [
    { ...job('R123'), _id: 1, company: 'c', aiEvaluated: true, aiMatched: true },
    { ...job('R124'), company: 'c', aiEvaluated: true },
    { ...job('R125'), company: 'c', aiEvaluated: false },
  ] });
  const next = await selectUnseen('c', [job('R123','Delhi'), job('R124'), job('R125'), job('R126')]);
  expect(next).toEqual([job('R125'), job('R126')]);
  expect(MatchedJob.updateMany).toHaveBeenCalledWith({ rawJob: { $in: [1] }, isActive: false }, expect.any(Object));
});

test('tracking links share a key, generic URLs stay scoped to the company', () => {
  const link = 'https://jobs.example.org/jobs/12345';
  expect(postingKey('a', { url: link })).toBe(postingKey('b', { url: link + '?utm_source=feed' }));
  expect(postingKey('a', { url: '/careers' })).not.toBe(postingKey('b', { url: '/careers' }));
});
