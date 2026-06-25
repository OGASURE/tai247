const logger = require('../utils/logger');

async function notifyLLMDown(reason) {
  logger.error(
    {
      reason,
      alertTarget: 'admin_dashboard_or_external_channel_required'
    },
    'LLM_PROVIDER_DOWN_ALERT'
  );
}

module.exports = {
  notifyLLMDown
};
