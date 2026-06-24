const express = require('express');
const router = express.Router();
const { z } = require('zod');
const crypto = require('crypto');
const config = require('../config/env');
const logger = require('../utils/logger');
const { safeSendMessage, formatWalletBalance } = require('../utils/messageHelpers');

const {
  getOrCreateUser,
  getUserByPhone,
  recordAICost,
  getFeatureFlag,
  recordLedgerEntry
} = require('../config/database');

const {
  incrementRateLimit,
  checkAndSetIdempotency,
  getUserState,
  deleteUserState,
  checkAndSetCooldown
} = require('../config/redis');

const {
  transcribeAudio,
  extractImageText,
  extractDocumentText,
  classifyIntent
} = require('../services/groqClient');

const { handleCVIntent, handleCVIntake } = require('../handlers/cvHandler');
const { handleLedger, handleReport } = require('../handlers/ledgerHandler');
const { handlePayment } = require('../handlers/paymentHandler');
const { handleTemplateChoice } = require('../handlers/cvTemplateHandler');
const { handleAgent, handleCoverLetter, handleReceipt } = require('../handlers/agentHandler');
const agentRegistry = require('../services/agentRegistry');
const agentRuntime = require('../core/agentRuntime');
const cvWorkflowAgent = require('../agents/cvWorkflowAgent');
const genericWorkflowAgent = require('../agents/genericWorkflowAgent');
const ledgerWorkflowAgent = require('../agents/ledgerWorkflowAgent');

agentRuntime.registerWorkflow('cv', cvWorkflowAgent);
agentRuntime.registerWorkflow('generic', genericWorkflowAgent);
agentRuntime.registerWorkflow('ledger', ledgerWorkflowAgent);

// =====================================================
// VALIDATION SCHEMA
// =====================================================
const WebhookMessageSchema = z.object({
  entry: z.array(z.object({
    changes: z.array(z.object({
      value: z.object({
        messages: z.array(z.object({
          from: z.string(),
          id: z.string(),
          timestamp: z.string().optional(),
          text: z.object({ body: z.string() }).optional(),
          audio: z.object({ id: z.string(), mime_type: z.string().optional() }).optional(),
          image: z.object({ id: z.string(), mime_type: z.string().optional() }).optional(),
          document: z.object({ id: z.string(), filename: z.string().optional(), mime_type: z.string().optional() }).optional()
        })).optional(),
        statuses: z.array(z.object({
          id: z.string(),
          status: z.string(),
          recipient_id: z.string().optional(),
          timestamp: z.string().optional()
        })).optional()
      })
    }))
  }))
});

const VALID_INTENTS = ['cv', 'sales', 'expense', 'report', 'cover_letter', 'receipt', 'agent', 'help'];
const ALLOWED_AUDIO_TYPES = ['audio/ogg', 'audio/aac', 'audio/mp4', 'audio/mpeg', 'audio/opus', 'audio/amr', 'application/octet-stream', 'audio/3gpp', 'audio/wav', 'audio/x-wav'];
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const HELP_COMMANDS = ['help', 'menu', 'start', 'hi', 'hello', 'what can you do', 'commands'];

function conversationRouterEnabled() {
  return /^(true|1|yes|on)$/i.test(String(process.env.USE_CONVERSATION_ROUTER || ''));
}

async function tryConversationRouter({ from, user, messageText, messageId, source }) {
  if (!conversationRouterEnabled()) return false;

  const cleanText = String(messageText || '').trim();
  if (!cleanText) return false;

  try {
    const { routeConversationTurn } = require('../core/conversationRouter');

    logger.info(
      { from: from.slice(-6), source, messageText: cleanText.slice(0, 120) },
      'CONVERSATION_ROUTER_ATTEMPT'
    );

    const routed = await routeConversationTurn({
      from,
      user,
      message: cleanText,
      messageId
    });

    if (routed?.success) {
      logger.info(
        { from: from.slice(-6), source, intent: routed.intent?.intent },
        'CONVERSATION_ROUTER_HANDLED'
      );
      return true;
    }

    logger.warn(
      { from: from.slice(-6), source, error: routed?.error, intent: routed?.intent?.intent },
      'CONVERSATION_ROUTER_NOT_HANDLED'
    );

    return false;
  } catch (error) {
    logger.error(
      { error: error.message, stack: error.stack, from: from.slice(-6), source },
      'CONVERSATION_ROUTER_FAILED'
    );
    return false;
  }
}


// =====================================================
// WEBHOOK SIGNATURE VERIFICATION (Bypassed - Gateway handles it)
// =====================================================
function verifyWebhookSignature(req, res, next) {
  // Signature verification is handled by the WABA gateway
  next();
}

// =====================================================
// GET WEBHOOK VERIFICATION
// =====================================================
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === config.WABA_VERIFY_TOKEN) {
    logger.info('Webhook verified successfully');
    return res.status(200).send(challenge);
  }

  logger.warn({ mode, tokenProvided: Boolean(token) }, 'Webhook verification failed');
  return res.sendStatus(403);
});

// =====================================================
// PROCESS SINGLE MESSAGE
// =====================================================
async function processSingleMessage(message) {
  try {
    const emergencyText = String(message?.text?.body || '').trim().toLowerCase();
    const emergencyFrom = message?.from;

    if (emergencyFrom && /^(reset|reset bot|clear mode|clear state|start over|start fresh|cancel all|exit all)$/i.test(emergencyText)) {
      const { deleteUserState } = require('../config/redis');
      const { safeSendMessage } = require('../utils/messageHelpers');

      const candidates = Array.from(new Set([
        emergencyFrom,
        String(emergencyFrom || '').replace(/^234/, '0'),
        String(emergencyFrom || '').replace(/^234/, ''),
      ].filter(Boolean)));

      for (const keyPhone of candidates) {
        await deleteUserState(keyPhone);
      }

      await safeSendMessage(emergencyFrom, '✅ Bot reset done. Type LEDGER to start fresh.', 'global_reset_v2');
      return;
    }
  } catch (error) {
    console.error('GLOBAL_RESET_V2_FAILED', error.message);
  }

  console.log("🔍 processSingleMessage called with message:", JSON.stringify(message, null, 2));
  const from = message.from;
  const messageId = message.id;

  logger.info({ from: from.slice(-6), messageId }, 'Received WhatsApp message');

  try {
    await checkAndSetIdempotency(`whatsapp:${messageId}`, 86400);
  } catch (error) {
    if (error.code === 'DUPLICATE_REQUEST' || error.message === 'Request already processed') {
      logger.info({ messageId }, 'Duplicate webhook ignored');
      return;
    }
    throw error;
  }

  const rateLimit = await incrementRateLimit(`whatsapp:${from}`, 60000, 10);
  if (!rateLimit.allowed) {
    await safeSendMessage(from, '⚠️ Too many messages. Please wait.', 'rate_limit');
    return;
  }

  const userInput = message.text?.body || '';
  const lowerInput = userInput.toLowerCase().trim();

  logger.info({ from: from.slice(-6), userInput, lowerInput }, 'WHATSAPP_INPUT_DEBUG');

  if (conversationRouterEnabled() && userInput.trim()) {
    const routedUser = await getOrCreateUser(from);

    logger.info({ from: from.slice(-6), userInput }, 'HARD_ROUTER_GATE_ATTEMPT');

    await tryConversationRouter({
      from,
      user: routedUser,
      messageText: userInput,
      messageId,
      source: 'hard_router_gate'
    });

    return;
  }

  const currentState = await getUserState(from);
  const isLedgerSession =
    currentState?.data?.workflowType === 'ledger' ||
    String(currentState?.state || '').includes('ledger');

  const groupedBareLedger =
    userInput
      .split(/\r?\n|,|\band\b/i)
      .map(x => x.trim())
      .filter(Boolean)
      .filter(x => {
        const nums = x.match(/[₦#]?\s*\d[\d,]*/g) || [];
        return /[a-zA-ZÀ-ÿ]/.test(x) && nums.length >= 2;
      }).length >= 2;

  const looksLikeLedgerEntry =
    groupedBareLedger ||
    /^(ledger|sale|sales|sell|sold|expense|expenses|report|summary|balance|profit|loss|edit\b|delete\b|remove\b|discard\b|print\b|receipt\b|invoice\b|undo\b|redo\b)/i.test(lowerInput) ||
    /\b(i sell|i sold|sold|sell|bought|expense|paid|spent|mo ta|mo ra)\b/i.test(lowerInput) ||
    /\b\d+\s*(bag|bags|pack|packs|carton|cartons|crate|crates|piece|pieces|pcs|dozen|bottle|bottles|cup|cups)\b/i.test(lowerInput) ||
    /[@×]|\bx\b|\b(each|per|total)\b/i.test(lowerInput) ||
    /^[a-zA-Z][a-zA-Z\s-]{1,60}\s+\d+(?:\s+[a-zA-Z]+)?\s+\d[\d,]*$/i.test(lowerInput);

  logger.info({
    from: from.slice(-6),
    groupedBareLedger,
    looksLikeLedgerEntry,
    userInput
  }, 'LEDGER_ROUTE_DECISION');

  const looksLikeLedgerCorrection =
    /\b(wait|error|mistake|wrong|not correct|incorrect|i meant|i mean|change|correct|why did|undo|delete it|remove it)\b/i.test(lowerInput);

  if (looksLikeLedgerCorrection) {
    const correctionState = await getUserState(from);
    if (
      correctionState?.state === 'ledger_last_action' ||
      String(correctionState?.state || '').includes('ledger') ||
      correctionState?.data?.workflowType === 'ledger'
    ) {
      logger.info({ from: from.slice(-6), userInput }, 'FORCE_LEDGER_CORRECTION_ROUTE');
      const ledgerAgent = require('../agents/ledgerWorkflowAgent');
      await ledgerAgent.process(from, await getOrCreateUser(from), userInput, messageId, { id: '00000000-0000-0000-0000-000000000001', name: 'Alhaji' });
      return;
    }
  }

  const looksLikeAnyLedgerCorrectionComplaint =
    /\b(error|mistake|wrong|wahala|issue|problem|not correct|incorrect|i meant|i mean|no be|don dey|dey one place|record nonsense|entered wrong|wrong item|wrong price|wrong amount|wrong total|correct am|fix am|adjust am|you did not|you didnt|you forgot|missing|add .* to|did not add|no add)\b/i.test(lowerInput);

  if (looksLikeAnyLedgerCorrectionComplaint) {
    logger.info({ from: from.slice(-6), userInput }, 'FORCE_LEDGER_CORRECTION_GLOBAL_ROUTE');

    const routedUser = await getOrCreateUser(from);

    if (conversationRouterEnabled()) {
      logger.info({ from: from.slice(-6), userInput }, 'TRY_CONVERSATION_ROUTER_FROM_GLOBAL_CORRECTION');

      if (await tryConversationRouter({
        from,
        user: routedUser,
        messageText: userInput,
        messageId,
        source: 'global_ledger_correction'
      })) {
        return;
      }

      await safeSendMessage(
        from,
        'I could not determine the correction request. Please rephrase.',
        'router_uncertain'
      );
      return;
    }

    const ledgerAgent = require('../agents/ledgerWorkflowAgent');
    await ledgerAgent.process(
      from,
      routedUser,
      userInput,
      messageId,
      { id: '00000000-0000-0000-0000-000000000001', name: 'Alhaji' }
    );
    return;
  }

  if (looksLikeLedgerEntry || (isLedgerSession && !/^(cv|cover letter|agent|menu|help|credits|balance)$/i.test(lowerInput))) {
    logger.info({ from: from.slice(-6), userInput }, 'FORCE_LEDGER_COMMAND_ROUTE');

    const routedUser = await getOrCreateUser(from);

    if (conversationRouterEnabled()) {
      logger.info({ from: from.slice(-6), userInput }, 'TRY_CONVERSATION_ROUTER_FROM_LEDGER_COMMAND');

      if (await tryConversationRouter({
        from,
        user: routedUser,
        messageText: userInput,
        messageId,
        source: 'ledger_command_route'
      })) {
        return;
      }

      await safeSendMessage(
        from,
        'I could not determine the ledger action. Please rephrase.',
        'router_uncertain'
      );
      return;
    }

    const ledgerAgent = require('../agents/ledgerWorkflowAgent');
    await ledgerAgent.process(
      from,
      routedUser,
      userInput,
      messageId,
      { id: '00000000-0000-0000-0000-000000000001', name: 'Alhaji' }
    );
    return;
  }

  if (HELP_COMMANDS.includes(lowerInput)) {
    await safeSendMessage(from, getHelpMessage(), 'help');
    return;
  }

  if (lowerInput === 'wallet') {
    const existingUser = await getUserByPhone(from);
    if (!existingUser) {
      await safeSendMessage(from, '💳 No TAI Credits account yet. Type "cv" to start.', 'wallet_no_user');
      return;
    }
    await safeSendMessage(from, `💳 TAI Credits Balance: ₦${formatWalletBalance(existingUser.wallet_balance)}`, 'wallet_balance');
    return;
  }

  const user = await getOrCreateUser(from);
  let processedInput = userInput;
  const startTime = Date.now();

  if (message.audio) {
    await safeSendMessage(from, '🎤 Processing voice...', 'audio_processing');
    try {
      processedInput = await transcribeAudio(message.audio.id);
      await recordAICost(user.id, 'transcription', 'groq_whisper', 0, processedInput.length, 0.001, Date.now() - startTime);
    } catch (error) {
      logger.error({ error: error.message, mediaId: message.audio.id }, 'Voice processing failed');
      await safeSendMessage(
        from,
        'I couldn’t process that voice note yet. Please type the details for now, and I’ll continue from there.',
        'audio_processing_failed'
      );
      return;
    }
  } else if (message.image) {
    await safeSendMessage(from, '🖼️ Processing image...', 'image_processing');
    processedInput = await extractImageText(message.image.id);
    await recordAICost(user.id, 'vision', 'gemini_flash', 0, processedInput.length, 0.002, Date.now() - startTime);
  } else if (message.document) {
    await safeSendMessage(from, '📄 Processing document...', 'document_processing');
    processedInput = await extractDocumentText(message.document.id);
    await recordAICost(user.id, 'vision', 'gemini_flash', 0, processedInput.length, 0.002, Date.now() - startTime);
  }

  // Legacy pending_ledger confirmation disabled in router-first mode.
  // The conversation router + intentExecutor now owns ledger confirmations.
  if (!conversationRouterEnabled()) {
  const userState = await getUserState(from);
  if (userState && userState.state === 'pending_ledger') {
    const lowerResponse = processedInput.toLowerCase().trim();
    if (['yes', 'y', 'confirm', '1'].includes(lowerResponse)) {
      const pending = userState.data;
      await deleteUserState(from);
      await recordLedgerEntry(user.id, pending.type, pending.parsed.item, pending.parsed.quantity, pending.parsed.unit_price, pending.parsed.total, pending.originalInput, pending.parsed);
      await safeSendMessage(from, `✅ Confirmed: ${pending.parsed.quantity} x ${pending.parsed.item} = ₦${pending.parsed.total}`, 'ledger_confirmed');
      return;
    }
    if (['no', 'n', 'cancel', '0'].includes(lowerResponse)) {
      await deleteUserState(from);
      await safeSendMessage(from, '❌ Cancelled.', 'ledger_cancelled');
      return;
    }
    await deleteUserState(from);
  }
  }


  if (await handleTemplateChoice(from, user, processedInput)) {
    return;
  }

  if (lowerInput.startsWith('pay ')) {
    await handlePayment(from, user, userInput);
    return;
  }

  const cvFeature = await getFeatureFlag('cv_builder', true);
  const ledgerFeature = await getFeatureFlag('ledger', true);

  const activeState = await getUserState(from);

  // Legacy pending_ledger_ambiguity disabled in router-first mode.
  if (!conversationRouterEnabled()) {
  if (activeState?.state === 'pending_ledger_ambiguity') {
    const ledgerAgent = require('../agents/ledgerWorkflowAgent');
    await ledgerAgent.process(from, user, processedInput, messageId, { id: '00000000-0000-0000-0000-000000000001', name: 'Alhaji' });
    return;
  }
  }


  // Legacy pending_ledger_edit disabled in router-first mode.
  if (!conversationRouterEnabled()) {
  if (activeState?.state === 'pending_ledger_edit') {
    const ledgerAgent = require('../agents/ledgerWorkflowAgent');
    await ledgerAgent.process(from, user, processedInput, messageId, { id: '00000000-0000-0000-0000-000000000001', name: 'Alhaji' });
    return;
  }
  }


  const activeAgent = await agentRuntime.getActiveAgent(from);
  if (activeAgent?.agent) {
    await agentRuntime.process(from, user, processedInput, messageId, activeAgent.agent);
    return;
  }

  const matchedAgent = await agentRegistry.getAgentByKeyword(processedInput);
  if (matchedAgent) {
    await agentRuntime.process(from, user, processedInput, messageId, matchedAgent);
    return;
  }

  if (await handleCVIntake(from, user, processedInput, messageId, cvFeature)) {
    return;
  }
  const rawIntent = String(await classifyIntent(processedInput)).trim().toLowerCase();
  await recordAICost(user.id, 'intent_classifier', 'groq_llama_3.1', 0, rawIntent.length, 0.0005, Date.now() - startTime);

  const intent = VALID_INTENTS.includes(rawIntent) ? rawIntent : 'help';

  if (intent === 'cv') {
    await handleCVIntent(from, user, processedInput, messageId, cvFeature);
  } else if ((intent === 'sales' || intent === 'expense') && ledgerFeature && ledgerFeature.is_enabled) {
    await handleLedger(from, user, processedInput, intent);
  } else if (intent === 'report') {
    await handleReport(from, user);
  } else if (intent === 'cover_letter') {
    await handleCoverLetter(from, user);
  } else if (intent === 'receipt') {
    await handleReceipt(from, user);
  } else if (intent === 'agent') {
    await handleAgent(from, user);
  } else {
    await safeSendMessage(from, getHelpMessage(), 'fallback_help');
  }
}

// =====================================================
// PROCESS MESSAGES IN PARALLEL
// =====================================================
async function processMessagesInParallel(messages, concurrencyLimit = 5) {
  const results = [];
  const chunks = [];
  for (let i = 0; i < messages.length; i += concurrencyLimit) {
    chunks.push(messages.slice(i, i + concurrencyLimit));
  }
  for (const chunk of chunks) {
    const chunkResults = await Promise.allSettled(chunk.map(msg => processSingleMessage(msg)));

    for (const result of chunkResults) {
      if (result.status === 'rejected') {
        logger.error(
          {
            error: result.reason?.message,
            stack: result.reason?.stack
          },
          'Message processing failed'
        );
      }
    }

    results.push(...chunkResults);
  }
  return results;
}

// =====================================================
// MAIN WEBHOOK POST
// =====================================================
router.post('/webhook', verifyWebhookSignature, async (req, res) => {
  res.sendStatus(200);

  try {
    const validationResult = WebhookMessageSchema.safeParse(req.body);

    if (!validationResult.success) {
      logger.error({ error: validationResult.error }, 'Invalid webhook payload');
      return;
    }

    const value = req.body.entry?.[0]?.changes?.[0]?.value;

    const statuses = value?.statuses;
    if (Array.isArray(statuses)) {
      for (const item of statuses) {
        logger.info({ messageId: item.id, status: item.status, recipient: item.recipient_id }, 'WhatsApp status update');
        if (item.status === 'failed') {
          logger.error({ status: item }, 'WhatsApp delivery failed');
        }
      }
    }

    const messages = value?.messages || [];
    if (!messages.length) return;

    await processMessagesInParallel(messages);

  } catch (error) {
    logger.error({ error: error.message, stack: error.stack }, 'Webhook error');
  }
});

// =====================================================
// HELP MESSAGE
// =====================================================
function getHelpMessage() {
  return `📋 *TAI247 Commands*

🎯 *CV Builder*
• "cv" - Build your CV
• "pay REFERENCE" - Pay for CV

📒 *Ledger*
• "sales" - Record sale
• "expense" - Record expense
• "report" - View summary

📝 *Other*
• "cover letter" - Coming soon
• "receipt" - Coming soon
• "agent" - Talk to support
• "credits" or "balance" - Check TAI Credits balance`;
}

module.exports = router;
