#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-C3 : Product Access Engine =="

mkdir -p src/services/taiCore/productAccessEngine

cat > src/services/taiCore/productAccessEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const organizationEngine = require('../organizationEngine');

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

async function resolveOrg(input = {}) {
  return organizationEngine.resolveOrganizationContext(input);
}

async function grantProduct(input = {}) {
  const organization = await resolveOrg(input);
  const userId = input.userId || input.user_id;
  const productCode = normalize(input.productCode || input.product_code);

  if (!organization?.id) throw new Error('organization is required.');
  if (!userId) throw new Error('userId is required.');
  if (!productCode) throw new Error('productCode is required.');

  const payload = {
    organization_id: organization.id,
    user_id: userId,
    product_code: productCode,
    access_level: input.accessLevel || input.access_level || 'user',
    enabled: input.enabled !== false
  };

  const { data, error } = await supabase
    .from('tai_product_access')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to grant product access: ${error.message}`);
  return data;
}

async function listProducts(input = {}) {
  const organization = await resolveOrg(input);
  const userId = input.userId || input.user_id || null;

  let query = supabase
    .from('tai_product_access')
    .select('*')
    .order('created_at', { ascending: false });

  if (organization?.id) query = query.eq('organization_id', organization.id);
  if (userId) query = query.eq('user_id', userId);
  if (input.enabled !== undefined) query = query.eq('enabled', Boolean(input.enabled));

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list product access: ${error.message}`);
  return data || [];
}

async function getProduct(input = {}) {
  const products = await listProducts({
    ...input,
    enabled: input.enabled
  });

  const productCode = normalize(input.productCode || input.product_code);
  return products.find(p => normalize(p.product_code) === productCode) || null;
}

async function hasProduct(input = {}) {
  const found = await getProduct({
    ...input,
    enabled: true
  });

  return Boolean(found);
}

async function setProductEnabled(input = {}, enabled) {
  const organization = await resolveOrg(input);
  const userId = input.userId || input.user_id;
  const productCode = normalize(input.productCode || input.product_code);

  if (!organization?.id) throw new Error('organization is required.');
  if (!userId) throw new Error('userId is required.');
  if (!productCode) throw new Error('productCode is required.');

  const { data, error } = await supabase
    .from('tai_product_access')
    .update({ enabled: Boolean(enabled) })
    .eq('organization_id', organization.id)
    .eq('user_id', userId)
    .eq('product_code', productCode)
    .select('*');

  if (error) throw new Error(`Failed to update product access: ${error.message}`);
  return data || [];
}

async function enableProduct(input = {}) {
  return setProductEnabled(input, true);
}

async function disableProduct(input = {}) {
  return setProductEnabled(input, false);
}

async function revokeProduct(input = {}) {
  return disableProduct(input);
}

async function getEnabledProducts(input = {}) {
  return listProducts({
    ...input,
    enabled: true
  });
}

async function ensureProduct(input = {}) {
  const exists = await getProduct(input);
  if (exists) {
    if (exists.enabled === false) {
      await enableProduct(input);
      return getProduct(input);
    }
    return exists;
  }

  return grantProduct(input);
}

module.exports = {
  engine: 'productAccessEngine',
  version: '1.0.0',
  initialized: true,

  grantProduct,
  revokeProduct,
  enableProduct,
  disableProduct,
  listProducts,
  getProduct,
  hasProduct,
  getEnabledProducts,
  ensureProduct
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "productAccess:" not in s:
    s = s.replace(
        "  authorization: require('./authorizationEngine'),",
        "  authorization: require('./authorizationEngine'),\n  productAccess: require('./productAccessEngine'),"
    )
p.write_text(s)
PY

node -c src/services/taiCore/productAccessEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-C3 installed successfully."
