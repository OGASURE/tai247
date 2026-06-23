const express = require('express');
const crypto = require('crypto');

const router = express.Router();

const {
  completeWalletTransaction,
  createWalletTransaction,
  updateCVStatus,
  getCV,
  getCVTemplateById
} = require('../config/database');

const { getQueue } = require('../config/queue');
const { safeQueueAdd } = require('../utils/messageHelpers');
const config = require('../config/env');
const logger = require('../utils/logger');

function verifyPaystackSignature(req, res, next) {
  const signature = req.headers['x-paystack-signature'];
  const payload = JSON.stringify(req.body);

  if (!signature) {
    return res.status(401).json({ error: 'No signature provided' });
  }

  const expectedSignature = crypto
    .createHmac('sha512', config.PAYSTACK_SECRET_KEY)
    .update(payload)
    .digest('hex');

  if (signature !== expectedSignature) {
    logger.error('Paystack signature mismatch - possible fraud attempt');
    return res.status(401).json({ error: 'Invalid signature' });
  }

  next();
}

router.post('/webhook', verifyPaystackSignature, async (req, res) => {
  res.sendStatus(200);

  try {
    const event = req.body;
    const { event: eventType, data } = event;

    logger.info(
      {
        eventType,
        reference: data?.reference,
        service: data?.metadata?.service,
        amount: data?.amount
      },
      'Paystack webhook received'
    );

    if (eventType !== 'charge.success') return;

    const { reference, amount, metadata = {} } = data;
    const paidAmount = Number(amount) / 100;

    if (metadata.service === 'cv_direct_payment') {
      const cvId = metadata.cv_id;
      const userId = metadata.user_id;
      const from = metadata.phone;
      const expectedAmount = Number(metadata.amount);

      if (!cvId || !userId || !from) {
        logger.error({ reference, metadata }, 'Invalid CV direct payment metadata');
        return;
      }

      if (Number.isFinite(expectedAmount) && paidAmount < expectedAmount) {
        logger.error({ reference, paidAmount, expectedAmount, cvId }, 'Underpaid CV direct payment');
        return;
      }

      const cv = await getCV(userId, cvId);

      if (!cv || cv.user_id !== userId) {
        logger.error({ reference, cvId, userId }, 'CV not found or user mismatch after Paystack payment');
        return;
      }

      let selectedTemplate = null;

      if (cv.selected_template_id) {
        selectedTemplate = await getCVTemplateById(cv.selected_template_id);
      }

      await updateCVStatus(cvId, 'processing', null);

      const queue = getQueue();
      await safeQueueAdd(
        queue,
        'pdf-clean',
        {
          from,
          userId,
          cvId,
          cvData: cv.cv_data,
          template: selectedTemplate,
          price: paidAmount,
          paymentReference: reference,
          paymentSource: 'paystack_direct'
        },
        { jobId: `pdf-clean-${String(cvId).replace(/[^a-zA-Z0-9_-]/g, '-')}` }
      );

      logger.info({ reference, cvId, userId, paidAmount }, 'CV direct payment queued for clean PDF');
      return;
    }

    // Legacy / future TAI Credits top-up flow
    await createWalletTransaction(
      metadata.user_id,
      paidAmount,
      'topup',
      'wallet_funding',
      reference,
      { webhook_received: true }
    );

    await completeWalletTransaction(reference, 'completed');

  } catch (error) {
    logger.error({ error: error.message, stack: error.stack }, 'Paystack webhook error');
  }
});

module.exports = router;
