const { setUserState, getUserState, deleteUserState } = require('../../config/redis');

const WIZARD_STATE = 'active_wizard';

async function startWizard(from, wizardName, data = {}, ttl = 86400) {
  await setUserState(from, WIZARD_STATE, {
    wizardName,
    stepIndex: 0,
    data,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }, ttl);
}

async function getWizard(from) {
  const state = await getUserState(from);
  if (state?.state !== WIZARD_STATE) return null;
  return state.data || null;
}

async function saveWizard(from, wizard, ttl = 86400) {
  await setUserState(from, WIZARD_STATE, {
    ...wizard,
    updatedAt: new Date().toISOString()
  }, ttl);
}

async function pauseWizard(from) {
  const wizard = await getWizard(from);
  if (!wizard) return null;

  await saveWizard(from, {
    ...wizard,
    paused: true
  }, 86400 * 7);

  return wizard;
}

async function clearWizard(from) {
  await deleteUserState(from);
}

function isWizardCommand(text = '') {
  return /^(next|skip|later|resume)$/i.test(String(text || '').trim());
}

module.exports = {
  WIZARD_STATE,
  startWizard,
  getWizard,
  saveWizard,
  pauseWizard,
  clearWizard,
  isWizardCommand
};
