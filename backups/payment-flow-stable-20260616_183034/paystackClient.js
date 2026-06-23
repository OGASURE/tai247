const axios = require('axios');
const crypto = require('crypto');
const config = require('../config/env');
const logger = require('../utils/logger');

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

function createReference(prefix = 'tai') {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
}

async function initializePaystackTransaction({
  email,
  amount,
  reference,
  callbackUrl,
  metadata
}) {
  if (!config.PAYSTACK_SECRET_KEY) {
    throw new Error('Paystack secret key is not configured');
  }

  if (!email || !email.includes('@')) {
    email = 'ogasure@gmail.com';
  }

  const amountKobo = Math.round(Number(amount) * 100);

  if (!Number.isFinite(amountKobo) || amountKobo < 100) {
    throw new Error('Invalid Paystack amount');
  }

  const response = await axios.post(
    `${PAYSTACK_BASE_URL}/transaction/initialize`,
    {
      email,
      amount: amountKobo,
      reference,
      callback_url: callbackUrl || undefined,
      metadata
    },
    {
      headers: {
        Authorization: `Bearer ${config.PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 15000
    }
  );

  if (!response.data?.status || !response.data?.data?.authorization_url) {
    logger.error({ response: response.data }, 'Paystack initialize failed');
    throw new Error('Unable to initialize Paystack payment');
  }

  return response.data.data;
}

module.exports = {
  createReference,
  initializePaystackTransaction
};
