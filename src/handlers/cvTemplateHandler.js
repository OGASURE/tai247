const {
  getCVTemplates,
  updateCVTemplateSelection,
  getCVByShortId
} = require('../config/database');

const {
  getUserState,
  setUserState,
  deleteUserState
} = require('../config/redis');

const { safeSendMessage } = require('../utils/messageHelpers');
const logger = require('../utils/logger');

async function setPendingTemplateChoice(from, cvId, shortId) {
  await setUserState(from, 'pending_cv_template', { cvId, shortId }, 3600);
}

async function handleTemplateChoice(from, user, userInput) {
  const userState = await getUserState(from);
  if (!userState || userState.state !== 'pending_cv_template') {
    return false;
  }

  const choice = String(userInput || '').trim();
  if (!/^[1-9][0-9]*$/.test(choice)) {
    await safeSendMessage(from, 'Please reply with the template number, for example 1, 2, or 3.', 'template_choice_invalid');
    return true;
  }

  const templates = await getCVTemplates({ enabledOnly: true });
  const template = templates[Number(choice) - 1];

  if (!template) {
    await safeSendMessage(from, '❌ Invalid template choice. Please reply with a valid number from the list.', 'template_choice_out_of_range');
    return true;
  }

  const { cvId, shortId } = userState.data || {};
  if (!cvId || !shortId) {
    await deleteUserState(from);
    await safeSendMessage(from, '❌ Template session expired. Please type "cv" again.', 'template_session_invalid');
    return true;
  }

  const cv = await getCVByShortId(user.id, shortId);
  if (!cv || cv.id !== cvId || cv.status !== 'preview') {
    await deleteUserState(from);
    await safeSendMessage(from, '❌ This CV is no longer available for template selection.', 'template_cv_unavailable');
    return true;
  }

  await updateCVTemplateSelection(user.id, cvId, template);
  await deleteUserState(from);

  logger.info({ userId: user.id, cvId, templateId: template.id, price: template.price }, 'CV template selected');

  await safeSendMessage(
    from,
    `✅ Template selected: ${template.name}\n` +
      `💰 Price: ₦${Number(template.price).toLocaleString()}\n` +
      `✏️ Edits included after payment: ${template.tier === 'executive' ? '5 edits / 14 days' : template.tier === 'premium' ? '3 edits / 7 days' : '1 edit / 24 hours'}\n\n` +
      `Type "PAY ${shortId}" to unlock the clean copy.`,
    'template_selected'
  );

  return true;
}

module.exports = {
  setPendingTemplateChoice,
  handleTemplateChoice
};
