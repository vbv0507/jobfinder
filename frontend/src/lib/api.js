let tokenGetter = null;

export function setTokenGetter(fn) {
  tokenGetter = fn;
}

async function getAuthHeaders(extra = {}) {
  const headers = { ...extra };
  if (tokenGetter) {
    const token = await tokenGetter();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function apiFetch(url, options = {}) {
  const method = options.method || 'GET';
  const hasBody = options.body !== undefined;
  const headers = await getAuthHeaders({
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  });

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    body: hasBody && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.message || data?.error || `${res.status} ${res.statusText}`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function apiDownload(url, fallbackFilename) {
  const headers = await getAuthHeaders();
  const res = await fetch(url, { method: 'GET', headers });

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.message || data?.error || `${res.status} ${res.statusText}`);
  }

  const blob = await res.blob();
  if (!blob || blob.size === 0) {
    throw new Error('Received empty file from server.');
  }

  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match ? match[1] : fallbackFilename;

  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
    link.remove();
  }, 2000);
}
