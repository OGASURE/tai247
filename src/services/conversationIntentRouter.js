const { groq, config, withRetry, withTimeout, safeJsonParse } = require('./groqClient');
const { getConversationIntentPrompt } = require('./conversationPromptStore');
const { normalizeIntent } = require('./conversationIntentValidator');
const logger = require('../utils/logger');
const { routeWithGemini } = require('./geminiRouterClient');

async function routeConversationIntent({ userMessage, workflowState = null, lastAction = null, recentEntries = [] }) {
  try {
    const prompt = getConversationIntentPrompt({
      userMessage,
      workflowState,
      lastAction,
      recentEntries
    });

    const completion = await withRetry(async () => {
      return await withTimeout(
        groq.chat.completions.create({
          model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: 'You are a strict JSON router. Return valid JSON only.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0,
          response_format: { type: 'json_object' }
        }),
        30000,
        'Conversation intent router'
      );
    }, 2, 1000, 'groq');

    const content = completion.choices?.[0]?.message?.content || '{}';
    const parsed = safeJsonParse(content, 'conversation_intent_router');
    return normalizeIntent(parsed, userMessage);
  } catch (error) {
    logger.warn({ error: error.message, userMessage }, 'Groq router failed, trying Gemini');

    try {
      const prompt = getConversationIntentPrompt({
        userMessage,
        workflowState,
        lastAction,
        recentEntries
      });

      const geminiParsed = await routeWithGemini(prompt);
      return normalizeIntent(geminiParsed, userMessage);
    } catch (geminiError) {
      logger.error({
        groqError: error.message,
        geminiError: geminiError.message,
        userMessage
      }, 'Conversation intent routing failed');

      return normalizeIntent({
        intent: 'ledger_clarify',
        confidence: 0.3,
        clarification: 'I need a little more clarity. What should I do?',
        reason: 'Router error'
      }, userMessage);
    }
  }
}

module.exports = { routeConversationIntent };
