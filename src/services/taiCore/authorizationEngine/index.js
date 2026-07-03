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
