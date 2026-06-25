async function routeWithCerebras(prompt) {
  const key = process.env.CEREBRAS_API_KEY;
  if (!key) throw new Error('CEREBRAS_API_KEY missing');

  const model = process.env.CEREBRAS_MODEL || 'llama3.1-8b';

  const res = await fetch('https://api.cerebras.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json'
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
  if (!res.ok) throw new Error(`Cerebras failed: ${res.status} ${text}`);

  const json = JSON.parse(text);
  return JSON.parse(json.choices?.[0]?.message?.content || '{}');
}

module.exports = { routeWithCerebras };
