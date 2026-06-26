/**
 * Future Admin UX Prompt Store
 *
 * Purpose:
 * - Allow admin dashboard to update active prompts later.
 * - Keep runtime prompt logic centralized.
 * - Avoid scattered prompt fragments across services.
 *
 * Current status:
 * - Stub only.
 * - Do not wire to production until dashboard auth, audit log,
 *   rollback, and prompt versioning are ready.
 */

const PROMPT_KEYS = {
  CONVERSATION_INTENT: 'conversation_intent'
};

async function getAdminPromptOverride(promptKey) {
  // TODO:
  // Later read from DB table:
  // admin_prompts(prompt_key, prompt_text, version, active, updated_by, updated_at)
  return null;
}

async function saveAdminPromptOverride({ promptKey, promptText, updatedBy }) {
  // TODO:
  // Validate admin auth.
  // Save new version.
  // Keep previous version for rollback.
  // Write audit log.
  return {
    success: false,
    message: 'Admin prompt editing is not enabled yet.'
  };
}

module.exports = {
  PROMPT_KEYS,
  getAdminPromptOverride,
  saveAdminPromptOverride
};
