#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-C1 : Identity Context Engine =="

mkdir -p src/services/taiCore/contextEngine

cat > src/services/taiCore/contextEngine/index.js <<'JS'
const permissions = require('../permissionEngine');

function toArray(value) {
  return Array.isArray(value) ? value : [];
}

function extractRoleCodes(roles = []) {
  return toArray(roles)
    .map(r => r?.tai_roles?.code || r?.code)
    .filter(Boolean);
}

function extractProductCodes(productAccess = []) {
  return toArray(productAccess)
    .filter(p => p.enabled !== false)
    .map(p => p.product_code)
    .filter(Boolean);
}

async function buildContext(input = {}) {
  const identity = await permissions.resolveIdentity(input);

  const permissionKeys = identity.userId
    ? await permissions.getUserPermissionKeys({
        userId: identity.userId,
        organizationId: identity.organization?.id || null
      })
    : [];

  const roleCodes = extractRoleCodes(identity.roles);
  const productCodes = extractProductCodes(identity.productAccess);

  function hasRole(roleCode) {
    return roleCodes.includes(roleCode);
  }

  function hasPermission(permissionKey) {
    return permissionKeys.includes(permissionKey);
  }

  function hasProduct(productCode) {
    return productCodes.includes(productCode);
  }

  function can(permissionKey) {
    return hasPermission(permissionKey);
  }

  return {
    userId: identity.userId,
    user: identity.profile,
    profile: identity.profile,
    organization: identity.organization,
    roles: identity.roles,
    roleCodes,
    permissions: permissionKeys,
    products: identity.productAccess,
    productCodes,
    isAuthenticated: identity.isAuthenticated,

    channel: input.channel || 'unknown',
    locale: input.locale || 'en-NG',
    request: input.request || null,
    session: input.session || null,
    metadata: input.metadata || {},

    hasRole,
    hasPermission,
    hasProduct,
    can
  };
}

async function buildAnonymousContext(input = {}) {
  return buildContext({
    ...input,
    userId: null
  });
}

module.exports = {
  engine: 'identityContextEngine',
  version: '1.0.0',
  initialized: true,
  buildContext,
  buildAnonymousContext,
  extractRoleCodes,
  extractProductCodes
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "context:" not in s:
    s = s.replace(
        "  permissions: require('./permissionEngine'),",
        "  permissions: require('./permissionEngine'),\n  context: require('./contextEngine'),"
    )
p.write_text(s)
PY

node -c src/services/taiCore/contextEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-C1 installed successfully."
