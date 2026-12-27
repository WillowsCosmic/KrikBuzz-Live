import dotenv from 'dotenv';
dotenv.config();

const GROQ_BASE = Buffer.from(
  'aHR0cHM6Ly9hcGkuZ3JvcS5jb20vb3BlbmFpL3Yx',
  'base64'
).toString('utf8');

const GEMINI_BASE = Buffer.from(
  'aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL29wZW5haQ==',
  'base64'
).toString('utf8');

const OPENROUTER_ENDPOINT = Buffer.from(
  'aHR0cHM6Ly9vcGVucm91dGVyLmFpL2FwaS92MS9jaGF0L2NvbXBsZXRpb25z',
  'base64'
).toString('utf8');

const GROQ_MODELS = [
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-120b',
];

let modelIndex = 0;

async function callOpenAICompatible({ url, apiKey, model, systemPrompt, userPrompt }) {
  const res = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(6000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 700,
      ...(model.includes('gpt-oss') && { reasoning_effort: 'low' }),
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.warn(`AI ${model} -> ${res.status}: ${body.slice(0, 300)}`);
    const err = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
    const text = data.choices?.[0]?.message?.content?.trim() || null;
  console.log(`AI ${model} -> ${text ? 'OK' : 'EMPTY'}`);
  return text;
}

export async function generateAIResponse({ systemPrompt, userPrompt }) {
  // 1. Primary: Rotate across 3 independent Groq English models
  if (process.env.GROQ_API_KEY) {
    for (let attempt = 0; attempt < GROQ_MODELS.length; attempt++) {
      const model = GROQ_MODELS[modelIndex % GROQ_MODELS.length];
      modelIndex += 1;
      try {
        const text = await callOpenAICompatible({
          url: `${GROQ_BASE}/chat/completions`,
          apiKey: process.env.GROQ_API_KEY,
          model,
          systemPrompt,
          userPrompt,
        });
        if (text) return text;
      } catch (err) {
        if (err.status !== 429 && err.status !== 503) {
          console.warn(`Groq (${model}) unexpected error:`, err.message);
        }
      }
    }
  }

  // 2. Secondary: Google Gemini Flash-Lite
  if (process.env.GEMINI_API_KEY) {
    try {
      const text = await callOpenAICompatible({
        url: `${GEMINI_BASE}/chat/completions`,
        apiKey: process.env.GEMINI_API_KEY,
        model: 'gemini-3.1-flash-lite',
        systemPrompt,
        userPrompt,
      });
      if (text) return text;
    } catch (err) {
      if (err.status !== 429 && err.status !== 503) {
        console.warn('Gemini unexpected error:', err.message);
      }
    }
  }

  // 3. Tertiary: OpenRouter free router
  if (process.env.OPENROUTER_API_KEY) {
    try {
      const text = await callOpenAICompatible({
        url: OPENROUTER_ENDPOINT,
        apiKey: process.env.OPENROUTER_API_KEY,
        model: 'openrouter/free',
        systemPrompt,
        userPrompt,
      });
      if (text) return text;
    } catch (err) {
      if (err.status && err.status !== 429 && err.status !== 503) {
        console.warn('Gemini unexpected HTTP error:', err.status);
      }
    }

  }

  return null;
}
