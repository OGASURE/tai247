const logger = require('../utils/logger');

async function routeWithOpenRouter(prompt) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY missing');

  const model = process.env.OPENROUTER_MODEL || 'deepseek/deepseek-chat-v3-0324:free';

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.APP_URL || 'https://tai247.com',
      'X-Title': 'TAI247'
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'Return valid JSON only.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0
    })
  });

  const text = await res.text();
  if (!res.ok) throw new Error(`OpenRouter failed: ${res.status} ${text}`);

  const json = JSON.parse(text);
  const content = json.choices?.[0]?.message?.content || '{}';

  try {
    const cleaned = String(content)
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    return JSON.parse(cleaned);
  } catch (error) {
    logger.error({ content }, 'OPENROUTER_JSON_PARSE_FAILED');
    throw error;
  }
}

module.exports = { routeWithOpenRouter };
