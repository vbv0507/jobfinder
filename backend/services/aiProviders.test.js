const { evaluateJob } = require('./geminiService');
const { getProvidersMetadata, pingProviderById } = require('./llmPingService');
const originalFetch = global.fetch;
const env = process.env;
const profile = { skills: ['JavaScript'] };

beforeEach(() => {
  process.env = { GEMINI_API_KEYS: 'one, two, one', GROQ_API_KEY_1: 'three', GROQ_API_KEYS: 'three, four' };
  global.fetch = jest.fn();
});

afterEach(() => {
  process.env = env;
  global.fetch = originalFetch;
});

test('only Gemini and Groq appear, with unique key counts and no secrets', () => {
  const providers = getProvidersMetadata();
  expect(providers.map(p => [p.id, p.keyCount])).toEqual([['gemini', 2], ['groq', 2]]);
  expect(JSON.stringify(providers)).not.toContain('three');
});

test('a single-key health check only contacts that key', async () => {
  fetch.mockResolvedValue(Response.json({ choices: [{ message: { content: 'OK' } }] }));
  const [result] = await pingProviderById('groq_key_2');
  expect(result.status).toBe('healthy');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer four');
});

test('Gemini retries a different key and caches the verified answer', async () => {
  fetch.mockResolvedValueOnce(new Response('', { status: 429 }))
    .mockResolvedValueOnce(Response.json({ candidates: [{ content: { parts: [{ text: '{"score":80}' }] } }] }));
  const job = { title: 'Developer' };
  const result = await evaluateJob(job, profile);
  expect(result.provider).toBe('gemini');
  expect((await evaluateJob(job, profile)).score).toBe(80);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('Groq stops after one attempt per key even for transient failures', async () => {
  process.env.ENABLE_GEMINI = 'false';
  fetch.mockRejectedValue(new Error('Timeout'));
  const result = await evaluateJob({ title: 'Intern' }, profile);
  expect(result.provider).toBe('local');
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('Groq handles a verified result when Gemini is disabled', async () => {
  process.env.ENABLE_GEMINI = 'false';
  fetch.mockResolvedValue(Response.json({ choices: [{ message: { content: '{"score":75}' } }] }));
  expect((await evaluateJob({ title: 'Backend' }, profile)).provider).toBe('groq');
});

test('cloud-only evaluation reports an error if all keys fail', async () => {
  process.env.ENABLE_LOCAL_MATCH_FALLBACK = 'false';
  fetch.mockResolvedValue(new Response('', { status: 503 }));
  expect((await evaluateJob({ title: 'API' }, profile)).provider).toBe('unknown');
});

test.each([
  { experienceMismatch: true },
  { mandatoryRequirements: ['Requires 6+ years of experience'] },
])('rejects an inconsistent 85 from a provider: %j', async (mismatch) => {
  const text = JSON.stringify({ score: 85, suitable: true, ...mismatch });
  fetch.mockResolvedValueOnce(Response.json({ candidates: [{ content: { parts: [{ text }] } }] }));
  const title = mismatch.experienceMismatch ? 'Cloud Developer' : 'Cloud Engineer';
  const result = await evaluateJob({ title }, profile);
  expect(result).toMatchObject({ score: 30, suitable: false, experienceMismatch: true, recommendationLevel: 'Reject' });
});
