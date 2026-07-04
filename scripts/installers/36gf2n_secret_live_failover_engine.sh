#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-N : Secret Live Failover Engine =="

mkdir -p src/services/taiCore/secretFailoverEngine

cat > src/services/taiCore/secretFailoverEngine/index.js <<'JS'
const secretProviders = require('../secretProviderAdapterEngine');
const secretUsage = require('../secretUsageTelemetryEngine');
const audit = require('../auditEngine');

const DEFAULT_FAILOVER_CHAINS = {
  'groq.api_key': ['supabase', 'env'],
  'gemini.api_key': ['supabase', 'env'],
  'deepseek.api_key': ['supabase', 'env'],
  'openrouter.api_key': ['supabase', 'env'],
  'cerebras.api_key': ['supabase', 'env'],
  'paystack.secret_key': ['supabase', 'env'],
  'paystack.public_key': ['supabase', 'env'],
  'redis.password': ['supabase', 'env'],
  'supabase.service_role_key': ['supabase', 'env'],
  'supabase.anon_key': ['supabase', 'env'],
  'admin.api_key': ['supabase', 'env'],
  'qr.internal_api_key': ['supabase', 'env']
};

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function getFailoverChain(secretKey, options = {}) {
  const key = normalize(secretKey);
  return options.chain || DEFAULT_FAILOVER_CHAINS[key] || ['supabase', 'env'];
}

async function resolveWithFailover(input = {}) {
  const secretKey = normalize(input.secretKey || input.secret_key || input.key);
  if (!secretKey) throw new Error('secretKey is required.');

  const started = Date.now();
  const chain = getFailoverChain(secretKey, input);
  const attempts = [];

  for (const provider of chain) {
    try {
      const result = await secretProviders.resolveSecret({
        ...input,
        provider,
        secretKey
      });

      attempts.push({
        provider,
        found: result.found,
        source: result.source
      });

      if (result.found && result.value) {
        await secretUsage.recordUsage({
          secretKey,
          requester: input.requester || 'secretFailoverEngine',
          service: input.service || 'secret-failover',
          source: result.source || provider,
          success: true,
          latencyMs: Date.now() - started
        }).catch(() => null);

        if (provider !== chain[0]) {
          await audit.recordSecurityEvent({
            entityType: 'secret_failover',
            action: 'secret.failover.used',
            summary: `Secret failover used for ${secretKey}: ${provider}`,
            organizationId: input.organizationId || input.organization_id || null,
            metadata: {
              secret_key: secretKey,
              provider,
              chain,
              attempts
            }
          }).catch(() => null);
        }

        return {
          found: true,
          key: secretKey,
          value: result.value,
          provider,
          source: result.source,
          attempts,
          failedOver: provider !== chain[0],
          latencyMs: Date.now() - started,
          metadata: result.metadata || null
        };
      }
    } catch (error) {
      attempts.push({
        provider,
        found: false,
        error: error.message
      });
    }
  }

  await secretUsage.recordUsage({
    secretKey,
    requester: input.requester || 'secretFailoverEngine',
    service: input.service || 'secret-failover',
    source: null,
    success: false,
    reason: 'all_providers_failed',
    latencyMs: Date.now() - started
  }).catch(() => null);

  await audit.recordSecurityEvent({
    entityType: 'secret_failover',
    action: 'secret.failover.failed',
    summary: `Secret failover failed for ${secretKey}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      secret_key: secretKey,
      chain,
      attempts
    }
  }).catch(() => null);

  return {
    found: false,
    key: secretKey,
    value: null,
    provider: null,
    source: null,
    attempts,
    failedOver: false,
    latencyMs: Date.now() - started
  };
}

async function requireWithFailover(input = {}) {
  const result = await resolveWithFailover(input);
  if (!result.found || !result.value) {
    throw new Error(`Secret not found through failover chain: ${input.secretKey || input.secret_key || input.key}`);
  }
  return result.value;
}

async function failoverHealth(input = {}) {
  const chain = input.chain || ['supabase', 'env', 'memory'];
  const checks = [];

  for (const provider of chain) {
    try {
      checks.push(await secretProviders.healthCheck({ provider }));
    } catch (error) {
      checks.push({
        provider,
        healthy: false,
        error: error.message
      });
    }
  }

  return {
    healthy: checks.some(c => c.healthy),
    providers: checks
  };
}

module.exports = {
  engine: 'secretFailoverEngine',
  version: '1.0.0',
  initialized: true,

  DEFAULT_FAILOVER_CHAINS,
  getFailoverChain,
  resolveWithFailover,
  requireWithFailover,
  failoverHealth
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretFailover:" not in s:
    s = s.replace(
        "  secretProviders: require('./secretProviderAdapterEngine')",
        "  secretProviders: require('./secretProviderAdapterEngine'),\n  secretFailover: require('./secretFailoverEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretFailoverEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-N installed successfully."
