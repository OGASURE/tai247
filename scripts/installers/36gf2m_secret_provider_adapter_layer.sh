#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-M : Secret Provider Adapter Layer =="

mkdir -p src/services/taiCore/secretProviderAdapterEngine

cat > src/services/taiCore/secretProviderAdapterEngine/index.js <<'JS'
const secretVault = require('../secretVaultEngine');
const secretResolver = require('../secretResolverEngine');

const providers = new Map();

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function envProvider() {
  return {
    name: 'env',
    type: 'environment',
    async getSecret(input = {}) {
      return secretResolver.resolveSecret({
        ...input,
        allowEnvFallback: true
      });
    },
    async healthCheck() {
      return { healthy: true, provider: 'env' };
    }
  };
}

function supabaseVaultProvider() {
  return {
    name: 'supabase',
    type: 'vault',
    async getSecret(input = {}) {
      const row = await secretVault.getSecret(input);
      return row ? {
        found: true,
        source: 'vault',
        key: input.secretKey || input.secret_key || input.key,
        value: row.value,
        metadata: {
          provider: row.provider,
          category: row.category,
          version: row.version,
          environment: row.environment
        }
      } : {
        found: false,
        source: 'vault',
        key: input.secretKey || input.secret_key || input.key,
        value: null
      };
    },
    async storeSecret(input = {}) {
      return secretVault.storeSecret(input);
    },
    async rotateSecret(input = {}) {
      return secretVault.rotateSecret(input);
    },
    async healthCheck() {
      const rows = await secretVault.listSecrets({ limit: 1 }).catch(() => []);
      return { healthy: true, provider: 'supabase', sampleRows: rows.length };
    }
  };
}

function memoryProvider() {
  const store = new Map();

  return {
    name: 'memory',
    type: 'memory',
    async getSecret(input = {}) {
      const key = normalize(input.secretKey || input.secret_key || input.key);
      const value = store.get(key) || null;
      return { found: Boolean(value), source: 'memory', key, value };
    },
    async storeSecret(input = {}) {
      const key = normalize(input.secretKey || input.secret_key || input.key);
      const value = input.secretValue ?? input.secret_value ?? input.value;
      store.set(key, value);
      return { success: true, key, source: 'memory' };
    },
    async rotateSecret(input = {}) {
      return this.storeSecret(input);
    },
    async healthCheck() {
      return { healthy: true, provider: 'memory', keys: store.size };
    }
  };
}

function registerProvider(name, provider) {
  if (!name || !provider) throw new Error('name and provider are required.');
  providers.set(normalize(name), provider);
  return provider;
}

function getProvider(name = null) {
  const providerName = normalize(name || process.env.SECRET_PROVIDER || 'supabase');
  const provider = providers.get(providerName);
  if (!provider) throw new Error(`Secret provider not registered: ${providerName}`);
  return provider;
}

function listProviders() {
  return [...providers.entries()].map(([name, provider]) => ({
    name,
    type: provider.type || 'custom',
    healthy: typeof provider.healthCheck === 'function'
  }));
}

async function resolveSecret(input = {}) {
  const provider = getProvider(input.providerName || input.provider_name || input.provider);
  return provider.getSecret(input);
}

async function storeSecret(input = {}) {
  const provider = getProvider(input.providerName || input.provider_name || input.provider);
  if (typeof provider.storeSecret !== 'function') {
    throw new Error(`Provider does not support storeSecret: ${provider.name}`);
  }
  return provider.storeSecret(input);
}

async function rotateSecret(input = {}) {
  const provider = getProvider(input.providerName || input.provider_name || input.provider);
  if (typeof provider.rotateSecret !== 'function') {
    throw new Error(`Provider does not support rotateSecret: ${provider.name}`);
  }
  return provider.rotateSecret(input);
}

async function healthCheck(input = {}) {
  const provider = getProvider(input.providerName || input.provider_name || input.provider);
  if (typeof provider.healthCheck !== 'function') {
    return { healthy: false, provider: provider.name, reason: 'health_check_not_supported' };
  }
  return provider.healthCheck(input);
}

registerProvider('env', envProvider());
registerProvider('supabase', supabaseVaultProvider());
registerProvider('memory', memoryProvider());

module.exports = {
  engine: 'secretProviderAdapterEngine',
  version: '1.0.0',
  initialized: true,

  registerProvider,
  getProvider,
  listProviders,
  resolveSecret,
  storeSecret,
  rotateSecret,
  healthCheck
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretProviders:" not in s:
    s = s.replace(
        "  secretDependencies: require('./secretDependencyGraphEngine')",
        "  secretDependencies: require('./secretDependencyGraphEngine'),\n  secretProviders: require('./secretProviderAdapterEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretProviderAdapterEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-M installed successfully."
