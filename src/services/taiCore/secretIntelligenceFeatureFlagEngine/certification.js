'use strict';

const { getFeature, updateFeature, listFeatures } = require('./registry');
const { CERTIFICATION_LEVELS } = require('./constants');
const { now } = require('./helpers');

function certifyFeature(id, certificateData = {}, actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  const updates = {
    certified: true,
    certifiedAt: certificateData.certifiedAt || now(),
    certifiedBy: certificateData.certifiedBy || actor,
    certificateId: certificateData.certificateId || `cert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    certificationLevel: certificateData.certificationLevel || 'certified'
  };
  if (!CERTIFICATION_LEVELS.includes(updates.certificationLevel)) return { success: false, reason: 'INVALID_CERTIFICATION_LEVEL', level: updates.certificationLevel };
  return updateFeature(id, updates, actor);
}

function decertifyFeature(id, reason = 'revoked', actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  if (!existing.certified) return { success: false, reason: 'FEATURE_NOT_CERTIFIED', id };
  const updates = {
    certified: false, certifiedAt: null, certifiedBy: null,
    certificateId: null, certificationLevel: 'internal',
    metadata: { ...existing.metadata, decertifiedAt: now(), decertifiedBy: actor, decertificationReason: reason }
  };
  return updateFeature(id, updates, actor);
}

function isCertified(id) { const f = getFeature(id); return f ? f.certified === true : false; }
function isCertificationLevel(id, level) { const f = getFeature(id); return f ? f.certificationLevel === level : false; }
function listCertifiedFeatures(filter = {}) { return listFeatures({ ...filter, status: 'certified', certified: true }); }

module.exports = { certifyFeature, decertifyFeature, isCertified, isCertificationLevel, listCertifiedFeatures };
