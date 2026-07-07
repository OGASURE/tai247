/**
 * Secret Intelligence Model Registry Engine - Certification
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const model = require('./model');
const {
    validateCertificationRequirements,
    validateModel
} = require('./validation');
const {
    deepClone,
    generateChecksum
} = require('./helpers');

const CERTIFICATION_STATUS = {
    CERTIFIED: 'certified',
    SUSPENDED: 'suspended',
    EXPIRED: 'expired',
    PENDING: 'pending',
    REVOKED: 'revoked',
    DECERTIFIED: 'decertified'
};

async function certifyModel(modelId, certifiedBy = 'system', options = {}) {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    if (modelData.certified) {
        throw new Error(`Model "${modelId}" is already certified`);
    }

    const requirements = evaluateCertificationRequirements(modelData, options.strict || false);
    if (!requirements.valid) {
        throw new Error(`Model "${modelId}" does not meet certification requirements: ${requirements.message}`);
    }

    const history = [...(modelData.certificationHistory || [])];
    history.push({
        action: 'certify',
        by: certifiedBy,
        timestamp: new Date().toISOString(),
        reason: options.reason || 'Certification granted',
        metadata: options.metadata || {}
    });

    const certification = {
        certified: true,
        certifiedBy: certifiedBy,
        certifiedAt: new Date().toISOString(),
        certificationStatus: CERTIFICATION_STATUS.CERTIFIED,
        certificationScore: requirements.percentage,
        certificationRequirements: requirements,
        certificationMetadata: options.metadata || {},
        certificationChecksum: generateChecksum(JSON.stringify({
            id: modelId,
            certifiedBy: certifiedBy,
            timestamp: new Date().toISOString()
        })),
        expiresAt: options.expiresAt || null,
        certificationHistory: history
    };

    const updates = {
        certified: true,
        certifiedBy: certifiedBy,
        certifiedAt: certification.certifiedAt,
        certificationStatus: CERTIFICATION_STATUS.CERTIFIED,
        certificationScore: certification.certificationScore,
        certificationRequirements: certification.certificationRequirements,
        certificationMetadata: certification.certificationMetadata,
        certificationChecksum: certification.certificationChecksum,
        expiresAt: certification.expiresAt,
        certificationHistory: history
    };

    const result = await storage.updateModel(modelId, updates);
    return deepClone(result);
}

async function decertifyModel(modelId, decertifiedBy = 'system', reason = '') {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    if (!modelData.certified) {
        throw new Error(`Model "${modelId}" is not certified`);
    }

    if (modelData.certificationStatus === CERTIFICATION_STATUS.REVOKED) {
        throw new Error(`Model "${modelId}" certification is already revoked`);
    }

    const history = [...(modelData.certificationHistory || [])];
    history.push({
        action: 'decertify',
        by: decertifiedBy,
        timestamp: new Date().toISOString(),
        reason: reason || 'Certification revoked'
    });

    const updates = {
        certified: false,
        certifiedBy: null,
        certifiedAt: null,
        certificationStatus: CERTIFICATION_STATUS.DECERTIFIED,
        decertifiedBy: decertifiedBy,
        decertifiedAt: new Date().toISOString(),
        decertificationReason: reason,
        certificationHistory: history
    };

    const result = await storage.updateModel(modelId, updates);
    return deepClone(result);
}

async function suspendCertification(modelId, suspendedBy = 'system', reason = '') {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    if (!modelData.certified) {
        throw new Error(`Model "${modelId}" is not certified`);
    }

    if (modelData.certificationStatus === CERTIFICATION_STATUS.SUSPENDED) {
        throw new Error(`Model "${modelId}" certification is already suspended`);
    }

    if (modelData.certificationStatus === CERTIFICATION_STATUS.REVOKED) {
        throw new Error(`Cannot suspend revoked certification for model "${modelId}"`);
    }

    const history = [...(modelData.certificationHistory || [])];
    history.push({
        action: 'suspend',
        by: suspendedBy,
        timestamp: new Date().toISOString(),
        reason: reason || 'Certification suspended'
    });

    const updates = {
        certificationStatus: CERTIFICATION_STATUS.SUSPENDED,
        suspendedBy: suspendedBy,
        suspendedAt: new Date().toISOString(),
        suspensionReason: reason,
        certificationHistory: history
    };

    const result = await storage.updateModel(modelId, updates);
    return deepClone(result);
}

async function restoreCertification(modelId, restoredBy = 'system', reason = '') {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    if (!modelData.certified) {
        throw new Error(`Model "${modelId}" is not certified`);
    }

    if (modelData.certificationStatus !== CERTIFICATION_STATUS.SUSPENDED) {
        throw new Error(`Model "${modelId}" certification is not suspended`);
    }

    const requirements = evaluateCertificationRequirements(modelData, false);
    if (!requirements.valid) {
        throw new Error(`Model "${modelId}" no longer meets certification requirements: ${requirements.message}`);
    }

    const history = [...(modelData.certificationHistory || [])];
    history.push({
        action: 'restore',
        by: restoredBy,
        timestamp: new Date().toISOString(),
        reason: reason || 'Certification restored'
    });

    const updates = {
        certificationStatus: CERTIFICATION_STATUS.CERTIFIED,
        suspendedBy: null,
        suspendedAt: null,
        suspensionReason: null,
        certificationScore: requirements.percentage,
        certificationRequirements: requirements,
        certificationHistory: history
    };

    const result = await storage.updateModel(modelId, updates);
    return deepClone(result);
}

async function renewCertification(modelId, renewedBy = 'system', options = {}) {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    if (!modelData.certified) {
        throw new Error(`Model "${modelId}" is not certified`);
    }

    if (modelData.certificationStatus === CERTIFICATION_STATUS.REVOKED) {
        throw new Error(`Cannot renew revoked certification for model "${modelId}"`);
    }

    const requirements = evaluateCertificationRequirements(modelData, options.strict || false);
    if (!requirements.valid) {
        throw new Error(`Model "${modelId}" does not meet certification requirements: ${requirements.message}`);
    }

    const history = [...(modelData.certificationHistory || [])];
    history.push({
        action: 'renew',
        by: renewedBy,
        timestamp: new Date().toISOString(),
        reason: options.reason || 'Certification renewed'
    });

    const updates = {
        certifiedBy: renewedBy,
        certifiedAt: new Date().toISOString(),
        certificationStatus: CERTIFICATION_STATUS.CERTIFIED,
        certificationScore: requirements.percentage,
        certificationRequirements: requirements,
        expiresAt: options.expiresAt || null,
        certificationHistory: history
    };

    const result = await storage.updateModel(modelId, updates);
    return deepClone(result);
}

async function expireCertification(modelId, expiredBy = 'system', reason = '') {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    if (!modelData.certified) {
        throw new Error(`Model "${modelId}" is not certified`);
    }

    if (modelData.certificationStatus === CERTIFICATION_STATUS.EXPIRED) {
        throw new Error(`Model "${modelId}" certification is already expired`);
    }

    if (modelData.certificationStatus === CERTIFICATION_STATUS.REVOKED) {
        throw new Error(`Cannot expire revoked certification for model "${modelId}"`);
    }

    const history = [...(modelData.certificationHistory || [])];
    history.push({
        action: 'expire',
        by: expiredBy,
        timestamp: new Date().toISOString(),
        reason: reason || 'Certification expired'
    });

    const updates = {
        certificationStatus: CERTIFICATION_STATUS.EXPIRED,
        expiredBy: expiredBy,
        expiredAt: new Date().toISOString(),
        expirationReason: reason,
        certificationHistory: history
    };

    const result = await storage.updateModel(modelId, updates);
    return deepClone(result);
}

async function isCertified(modelId) {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        return false;
    }
    return modelData.certified === true && 
           modelData.certificationStatus === CERTIFICATION_STATUS.CERTIFIED;
}

async function getCertification(modelId) {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    if (!modelData.certified) {
        return null;
    }

    return {
        id: modelData.id,
        name: modelData.name,
        certified: modelData.certified,
        certifiedBy: modelData.certifiedBy,
        certifiedAt: modelData.certifiedAt,
        certificationStatus: modelData.certificationStatus || CERTIFICATION_STATUS.CERTIFIED,
        certificationScore: modelData.certificationScore || 0,
        certificationRequirements: modelData.certificationRequirements || null,
        certificationMetadata: modelData.certificationMetadata || {},
        certificationChecksum: modelData.certificationChecksum || null,
        expiresAt: modelData.expiresAt || null,
        suspendedBy: modelData.suspendedBy || null,
        suspendedAt: modelData.suspendedAt || null,
        suspensionReason: modelData.suspensionReason || null,
        decertifiedBy: modelData.decertifiedBy || null,
        decertifiedAt: modelData.decertifiedAt || null,
        decertificationReason: modelData.decertificationReason || null
    };
}

async function getCertificationStatus(modelId) {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    const isCertified = modelData.certified === true;
    const status = modelData.certificationStatus || 
                   (isCertified ? CERTIFICATION_STATUS.CERTIFIED : CERTIFICATION_STATUS.DECERTIFIED);

    return {
        id: modelData.id,
        name: modelData.name,
        certified: isCertified,
        status: status,
        statusMessage: getStatusMessage(status),
        score: modelData.certificationScore || 0,
        certifiedBy: modelData.certifiedBy || null,
        certifiedAt: modelData.certifiedAt || null,
        expiresAt: modelData.expiresAt || null,
        lastUpdated: modelData.updatedAt
    };
}

function getStatusMessage(status) {
    const messages = {
        [CERTIFICATION_STATUS.CERTIFIED]: 'Certification is active and valid',
        [CERTIFICATION_STATUS.SUSPENDED]: 'Certification is temporarily suspended',
        [CERTIFICATION_STATUS.EXPIRED]: 'Certification has expired',
        [CERTIFICATION_STATUS.PENDING]: 'Certification is pending review',
        [CERTIFICATION_STATUS.REVOKED]: 'Certification has been revoked',
        [CERTIFICATION_STATUS.DECERTIFIED]: 'Certification has been removed'
    };
    return messages[status] || 'Unknown certification status';
}

async function getCertificationHistory(modelId, limit = 50) {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    const history = modelData.certificationHistory || [];
    const sorted = [...history].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return sorted.slice(0, limit);
}

async function getCertificationSummary() {
    const models = await storage.getModels();
    const total = models.length;
    const certified = models.filter(m => m.certified === true);
    const certifiedCount = certified.length;
    const suspended = models.filter(m => m.certificationStatus === CERTIFICATION_STATUS.SUSPENDED).length;
    const expired = models.filter(m => m.certificationStatus === CERTIFICATION_STATUS.EXPIRED).length;
    const revoked = models.filter(m => m.certificationStatus === CERTIFICATION_STATUS.REVOKED).length;
    const pending = models.filter(m => m.certificationStatus === CERTIFICATION_STATUS.PENDING).length;

    const certifiedWithScore = certified.filter(m => m.certificationScore !== undefined);
    const averageScore = certifiedWithScore.length > 0 
        ? certifiedWithScore.reduce((sum, m) => sum + (m.certificationScore || 0), 0) / certifiedWithScore.length 
        : 0;

    const providerBreakdown = {};
    for (const model of certified) {
        const provider = model.provider || 'unknown';
        if (!providerBreakdown[provider]) providerBreakdown[provider] = 0;
        providerBreakdown[provider]++;
    }

    const familyBreakdown = {};
    for (const model of certified) {
        const family = model.family || 'unknown';
        if (!familyBreakdown[family]) familyBreakdown[family] = 0;
        familyBreakdown[family]++;
    }

    const statusBreakdown = {
        certified: certifiedCount,
        suspended: suspended,
        expired: expired,
        revoked: revoked,
        pending: pending,
        decertified: total - certifiedCount - suspended - expired - revoked - pending
    };

    return {
        timestamp: new Date().toISOString(),
        totalModels: total,
        certifiedCount: certifiedCount,
        certificationRate: total > 0 ? (certifiedCount / total * 100).toFixed(2) : 0,
        averageScore: averageScore,
        statusBreakdown: statusBreakdown,
        providerBreakdown: providerBreakdown,
        familyBreakdown: familyBreakdown
    };
}

async function getCertificationStatistics() {
    const models = await storage.getModels();
    const certified = models.filter(m => m.certified === true);
    const certifiedCount = certified.length;

    const scores = certified.map(m => m.certificationScore || 0);
    const validScores = scores.filter(s => s > 0);

    const averageScore = validScores.length > 0 
        ? validScores.reduce((sum, s) => sum + s, 0) / validScores.length 
        : 0;

    const minScore = validScores.length > 0 ? Math.min(...validScores) : 0;
    const maxScore = validScores.length > 0 ? Math.max(...validScores) : 0;

    const distribution = {
        excellent: certified.filter(m => (m.certificationScore || 0) >= 90).length,
        good: certified.filter(m => (m.certificationScore || 0) >= 70 && (m.certificationScore || 0) < 90).length,
        fair: certified.filter(m => (m.certificationScore || 0) >= 50 && (m.certificationScore || 0) < 70).length,
        poor: certified.filter(m => (m.certificationScore || 0) < 50 && (m.certificationScore || 0) > 0).length,
        unknown: certified.filter(m => m.certificationScore === undefined || m.certificationScore === null).length
    };

    return {
        timestamp: new Date().toISOString(),
        totalCertified: certifiedCount,
        averageScore: averageScore,
        minScore: minScore,
        maxScore: maxScore,
        distribution: distribution
    };
}

async function getCertifiedModels(options = {}) {
    return await model.findCertifiedModels(options);
}

async function getPendingCertification(options = {}) {
    const models = await storage.getModels();
    let filtered = models.filter(m => m.certificationStatus === CERTIFICATION_STATUS.PENDING);
    
    if (options.provider) {
        const providers = Array.isArray(options.provider) ? options.provider : [options.provider];
        filtered = filtered.filter(m => providers.includes(m.provider));
    }
    
    if (options.family) {
        const families = Array.isArray(options.family) ? options.family : [options.family];
        filtered = filtered.filter(m => families.includes(m.family));
    }
    
    return filtered.map(m => deepClone(m));
}

async function getExpiredCertifications(options = {}) {
    const models = await storage.getModels();
    let filtered = models.filter(m => m.certificationStatus === CERTIFICATION_STATUS.EXPIRED);
    
    if (options.provider) {
        const providers = Array.isArray(options.provider) ? options.provider : [options.provider];
        filtered = filtered.filter(m => providers.includes(m.provider));
    }
    
    if (options.family) {
        const families = Array.isArray(options.family) ? options.family : [options.family];
        filtered = filtered.filter(m => families.includes(m.family));
    }
    
    return filtered.map(m => deepClone(m));
}

async function getSuspendedCertifications(options = {}) {
    const models = await storage.getModels();
    let filtered = models.filter(m => m.certificationStatus === CERTIFICATION_STATUS.SUSPENDED);
    
    if (options.provider) {
        const providers = Array.isArray(options.provider) ? options.provider : [options.provider];
        filtered = filtered.filter(m => providers.includes(m.provider));
    }
    
    if (options.family) {
        const families = Array.isArray(options.family) ? options.family : [options.family];
        filtered = filtered.filter(m => families.includes(m.family));
    }
    
    return filtered.map(m => deepClone(m));
}

async function listCertifiedModels(options = {}) {
    return await model.findCertifiedModels(options);
}

async function validateCertification(modelId) {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    const validation = validateModel(modelData, false);
    if (!validation.valid) {
        return {
            valid: false,
            errors: validation.errors,
            warnings: validation.warnings
        };
    }

    const requirements = evaluateCertificationRequirements(modelData, false);
    return {
        valid: requirements.valid,
        score: requirements.percentage,
        requirements: requirements,
        errors: requirements.missing || [],
        warnings: []
    };
}

async function evaluateCertificationRequirements(modelData, strict = false) {
    return validateCertificationRequirements(modelData, strict);
}

async function recertifyAll(options = {}) {
    const models = await storage.getModels();
    const results = {
        total: models.length,
        certified: 0,
        failed: 0,
        skipped: 0,
        errors: []
    };

    for (const modelData of models) {
        if (!modelData.certified) {
            results.skipped++;
            continue;
        }

        try {
            const requirements = validateCertificationRequirements(modelData, options.strict || false);
            if (!requirements.valid) {
                await expireCertification(modelData.id, 'system', 'Failed recertification requirements');
                results.failed++;
                continue;
            }

            const history = [...(modelData.certificationHistory || [])];
            history.push({
                action: 'recertify',
                by: options.recertifiedBy || 'system',
                timestamp: new Date().toISOString(),
                reason: 'Scheduled recertification'
            });

            const updates = {
                certificationStatus: CERTIFICATION_STATUS.CERTIFIED,
                certificationScore: requirements.percentage,
                certificationRequirements: requirements,
                certifiedAt: new Date().toISOString(),
                certificationHistory: history
            };

            await storage.updateModel(modelData.id, updates);
            results.certified++;
        } catch (e) {
            results.failed++;
            results.errors.push({ id: modelData.id, error: e.message });
        }
    }

    return {
        ...results,
        timestamp: new Date().toISOString(),
        success: results.failed === 0
    };
}

async function batchCertify(modelIds, certifiedBy = 'system', options = {}) {
    const results = {
        total: modelIds.length,
        certified: 0,
        failed: 0,
        errors: []
    };

    for (const id of modelIds) {
        try {
            await certifyModel(id, certifiedBy, options);
            results.certified++;
        } catch (e) {
            results.failed++;
            results.errors.push({ id: id, error: e.message });
        }
    }

    return {
        ...results,
        timestamp: new Date().toISOString()
    };
}

async function batchDecertify(modelIds, decertifiedBy = 'system', reason = '') {
    const results = {
        total: modelIds.length,
        decertified: 0,
        failed: 0,
        errors: []
    };

    for (const id of modelIds) {
        try {
            await decertifyModel(id, decertifiedBy, reason);
            results.decertified++;
        } catch (e) {
            results.failed++;
            results.errors.push({ id: id, error: e.message });
        }
    }

    return {
        ...results,
        timestamp: new Date().toISOString()
    };
}

async function importCertification(modelId, certificationData, importedBy = 'system') {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    const history = [...(modelData.certificationHistory || [])];
    history.push({
        action: 'import',
        by: importedBy,
        timestamp: new Date().toISOString(),
        reason: 'Certification imported',
        metadata: { source: 'import' }
    });

    const updates = {
        certified: true,
        certifiedBy: certificationData.certifiedBy || importedBy,
        certifiedAt: certificationData.certifiedAt || new Date().toISOString(),
        certificationStatus: certificationData.certificationStatus || CERTIFICATION_STATUS.CERTIFIED,
        certificationScore: certificationData.certificationScore || 0,
        certificationRequirements: certificationData.certificationRequirements || null,
        certificationMetadata: certificationData.certificationMetadata || {},
        expiresAt: certificationData.expiresAt || null,
        certificationHistory: history
    };

    const result = await storage.updateModel(modelId, updates);
    return deepClone(result);
}

async function exportCertification(modelId) {
    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    if (!modelData.certified) {
        throw new Error(`Model "${modelId}" is not certified`);
    }

    return {
        id: modelData.id,
        name: modelData.name,
        certified: modelData.certified,
        certifiedBy: modelData.certifiedBy,
        certifiedAt: modelData.certifiedAt,
        certificationStatus: modelData.certificationStatus || CERTIFICATION_STATUS.CERTIFIED,
        certificationScore: modelData.certificationScore || 0,
        certificationRequirements: modelData.certificationRequirements || null,
        certificationMetadata: modelData.certificationMetadata || {},
        expiresAt: modelData.expiresAt || null,
        exportedAt: new Date().toISOString(),
        exportedBy: 'system'
    };
}

async function clearCertificationCache() {
    storage.clearCache();
    return { cleared: true, timestamp: new Date().toISOString() };
}

module.exports = {
    CERTIFICATION_STATUS,
    certifyModel,
    decertifyModel,
    suspendCertification,
    restoreCertification,
    renewCertification,
    expireCertification,
    isCertified,
    getCertification,
    getCertificationStatus,
    getCertificationHistory,
    getCertificationSummary,
    getCertificationStatistics,
    getCertifiedModels,
    getPendingCertification,
    getExpiredCertifications,
    getSuspendedCertifications,
    listCertifiedModels,
    validateCertification,
    evaluateCertificationRequirements,
    recertifyAll,
    batchCertify,
    batchDecertify,
    importCertification,
    exportCertification,
    clearCertificationCache
};