const { checkAndSetCooldown } = require('../config/redis');
const { createSupportTicket } = require('../config/database');
const { safeSendMessage } = require('../utils/messageHelpers');
const config = require('../config/env');
const logger = require('../utils/logger');

async function handleAgent(from, user) {
  const cooldownMinutes = 10;
  const cooldownResult = await checkAndSetCooldown(`agent:cooldown:${from}`, cooldownMinutes * 60);

  if (cooldownResult.onCooldown) {
    const remainingMinutes = Math.ceil(cooldownResult.remainingSeconds / 60);
    await safeSendMessage(
      from,
      `⚠️ Agent requests limited to once every ${cooldownMinutes} minutes. Please wait ${remainingMinutes} minute${remainingMinutes !== 1 ? 's' : ''}.`,
      'agent_cooldown'
    );
    return;
  }

  await safeSendMessage(from, '🔄 Connecting you to an agent. Please describe your issue.', 'agent_user_notice');

  let ticketId = null;
  try {
    const ticket = await createSupportTicket(user.id, from, 'Agent assistance', 'general', 'User requested agent');
    ticketId = ticket.ticket_id || ticket.id;
  } catch (ticketError) {
    logger.error({ ticketError: ticketError.message, userId: user.id }, 'Failed to create support ticket');
    ticketId = `manual-${Date.now()}`;
  }

  if (config.ADMIN_PHONE) {
    await safeSendMessage(
      config.ADMIN_PHONE,
      `🆘 AGENT REQUEST\nTicket: #${String(ticketId).slice(0, 8)}\nPriority: HIGH\nUser: ${from.slice(-6)}\n\nReply "RESOLVE ${String(ticketId).slice(0, 8)}" when complete.`,
      'agent_admin_notice'
    );
  } else {
    logger.warn('ADMIN_PHONE not configured');
  }
}

async function handleCoverLetter(from, user) {
  await safeSendMessage(
    from,
    '📝 Cover letter service is coming soon. Type "cv" to build your CV first.',
    'cover_letter_coming_soon'
  );
}

async function handleReceipt(from, user) {
  await safeSendMessage(
    from,
    '🧾 Receipt service is coming soon. Type "sales" to record a sale first.',
    'receipt_coming_soon'
  );
}

module.exports = { handleAgent, handleCoverLetter, handleReceipt };
