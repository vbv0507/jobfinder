const { getProviders, generate } = require('./aiProviders');

function getProvidersMetadata() {
  return getProviders().map(({ id, name, model, enabled, keys }) => ({
    id, name, model, enabled, configured: keys.length > 0, keyCount: keys.length,
    category: id === 'gemini' ? 'Primary' : 'Fallback',
  }));
}

async function pingKey(provider, key, index, prompt) {
  const { id, name, model, enabled, keys } = provider;
  const info = {
    id: keys.length > 1 ? id + '_key_' + (index + 1) : id,
    name: keys.length > 1 ? name + ' #' + (index + 1) : name,
    configured: Boolean(key), model, enabled,
  };
  if (!key || !enabled) return { ...info, status: key ? 'disabled' : 'not_configured', latencyMs: 0 };

  const start = Date.now();
  try {
    const reply = await generate(provider, key, prompt);
    if (!reply) throw new Error('Empty response');
    return { ...info, status: 'healthy', reply, latencyMs: Date.now() - start, message: 'Connected' };
  } catch (error) {
    let status = 'unavailable';
    if ([402, 429].includes(error.status)) status = 'quota_exceeded';
    if ([401, 403].includes(error.status)) status = 'invalid_key';
    return { ...info, status, latencyMs: Date.now() - start, message: error.message };
  }
}

async function pingProviderById(id, prompt) {
  const message = prompt?.trim() || 'Reply with OK.';
  const requests = [];
  for (const provider of getProviders()) {
    const keys = provider.keys.length ? provider.keys : [null];
    keys.forEach((key, index) => {
      if (id === 'all' || id === provider.id || id === provider.id + '_key_' + (index + 1)) {
        requests.push(pingKey(provider, key, index, message));
      }
    });
  }
  return Promise.all(requests);
}

module.exports = { getProvidersMetadata, pingProviderById };
