const Amazon = require('./providers/Priority1/AmazonAdapter');
const { applyJobFilters } = require('../pipeline/validationService');
const { executeScrapeRequest } = require('../../utils/retryChain');
const axios = require('axios');

jest.mock('axios');

test('Amazon sends both filters and advances by the actual page length', async () => {
  const adapter = new Amazon({ name: 'Amazon', scraperConfig: { keywords: 'SDE', country: 'IN' } });
  const job = { title: 'Software Engineer', location: 'India' };
  adapter.fetch = jest.fn()
    .mockResolvedValueOnce({ data: { hits: 2, jobs: [{ ...job, id: 'a', job_path: '/a' }] } })
    .mockResolvedValueOnce({ data: { hits: 2, jobs: [{ ...job, id: 'b', job_path: '/b' }] } });
  const jobs = await adapter.searchJobs();
  expect(adapter.fetch.mock.calls[1][1].params).toMatchObject({
    base_query: 'SDE', 'normalized_country_code[]': 'IND', offset: 1,
  });
  const dropped = [];
  applyJobFilters([...jobs, jobs[0]], { name: 'Amazon' }, dropped);
  expect(dropped.filter(d => d.validator === 'duplicate_validator')).toHaveLength(1);
});

test('an HTTP retry keeps the original body and query', async () => {
  axios.mockRejectedValueOnce({ message: 'busy', response: { status: 429, headers: { 'retry-after': '0' } } })
    .mockResolvedValueOnce({ data: { jobs: [] } });
  const request = { method: 'POST', params: { country: 'IN' }, data: { offset: 20 } };
  const result = await executeScrapeRequest('https://example.org/jobs', request);
  expect(axios.mock.calls[1][0]).toMatchObject(request);
  expect(result.trail).toHaveLength(2);
});

test('a challenge is a failure, not an empty job list', async () => {
  axios.mockResolvedValueOnce({ data: '<title>Just a moment...</title>' });
  await expect(executeScrapeRequest('https://example.org')).rejects.toMatchObject({ type: 'BLOCKED' });
});

const seeds = require('../../utils/companies');
const factory = require('./AdapterFactory');

test('seed names are unique and all boards have a secure URL and reader', () => {
  expect(new Set(seeds.map(c => c.name)).size).toBe(seeds.length);
  for (const seed of seeds) {
    expect(new URL(seed.careerUrl).protocol).toBe('https:');
    expect(factory.getAdapter(seed).searchJobs).toBeInstanceOf(Function);
  }
});

test('Thales requests India from Workday and never archives from a filtered search', async () => {
  const adapter = factory.getAdapter(seeds.find(c => c.name === 'Thales'));
  adapter.fetch = jest.fn().mockResolvedValueOnce({ data: {
    jobPostings: [], facets: [{ facetParameter: 'locationCountry', values: [{ id: 'IN', descriptor: 'India' }] }]
  } }).mockResolvedValue({ data: { total: 1, jobPostings: [
    { title: 'Developer', locationsText: 'Noida', externalPath: '/job/Noida/R123' }
  ] } });
  const jobs = await adapter.searchJobs();
  expect(adapter.fetch.mock.calls[1][1].data.appliedFacets.locationCountry).toHaveLength(1);
  expect(jobs[0].location).toBe('Noida, India');
  expect(adapter.completeBoard).toBe(false);
});

test('job links use article headings and ignore general applications', async () => {
  const adapter = factory.getAdapter({ name: 'Example', ats: 'custom', careerUrl: 'https://example.org/careers/' });
  adapter.fetch = async () => ({ data: '<article><h2>Developer</h2><a href="/careers/dev/">View role</a></article><a href="/roles/open-application/apply">Open application</a>' });
  expect((await adapter.searchJobs()).map(j => j.title)).toEqual(['Developer']);
});

test('AI keywords do not match training or retail', () => {
  const { hasTargetKeyword } = require('../pipeline/validationService');
  const company = { targetKeywords: ['ai'] };
  expect(hasTargetKeyword({ title: 'Retail Training' }, company).passed).toBe(false);
  expect(hasTargetKeyword({ title: 'AI Engineer' }, company).passed).toBe(true);
});

test('Workday stops at 200 listings across overlapping searches', async () => {
  const adapter = factory.getAdapter(seeds.find(c => c.name === 'Thales'));
  adapter.company = { ...adapter.company, scraperConfig: { ...adapter.company.scraperConfig, searches: ['backend', 'developer'] } };
  const jobs = Array.from({ length: 211 }, (_, i) => ({ title: 'Developer', externalPath: '/job/Pune/' + i, locationsText: 'Pune' }));
  adapter.fetch = async (_, { data }) => {
    if (!data.searchText) return { data: { jobPostings: [], facets: [{ facetParameter: 'locations', values: [
      { descriptor: 'Pune', id: 'P' }, { descriptor: 'Indiana', id: 'US' }
    ] }] } };
    expect(data.appliedFacets).toEqual({ locations: ['P'] });
    const offset = data.offset;
    const list = data.searchText === 'backend' ? jobs.slice(0, 37) : jobs.slice(30);
    return { data: { total: offset ? 0 : list.length, jobPostings: list.slice(offset, offset + data.limit) } };
  };
  expect(await adapter.searchJobs()).toHaveLength(193);
  expect(adapter.searchCounts.map(c => c.received)).toEqual([37, 163]);
  expect(adapter.warning).toMatch(/200/);
  expect(adapter.completeBoard).toBe(false);
});

test('Workday stops after ten full result pages on a large board', async () => {
  const adapter = factory.getAdapter(seeds.find(c => c.name === 'Thales'));
  adapter.company = { ...adapter.company, scraperConfig: {} };
  adapter.fetch = jest.fn(async (_, { data }) => ({ data: {
    total: 490, jobPostings: Array.from({ length: 20 }, (_, i) => ({
      title: 'Developer', externalPath: '/job/' + (data.offset + i)
    }))
  } }));
  expect(await adapter.searchJobs()).toHaveLength(200);
  expect(adapter.fetch).toHaveBeenCalledTimes(10);
  expect(adapter.completeBoard).toBe(false);
});

test('Workday does not substitute global results for a missing India filter', async () => {
  const adapter = factory.getAdapter(seeds.find(c => c.name === 'Thales'));
  adapter.fetch = async () => ({ data: { jobPostings: [] } });
  await expect(adapter.searchJobs()).rejects.toThrow(/India filter/);
});
