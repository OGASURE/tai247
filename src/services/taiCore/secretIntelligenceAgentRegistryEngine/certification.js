'use strict';

const { getAgent, updateAgent, listAgents } = require('./registry');
const { CERTIFICATION_LEVELS } = require('./constants');
const { now } = require('./helpers');

function certifyAgent(id, certificateData = {}, actor = 'system') {
  const existing = getAgent(id);
  if (!existing) return { success: false, reason: 'AGENT_NOT_FOUND', id };
  const updates = {
    certified: true,
    certifiedAt: certificateData.certifiedAt || now(),
    certifiedBy: certificateData.certifiedBy || actor,
    certificateId: certificateData.certificateId || `cert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    certificateVersion: certificateData.certificateVersion || '1.0.0',
    certificateHash: certificateData.certificateHash || null,
    certificateIssuedAt: certificateData.certificateIssuedAt || now(),
    certificateExpiresAt: certificateData.certificateExpiresAt || null,
    certificationLevel: certificateData.certificationLevel || 'certified'
  };
  if (!CERTIFICATION_LEVELS.includes(updates.certificationLevel)) return { success: false, reason: 'INVALID_CERTIFICATION_LEVEL', level: updates.certificationLevel };
  return updateAgent(id, updates, actor);
}

function decertifyAgent(id, reason = 'revoked', actor = 'system') {
  const existing = getAgent(id);
  if (!existing) return { success: false, reason: 'AGENT_NOT_FOUND', id };
  if (!existing.certified) return { success: false, reason: 'AGENT_NOT_CERTIFIED', id };
  const updates = {
    certified: false, certifiedAt: null, certifiedBy: null,
    certificateId: null, certificateVersion: null, certificateHash: null,
    certificateIssuedAt: null, certificateExpiresAt: null,
    certificationLevel: 'internal',
    metadata: { ...existing.metadata, decertifiedAt: now(), decertifiedBy: actor, decertificationReason: reason }
  };
  return updateAgent(id, updates, actor);
}

function isCertified(id) { const a = getAgent(id); return a ? a.certified === true : false; }
function isCertificationLevel(id, level) { const a = getAgent(id); return a ? a.certificationLevel === level : false; }
function listCertifiedAgents(filter = {}) { return listAgents({ ...filter, status: 'certified', certified: true }); }

module.exports = { certifyAgent, decertifyAgent, isCertified, isCertificationLevel, listCertifiedAgents };
