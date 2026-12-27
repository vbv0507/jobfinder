import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAccount } from '../src/lib/account.js';
import { setTokenGetter } from '../src/lib/api.js';

test('a sleeping backend can return 502 and then recover without another login', async t => {
  let token = 0;
  setTokenGetter(async () => String(++token));
  t.after(() => setTokenGetter(null));
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/auth/me');
    assert.equal(options.headers.Authorization, 'Bearer ' + token);
    return token === 1 ? new Response('Bad gateway', { status: 502 })
      : Response.json({ user: { role: 'viewer' } });
  });
  assert.deepEqual(await loadAccount(new AbortController().signal), { role: 'viewer' });
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(token, 2);
});

for (const status of [401, 403]) {
  test('no retry for ' + status, async t => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status }));
    await assert.rejects(loadAccount(new AbortController().signal), { status });
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test('signing out cancels pending retries', async t => {
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  const pending = loadAccount(controller.signal);
  setTimeout(() => controller.abort(), 10);
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('a gateway startup page cannot be mistaken for an authenticated user', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('<html>Starting…</html>'));
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 15);
  await assert.rejects(loadAccount(controller.signal), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('a missing account endpoint reports the deployment problem once', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  await assert.rejects(loadAccount(new AbortController().signal), { status: 404, message: /API deployment/ });
  assert.equal(fetch.mock.callCount(), 1);
});
