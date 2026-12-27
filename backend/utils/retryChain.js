const axios = require('axios');
const { setTimeout: wait } = require('node:timers/promises');
const { ScraperError, ErrorTypes } = require('./errors');

// Retrying an API call as a browser navigation loses POST data, query params
// and JSON responses. Render JavaScript only in adapters that need it.
async function executeScrapeRequest(url, config = {}) {
  const start = Date.now();
  const trail = [];
  const timings = {};
  const options = {
    url,
    method: config.method || 'GET',
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RoleNova/1.0)', ...(config.headers instanceof Map ? Object.fromEntries(config.headers) : config.headers) },
    params: config.params,
    data: config.data,
    timeout: config.timeout || 25000,
  };

  for (let attempt = 1; attempt <= 2; attempt++) {
    const stage = attempt === 1 ? 'Axios' : 'Axios retry';
    const before = Date.now();
    try {
      const response = await axios(options);
      const data = response.data;
      if (typeof data === 'string' && /<title[^>]*>\s*(just a moment|access denied|attention required)/i.test(data)) {
        throw new ScraperError(ErrorTypes.BLOCKED, 'Received an access challenge');
      }
      timings[stage] = Date.now() - before;
      timings.total = Date.now() - start;
      trail.push({ stage, severity: 'SUCCESS', message: 'Fetched successfully', durationMs: timings[stage] });
      return { data, source: 'axios', responseUrl: response.request?.res?.responseUrl || url, timings, trail };
    } catch (error) {
      const status = error.response?.status;
      const transient = status >= 500 || [408, 429].includes(status) || (!status && axios.isAxiosError(error));
      const delay = Number(error.response?.headers?.['retry-after'] ?? 0.5);
      const retry = attempt === 1 && transient && delay >= 0 && delay <= 30;
      timings[stage] = Date.now() - before;
      trail.push({ stage, severity: retry ? 'WARN' : 'ERROR', message: error.message, durationMs: timings[stage] });
      if (retry) {
        await wait(delay * 1000);
        continue;
      }
      const failure = error instanceof ScraperError ? error :
        new ScraperError(status ? String(status) : ErrorTypes.NETWORK_ERROR, error.message);
      failure.trail = trail;
      failure.timings = { ...timings, total: Date.now() - start };
      throw failure;
    }
  }
}

module.exports = { executeScrapeRequest };
