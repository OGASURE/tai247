#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-C2 : Authorization Engine =="

mkdir -p src/services/taiCore/authorizationEngine

cat > src/services/taiCore/authorizationEngine/index.js <<'JS'
function toArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function wildcardMatch(granted, requested) {
  const g = normalize(granted);
  const r = normalize(requested);

  if (!g || !r) return false;
  if (g === '*' || g === r) return true;

  if (g.endsWith('.*')) {
    const prefix = g.slice(0, -2);
    return r === prefix || r.startsWith(`${prefix}.`);
  }

  return false;
}

function hasPermission(ctx = {}, permissionKey = '') {
  const requested = normalize(permissionKey);
  return toArray(ctx.permissions).some(p => wildcardMatch(p, requested));
}

function hasRole(ctx = {}, roleCode = '') {
  const requested = normalize(roleCode);
  return toArray(ctx.roleCodes).map(normalize).includes(requested);
}

function hasProduct(ctx = {}, productCode = '') {
  const requested = normalize(productCode);
  return toArray(ctx.productCodes).map(normalize).includes(requested);
}

function can(ctx = {}, permissionKey = '') {
  return hasPermission(ctx, permissionKey);
}

function cannot(ctx = {}, permissionKey = '') {
  return !can(ctx, permissionKey);
}

function requirePermission(ctx = {}, permissionKey = '') {
  if (!can(ctx, permissionKey)) {
    const err = new Error(`Permission denied: ${permissionKey}`);
    err.code = 'PERMISSION_DENIED';
    err.statusCode = 403;
    throw err;
  }

  return true;
}

function requireRole(ctx = {}, roleCode = '') {
  if (!hasRole(ctx, roleCode)) {
    const err = new Error(`Required role missing: ${roleCode}`);
    err.code = 'ROLE_REQUIRED';
    err.statusCode = 403;
    throw err;
  }

  return true;
}

function requireProduct(ctx = {}, productCode = '') {
  if (!hasProduct(ctx, productCode)) {
    const err = new Error(`Product access denied: ${productCode}`);
    err.code = 'PRODUCT_ACCESS_DENIED';
    err.statusCode = 403;
    throw err;
  }

  return true;
}

module.exports = {
  engine: 'authorizationEngine',
  version: '1.0.0',
  initialized: true,

  wildcardMatch,
  hasPermission,
  hasRole,
  hasProduct,
  can,
  cannot,
  requirePermission,
  requireRole,
  requireProduct
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "authorization:" not in s:
    s = s.replace(
        "  context: require('./contextEngine'),",
        "  context: require('./contextEngine'),\n  authorization: require('./authorizationEngine'),"
    )
p.write_text(s)
PY

node -c src/services/taiCore/authorizationEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-C2 installed successfully."
