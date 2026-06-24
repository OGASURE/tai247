const { parseLedgerCorrectionIntent } = require('./groqClient');
const logger = require('../utils/logger');

async function routeIntent(message, context) {
  try {
    const raw = String(message || '').trim();

    const intent = await parseLedgerCorrectionIntent({
      userMessage: raw,
      currentState: context.workflowState,
      lastAction: context.lastAction,
      recentEntries: context.recentEntries || []
    });

    if (intent?.intent) return intent;

    if (intent?.action) {
      return {
        intent: `ledger_${intent.action}`,
        confidence: Number(intent.confidence || 0.7),
        override_state: Boolean(intent.override_state),
        target_ref: intent.target_ref || intent.ref || null,
        updates: intent.updates || null,
        clarification: intent.clarification || null,
        metadata: intent.metadata || null,
        reason: intent.reason || 'Mapped from correction intent action'
      };
    }

    return {
      intent: 'ledger_clarify',
      confidence: 0.4,
      override_state: false,
      target_ref: null,
      updates: null,
      clarification: 'Please explain what you want me to do.',
      metadata: null,
      reason: 'No clear intent returned'
    };
  } catch (error) {
    logger.error({ error: error.message, message }, 'Intent router failed');

    return {
      intent: 'ledger_clarify',
      confidence: 0.3,
      override_state: false,
      target_ref: null,
      updates: null,
      clarification: 'I need a little more clarity. What should I do?',
      metadata: null,
      reason: 'Intent router error'
    };
  }
}

module.exports = { routeIntent };
