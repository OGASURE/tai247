const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const config = require('../config/env');
const logger = require('../utils/logger');

const ARTIFACT_ROOT = config.TAI_ARTIFACT_ROOT || '/tmp/tai-artifacts';
const TTL_SECONDS = Number(config.TAI_ARTIFACT_TTL_SECONDS || 3600);

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cleanupOldArtifacts() {
  try {
    if (!fs.existsSync(ARTIFACT_ROOT)) return;

    const now = Date.now();

    function walk(dir) {
      for (const item of fs.readdirSync(dir)) {
        const full = path.join(dir, item);
        const stat = fs.statSync(full);

        if (stat.isDirectory()) {
          walk(full);
          try {
            if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
          } catch (_) {}
        } else if (now - stat.mtimeMs > TTL_SECONDS * 1000) {
          fs.unlinkSync(full);
        }
      }
    }

    walk(ARTIFACT_ROOT);
  } catch (error) {
    logger.warn({ error: error.message }, 'Artifact cleanup failed');
  }
}

async function saveArtifact({ buffer, agent = 'general', type = 'file', ext = 'bin' }) {
  cleanupOldArtifacts();

  const safeAgent = String(agent).replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeType = String(type).replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeExt = String(ext).replace(/[^a-zA-Z0-9]/g, '') || 'bin';

  const dir = path.join(ARTIFACT_ROOT, safeAgent, safeType);
  ensureDir(dir);

  const fileName = `${Date.now()}_${randomUUID()}.${safeExt}`;
  const fullPath = path.join(dir, fileName);

  fs.writeFileSync(fullPath, buffer);

  const relativePath = `${safeAgent}/${safeType}/${fileName}`;
  const gatewayBase = String(
    config.TAI_ARTIFACT_PUBLIC_URL ||
    config.WABA_GATEWAY_URL ||
    'http://127.0.0.1:7910'
  ).replace(/\/$/, '');

  return {
    path: fullPath,
    relativePath,
    url: `${gatewayBase}/artifacts/${relativePath}`,
    expiresAt: new Date(Date.now() + TTL_SECONDS * 1000).toISOString()
  };
}

module.exports = {
  saveArtifact,
  cleanupOldArtifacts
};
