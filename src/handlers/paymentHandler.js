const { getCVByShortId, deductWallet, refundWallet, updateCVStatus, getUserByPhone, getSystemConfig } = require('../config/database');
const { getQueue } = require('../config/queue');
const { getWhatsAppIdempotencyKey } = require('../services/idempotency');
const { safeSendMessage, safeQueueAdd, formatWalletBalance, isValidShortId, DuplicateJobError } = require('../utils/messageHelpers');
const config = require('../config/env');
const logger = require('../utils/logger');
const { createReference, initializePaystackTransaction } = require('../services/paystackClient');

async function getCVPriceByTier(tier) {
  const fallback = {
    basic: Number(config.PRICE_CV_BASIC || 500),
    premium: Number(config.PRICE_CV_PREMIUM || 1500),
    executive: Number(config.PRICE_CV_EXECUTIVE || 3000)
  };

  try {
    const pricing = await getSystemConfig('pricing');

    const cvPricing = pricing?.cv || pricing?.cv_builder || {};
    const dbPrice = Number(cvPricing[`${tier}_price`] || cvPricing[tier]);

    if (Number.isFinite(dbPrice) && dbPrice > 0) {
      return dbPrice;
    }
  } catch (error) {
    logger.warn({ error: error.message }, 'Failed to load pricing config, using env fallback');
  }

  return fallback[tier] || fallback.basic;
}


async function handlePayment(from, user, userInput) {
  let price = Number(config.PRICE_CV_BASIC || 500);
  let cv = null;

  try {
    const match = userInput.match(/pay\s+([a-zA-Z0-9-]+)/i);
    if (!match || !isValidShortId(match[1])) {
      await safeSendMessage(from, '❌ Invalid reference. Example: "PAY abc12345"', 'invalid_pay_reference');
      return;
    }

    cv = await getCVByShortId(user.id, match[1]);
    if (!cv || cv.status !== 'preview') {
      await safeSendMessage(from, '❌ Invalid or already paid.', 'invalid_cv_payment');
      return;
    }

    const tier = String(cv.template_tier || cv.cv_data?.template_tier || cv.cv_data?.tier || 'basic').toLowerCase();

    const selectedTemplatePrice = Number(cv.selected_template_price);
    if (Number.isFinite(selectedTemplatePrice) && selectedTemplatePrice > 0) {
      price = selectedTemplatePrice;
    } else {
      price = await getCVPriceByTier(tier);
    }

    const fresh = await getUserByPhone(from);
    const paystackReference = createReference('cv');

    const payment = await initializePaystackTransaction({
      email: fresh?.email || null,
      amount: price,
      reference: paystackReference,
      metadata: {
        service: 'cv_direct_payment',
        user_id: user.id,
        phone: from,
        cv_id: cv.id,
        short_id: cv.id.slice(0, 8),
        amount: price,
        source: 'whatsapp'
      }
    });

    logger.info(
      { cvId: cv.id, userId: user.id, amount: price, reference: paystackReference },
      'Paystack direct checkout created'
    );

    await safeSendMessage(
      from,
      `💰 CV costs ₦${price.toLocaleString()}.\n` +
        `💳 TAI Credits Balance: ₦${formatWalletBalance(fresh?.wallet_balance)}\n\n` +
        `Pay directly here:\n${payment.authorization_url}\n\n` +
        `After payment, your clean CV will be sent automatically.`,
      'paystack_direct_checkout'
    );

  } catch (error) {
    logger.error(
      { error: error.message, stack: error.stack, from: from.slice(-6), cvId: cv?.id, amount: price },
      'Payment handling failed'
    );

    await safeSendMessage(from, '❌ Payment failed. Please try again.', 'payment_failed');
  }
}

module.exports = { handlePayment };
