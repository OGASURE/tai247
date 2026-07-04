#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-E : ENV Secret Importer =="

mkdir -p src/services/taiCore/secretImportEngine

cat > src/services/taiCore/secretImportEngine/index.js <<'JS'
const config = require('../../../config/env');
const organizationEngine = require('../organizationEngine');
const secretVault = require('../secretVaultEngine');
const secretResolver = require('../secretResolverEngine');

function envValue(envName) {
  return process.env[envName] || config[envName] || null;
}

function secretMapEntries() {
  return Object.entries(secretResolver.SECRET_MAP || {});
}

async function importOne(secretKey, options = {}) {
  const org = await organizationEngine.resolveOrganizationContext(options);
  const envNames = secretResolver.mappedEnvNames(secretKey);
  const envName = envNames.find(name => envValue(name));
  const value = envName ? envValue(envName) : null;

  if (!value) {
    return { secretKey, imported: false, reason: 'missing_env_value' };
  }

  const existing = await secretVault.getLatestSecretRow({
    organizationId: org.id,
    secretKey,
    environment: options.environment || 'production'
  });

  if (existing && !options.overwrite) {
    return { secretKey, imported: false, reason: 'exists', version: existing.version };
  }

  if (options.dryRun) {
    return { secretKey, imported: false, reason: 'dry_run', envName };
  }

  const stored = await secretVault.storeSecret({
    organizationId: org.id,
    secretKey,
    secretName: options.secretName || secretKey,
    secretValue: value,
    provider: secretKey.split('.')[0],
    category: options.category || 'env',
    environment: options.environment || 'production',
    metadata: {
      imported_from_env: true,
      env_name: envName
    }
  });

  return {
    secretKey,
    imported: true,
    envName,
    version: stored.version
  };
}

async function importAllFromEnv(options = {}) {
  const results = [];

  for (const [secretKey] of secretMapEntries()) {
    results.push(await importOne(secretKey, options));
  }

  return {
    success: true,
    imported: results.filter(r => r.imported).length,
    skipped: results.filter(r => !r.imported).length,
    results
  };
}

module.exports = {
  engine: 'secretImportEngine',
  version: '1.0.0',
  initialized: true,

  importOne,
  importAllFromEnv,
  secretMapEntries
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretImport:" not in s:
    s = s.replace(
        "  secretResolver: require('./secretResolverEngine')",
        "  secretResolver: require('./secretResolverEngine'),\n  secretImport: require('./secretImportEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretImportEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-E installed successfully."
