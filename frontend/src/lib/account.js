import { apiFetch } from './api.js';

// Only retry the read-only account request. Never replay form submissions.
export function isTemporary(error) {
  return [502, 503, 504].includes(error?.status) ||
    error?.name === 'TimeoutError' || error instanceof TypeError;
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

export async function loadAccount(signal) {
  // A sleeping Render service can take a minute to respond.
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(90000)]);
  const delays = [2000, 4000, 8000, 12000, 16000, 20000, 20000];
  for (let attempt = 0; ; attempt++) {
    deadline.throwIfAborted();
    try {
      const data = await apiFetch('/api/auth/me', { signal: deadline, cache: 'no-store' });
      // A gateway can serve its startup page with HTTP 200 instead of JSON.
      if (data === null) throw Object.assign(new Error('Waiting for the API'), { status: 503 });
      if (!data?.user) throw new Error('The server returned an invalid account response.');
      return data.user;
    } catch (error) {
      deadline.throwIfAborted();
      if (error.status === 404) {
        error.message = 'The account endpoint is missing (404). Ask the administrator to check the API deployment.';
      }
      if (!isTemporary(error) || attempt >= delays.length) throw error;
      await wait(delays[attempt], deadline);
    }
  }
}
