// Keep credentials on the server. Accept comma-separated and legacy numbered keys.
function readKeys(prefix) {
  const numbered = new RegExp('^' + prefix + '_API_KEY_[0-9]+$');
  const names = Object.keys(process.env).filter(name => numbered.test(name)).sort();
  const values = [prefix + '_API_KEYS', prefix + '_API_KEY', ...names]
    .flatMap(name => (process.env[name] || '').split(','))
    .map(key => key.trim()).filter(Boolean);
  return [...new Set(values)];
}

function getProviders() {
  return [
    {
      id: 'gemini', name: 'Gemini', model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
      enabled: process.env.ENABLE_GEMINI !== 'false', keys: readKeys('GEMINI'),
    },
    {
      id: 'groq', name: 'Groq', model: process.env.GROQ_MODEL || 'qwen/qwen3.8-27b',
      enabled: process.env.ENABLE_GROQ_FALLBACK !== 'false', keys: readKeys('GROQ'),
    },
  ];
}

async function post(url, headers, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const error = new Error('Provider returned HTTP ' + response.status);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function generate({ id, model }, key, prompt, json = false) {
  if (id === 'gemini') {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
    const data = await post(url, { 'x-goog-api-key': key }, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1, responseMimeType: json ? 'application/json' : 'text/plain' },
    });
    return data.candidates?.[0]?.content?.parts?.map(part => part.text).join('') || '';
  }

  const data = await post('https://api.groq.com/openai/v1/chat/completions', { Authorization: 'Bearer ' + key }, {
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.1,
    max_tokens: json ? 1000 : 100,
    response_format: json ? { type: 'json_object' } : undefined,
  });
  return data.choices?.[0]?.message?.content || '';
}

module.exports = { getProviders, generate };
