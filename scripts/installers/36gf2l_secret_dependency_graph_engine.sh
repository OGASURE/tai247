#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-L : Secret Dependency Graph Engine =="

mkdir -p src/services/taiCore/secretDependencyGraphEngine

cat > src/services/taiCore/secretDependencyGraphEngine/index.js <<'JS'
const secretResolver = require('../secretResolverEngine');
const secretUsage = require('../secretUsageTelemetryEngine');

const DEFAULT_DEPENDENCIES = {
  'groq.api_key': ['ai.gateway', 'whatsapp.ai', 'cv.builder', 'qr.assistant'],
  'deepseek.api_key': ['ai.reasoning', 'document.analysis', 'workflow.assistant'],
  'gemini.api_key': ['vision.engine', 'audio.engine', 'image.analysis', 'whatsapp.media'],
  'openrouter.api_key': ['ai.failover', 'model.router'],
  'cerebras.api_key': ['ai.fast.inference'],
  'paystack.secret_key': ['payment.webhooks', 'checkout', 'billing'],
  'paystack.public_key': ['payment.frontend', 'checkout'],
  'admin.api_key': ['admin.routes', 'operator.tools'],
  'redis.password': ['session.store', 'queue.engine', 'rate.limiter'],
  'supabase.service_role_key': ['database.admin', 'migration.tools', 'backend.services'],
  'supabase.anon_key': ['frontend.clients', 'public.api'],
  'qr.internal_api_key': ['qr.platform', 'qr.gateway', 'internal.api']
};

function normalizeKey(value = '') {
  return String(value || '').trim().toLowerCase();
}

function baseDependencies(secretKey) {
  return DEFAULT_DEPENDENCIES[normalizeKey(secretKey)] || [];
}

async function usageDependencies(secretKey, options = {}) {
  const rows = await secretUsage.listUsage({
    secretKey,
    limit: options.limit || 500
  }).catch(() => []);

  const services = new Set();
  const products = new Set();
  const requesters = new Set();

  for (const row of rows) {
    const meta = row.metadata || {};
    if (meta.service) services.add(meta.service);
    if (meta.product) products.add(meta.product);
    if (meta.requester) requesters.add(meta.requester);
  }

  return {
    services: [...services],
    products: [...products],
    requesters: [...requesters],
    usageRows: rows.length
  };
}

async function getSecretDependencies(secretKey, options = {}) {
  const key = normalizeKey(secretKey);
  if (!key) throw new Error('secretKey is required.');

  const staticDependencies = baseDependencies(key);
  const dynamic = await usageDependencies(key, options);

  const combined = [...new Set([
    ...staticDependencies,
    ...dynamic.services,
    ...dynamic.products,
    ...dynamic.requesters
  ])];

  return {
    secretKey: key,
    envNames: secretResolver.mappedEnvNames(key),
    staticDependencies,
    dynamicDependencies: dynamic,
    dependencies: combined,
    dependencyCount: combined.length
  };
}

async function buildDependencyGraph(options = {}) {
  const keys = Object.keys(secretResolver.SECRET_MAP || {});
  const nodes = [];
  const edges = [];

  for (const key of keys) {
    const deps = await getSecretDependencies(key, options);
    nodes.push({
      id: key,
      type: 'secret',
      label: key,
      envNames: deps.envNames,
      dependencyCount: deps.dependencyCount
    });

    for (const dependency of deps.dependencies) {
      nodes.push({
        id: dependency,
        type: 'dependency',
        label: dependency
      });

      edges.push({
        from: key,
        to: dependency,
        type: 'depends_on'
      });
    }
  }

  const uniqueNodes = Object.values(nodes.reduce((acc, node) => {
    acc[node.id] = acc[node.id] || node;
    return acc;
  }, {}));

  return {
    generatedAt: new Date().toISOString(),
    nodes: uniqueNodes,
    edges,
    secretCount: keys.length,
    dependencyCount: uniqueNodes.filter(n => n.type === 'dependency').length,
    edgeCount: edges.length
  };
}

async function blastRadius(secretKey, options = {}) {
  const deps = await getSecretDependencies(secretKey, options);

  return {
    secretKey: deps.secretKey,
    affectedCount: deps.dependencyCount,
    affected: deps.dependencies,
    envNames: deps.envNames,
    severity: deps.dependencyCount >= 5 ? 'high' : deps.dependencyCount >= 2 ? 'medium' : 'low'
  };
}

module.exports = {
  engine: 'secretDependencyGraphEngine',
  version: '1.0.0',
  initialized: true,

  DEFAULT_DEPENDENCIES,
  baseDependencies,
  usageDependencies,
  getSecretDependencies,
  buildDependencyGraph,
  blastRadius
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretDependencies:" not in s:
    s = s.replace(
        "  secretLockdown: require('./secretLockdownEngine')",
        "  secretLockdown: require('./secretLockdownEngine'),\n  secretDependencies: require('./secretDependencyGraphEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretDependencyGraphEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-L installed successfully."
