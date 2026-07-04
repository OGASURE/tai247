#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-D : Secret Resolution Layer =="

mkdir -p src/services/taiCore/secretResolverEngine

cat > src/services/taiCore/secretResolverEngine/index.js <<'JS'
const config = require('../../../config/env');
const secretVault = require('../secretVaultEngine');

const SECRET_MAP = {
  'groq.api_key': ['GROQ_API_KEY'],
  'deepseek.api_key': ['DEEPSEEK_API_KEY'],
  'gemini.api_key': ['GEMINI_API_KEY'],
  'paystack.secret_key': ['PAYSTACK_SECRET_KEY'],
  'paystack.public_key': ['PAYSTACK_PUBLIC_KEY'],
  'admin.api_key': ['ADMIN_API_KEY'],
  'redis.password': ['REDIS_PASSWORD'],
  'supabase.service_role_key': ['SUPABASE_SERVICE_ROLE_KEY'],
  'supabase.anon_key': ['SUPABASE_ANON_KEY'],
  'openrouter.api_key': ['OPENROUTER_API_KEY'],
  'cerebras.api_key': ['CEREBRAS_API_KEY'],
  'qr.internal_api_key': ['TAI_QR_API_KEY', 'INTERNAL_API_KEY']
};

function normalizeKey(value = '') {
  return String(value || '').trim().toLowerCase();
}

function envValue(envName) {
  if (!envName) return null;
  return process.env[envName] || config[envName] || null;
}

function mappedEnvNames(secretKey) {
  return SECRET_MAP[normalizeKey(secretKey)] || [];
}

async function resolveSecret(input = {}) {
  const secretKey = normalizeKey(input.secretKey || input.secret_key || input.key);
  if (!secretKey) throw new Error('secretKey is required.');

  const organizationId = input.organizationId || input.organization_id || null;
  const environment = input.environment || process.env.NODE_ENV || 'production';
  const allowEnvFallback = input.allowEnvFallback !== false;

  try {
    const row = await secretVault.getSecret({
      organizationId,
      slug: input.slug,
      secretKey,
      environment
    });

    if (row?.value) {
      return {
        found: true,
        source: 'vault',
        key: secretKey,
        value: row.value,
        metadata: {
          provider: row.provider,
          category: row.category,
          version: row.version,
          environment: row.environment
        }
      };
    }
  } catch (error) {
    if (!allowEnvFallback) throw error;
  }

  if (allowEnvFallback) {
    for (const envName of mappedEnvNames(secretKey)) {
      const value = envValue(envName);
      if (value) {
        return {
          found: true,
          source: 'env',
          key: secretKey,
          envName,
          value
        };
      }
    }
  }

  if (input.defaultValue !== undefined) {
    return {
      found: true,
      source: 'default',
      key: secretKey,
      value: input.defaultValue
    };
  }

  return {
    found: false,
    source: null,
    key: secretKey,
    value: null
  };
}

async function get(input = {}) {
  const result = await resolveSecret(input);
  return result.value;
}

async function requireSecret(input = {}) {
  const result = await resolveSecret(input);
  if (!result.found || !result.value) {
    throw new Error(`Secret not found: ${input.secretKey || input.secret_key || input.key}`);
  }
  return result.value;
}

async function resolveMany(keys = [], options = {}) {
  const output = {};

  for (const key of keys) {
    output[key] = await resolveSecret({
      ...options,
      secretKey: key
    });
  }

  return output;
}

module.exports = {
  engine: 'secretResolverEngine',
  version: '1.0.0',
  initialized: true,

  SECRET_MAP,
  resolveSecret,
  resolveMany,
  get,
  requireSecret,
  mappedEnvNames
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretResolver:" not in s:
    s = s.replace(
        "  secretVault: require('./secretVaultEngine')",
        "  secretVault: require('./secretVaultEngine'),\n  secretResolver: require('./secretResolverEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretResolverEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-D installed successfully."
