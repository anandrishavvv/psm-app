const geminiModel = (model) => {
  if (/haiku/i.test(model)) return process.env.GEMINI_FAST_MODEL || 'gemini-3.5-flash-lite';
  return process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
};

const callGemini = async (model, system, messages, max = 500) => {
  const gm = geminiModel(model);
  const key = String(process.env.GEMINI_API_KEY || '').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gm)}:generateContent?key=${encodeURIComponent(key)}`;
  const body = {
    contents: messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }],
    })),
    generationConfig: { maxOutputTokens: max },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(d));
  const parts = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
  return parts.map((p) => p.text || '').join('').trim();
};

const callAnthropic = async (model, system, messages, max = 500) => {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: max, system, messages }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(d));
  return (d.content || []).map((b) => b.text || '').join('').trim();
};

const call = async (model, system, messages, max = 500) => {
  if (process.env.GEMINI_API_KEY) return callGemini(model, system, messages, max);
  if (process.env.ANTHROPIC_API_KEY) return callAnthropic(model, system, messages, max);
  throw new Error('Missing API key: set GEMINI_API_KEY or ANTHROPIC_API_KEY');
};

// Nepali, Hindi, Arabic... questions become English keywords so they match English pages.
async function keywords(message) {
  if (!/[^\x00-\x7F]/.test(message)) return message;
  try {
    return await call('claude-haiku-5-5', 'Turn the message into short English search keywords. Output only the keywords.', [{ role: 'user', content: message }], 60);
  } catch { return message; }
}

module.exports = { call, keywords };
