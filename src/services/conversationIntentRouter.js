const { groq, config, withRetry, withTimeout, safeJsonParse } = require('./groqClient');
const { getConversationIntentPrompt } = require('./conversationPromptStore');
const { normalizeIntent } = require('./conversationIntentValidator');
const logger = require('../utils/logger');
const { routeWithGemini } = require('./geminiRouterClient');
const { routeWithOpenRouter } = require('./openRouterClient');
const { routeWithCerebras } = require('./cerebrasRouterClient');
const {
  recordGroqFailure,
  recordGeminiFailure,
  resetGroq,
  resetGemini,
  bothDown,
  shouldAlert
} = require('./llmHealthMonitor');
const { notifyLLMDown } = require('./llmNotifier');

async function routeConversationIntent({ userMessage, workflowState = null, lastAction = null, recentEntries = [] }) {
  const prompt = getConversationIntentPrompt({
    userMessage,
    workflowState,
    lastAction,
    recentEntries
  });

  try {
    const completion = await withRetry(async () => {
      return await withTimeout(
        groq.chat.completions.create({
          model: config.GROQ_MODEL || 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: 'You are a strict JSON planner. Return valid JSON only.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0,
          response_format: { type: 'json_object' }
        }),
        30000,
        'Conversation intent router'
      );
    }, 2, 1000, 'groq');

    resetGroq();

    const content = completion.choices?.[0]?.message?.content || '{}';
    const parsed = safeJsonParse(content, 'conversation_intent_router');
    return normalizeIntent(parsed, userMessage);
  } catch (groqError) {
    recordGroqFailure(groqError.message);
    logger.warn({ error: groqError.message, userMessage }, 'Groq router failed, trying Gemini');

    try {
      const geminiParsed = await routeWithGemini(prompt);
      resetGemini();
      return normalizeIntent(geminiParsed, userMessage);
    } catch (geminiError) {
      recordGeminiFailure(geminiError.message);

      try {
        logger.warn({ userMessage }, 'OPENROUTER_ROUTER_ATTEMPT');
        const openRouterParsed = await routeWithOpenRouter(prompt);
        logger.info({ userMessage }, 'OPENROUTER_ROUTER_SUCCESS');
        return normalizeIntent(openRouterParsed, userMessage);
      } catch (openRouterError) {
        try {
          logger.warn({ userMessage }, 'CEREBRAS_ROUTER_ATTEMPT');
          const cerebrasParsed = await routeWithCerebras(prompt);
          logger.info({ userMessage }, 'CEREBRAS_ROUTER_SUCCESS');
          return normalizeIntent(cerebrasParsed, userMessage);
        } catch (cerebrasError) {
          logger.error({
            groqError: groqError.message,
            geminiError: geminiError.message,
            openRouterError: openRouterError.message,
            cerebrasError: cerebrasError.message,
            userMessage
          }, 'Conversation intent routing failed');

          if (bothDown() && shouldAlert()) {
            await notifyLLMDown(`${groqError.message}\n\n${geminiError.message}\n\n${openRouterError.message}\n\n${cerebrasError.message}`);
          }

          return {
            success: false,
            status: 'planner_failed',
            reason: 'all_llm_providers_failed',
            original_message: userMessage
          };
        }
      }
    }
  }
}

module.exports = { routeConversationIntent };
