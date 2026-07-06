'use strict';

const { getPrompt, updatePrompt, listPrompts } = require('./registry');
const { CERTIFICATION_LEVELS } = require('./constants');
const { now } = require('./helpers');

function certifyPrompt(id, certificateData = {}, actor = 'system') {
  const existing = getPrompt(id);
  if (!existing) return { success: false, reason: 'PROMPT_NOT_FOUND', id };
  const updates = {
    certified: true,
    certifiedAt: certificateData.certifiedAt || now(),
    certifiedBy: certificateData.certifiedBy || actor,
    certificateId: certificateData.certificateId || `cert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    certificationLevel: certificateData.certificationLevel || 'certified'
  };
  if (!CERTIFICATION_LEVELS.includes(updates.certificationLevel)) return { success: false, reason: 'INVALID_CERTIFICATION_LEVEL', level: updates.certificationLevel };
  return updatePrompt(id, updates, actor);
}

function decertifyPrompt(id, reason = 'revoked', actor = 'system') {
  const existing = getPrompt(id);
  if (!existing) return { success: false, reason: 'PROMPT_NOT_FOUND', id };
  if (!existing.certified) return { success: false, reason: 'PROMPT_NOT_CERTIFIED', id };
  const updates = {
    certified: false, certifiedAt: null, certifiedBy: null,
    certificateId: null, certificationLevel: 'internal',
    metadata: { ...existing.metadata, decertifiedAt: now(), decertifiedBy: actor, decertificationReason: reason }
  };
  return updatePrompt(id, updates, actor);
}

function isCertified(id) { const p = getPrompt(id); return p ? p.certified === true : false; }
function isCertificationLevel(id, level) { const p = getPrompt(id); return p ? p.certificationLevel === level : false; }
function listCertifiedPrompts(filter = {}) { return listPrompts({ ...filter, status: 'certified', certified: true }); }

module.exports = { certifyPrompt, decertifyPrompt, isCertified, isCertificationLevel, listCertifiedPrompts };
