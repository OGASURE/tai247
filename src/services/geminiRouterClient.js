const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config/env');
const logger = require('../utils/logger');

const apiKey = process.env.GEMINI_API_KEY || config.GEMINI_API_KEY;

if (!apiKey) {
  logger.warn('GEMINI_API_KEY not found');
}

const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

function safeJsonParse(text) {
  try {
    return JSON.parse(
      String(text || '')
        .replace(/```json/g, '')
        .replace(/```/g, '')
        .trim()
    );
  } catch (_) {
    return null;
  }
}

async function routeWithGemini(prompt) {
  if (!genAI) throw new Error('Gemini not configured');

  const model = genAI.getGenerativeModel({
    model: process.env.GEMINI_ROUTER_MODEL || 'gemini-3.5-flash'
  });

  const result = await model.generateContent([
    {
      text: `Return valid JSON only.\n\n${prompt}`
    }
  ]);

  const text = result.response.text();
  const parsed = safeJsonParse(text);

  if (!parsed) {
    throw new Error('Gemini returned invalid JSON');
  }

  return parsed;
}

module.exports = { routeWithGemini };
