import OpenAI from 'openai';
import dotenv from 'dotenv';
dotenv.config();

const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: 'https://groq.com',
});

const openrouter = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: 'https://openrouter.ai',
});

export async function generateAIResponse({ systemPrompt, userPrompt, fast = true }) {
  try {
    const res = await groq.chat.completions.create({
      model: fast ? 'llama-3.1-8b-instant' : 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
      max_tokens: 180,
    });
    return res.choices[0]?.message?.content?.trim();
  } catch (groqErr) {
    console.warn('Groq failed, falling back to OpenRouter:', groqErr.message);
  }

  try {
    const res = await openrouter.chat.completions.create({
      model: 'openrouter/free',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
      max_tokens: 180,
    });
    return res.choices[0]?.message?.content?.trim();
  } catch (orErr) {
    console.warn('OpenRouter fallback failed:', orErr.message);
    return null;
  }
}
