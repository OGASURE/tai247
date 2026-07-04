#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-C : Secret Vault Validation Suite =="

mkdir -p scripts/tests

cat > scripts/tests/36gf2c_secret_vault_validation.js <<'JS'
const { supabase } = require('../../src/config/database');
const core = require('../../src/services/taiCore');

async function cleanup(secretKey) {
  await supabase
    .from('tai_secret_vault')
    .delete()
    .eq('secret_key', secretKey);
}

(async () => {
  const started = Date.now();

  const org = await core.organization.getDefaultOrganization();
  const secretKey = `test.secret.${Date.now()}`;
  const firstValue = 'tai-secret-value-v1';
  const secondValue = 'tai-secret-value-v2';

  await cleanup(secretKey);

  const created = await core.secretVault.storeSecret({
    organizationId: org.id,
    secretKey,
    secretName: 'Validation Secret',
    secretValue: firstValue,
    provider: 'test',
    category: 'internal',
    environment: 'testing'
  });

  const fetched1 = await core.secretVault.getSecret({
    organizationId: org.id,
    secretKey,
    environment: 'testing'
  });

  const rotated = await core.secretVault.rotateSecret({
    organizationId: org.id,
    secretKey,
    secretName: 'Validation Secret',
    secretValue: secondValue,
    provider: 'test',
    category: 'internal',
    environment: 'testing'
  });

  const fetched2 = await core.secretVault.getSecret({
    organizationId: org.id,
    secretKey,
    environment: 'testing'
  });

  await core.secretVault.disableSecret({
    organizationId: org.id,
    secretKey,
    environment: 'testing'
  });

  const disabledFetch = await core.secretVault.getSecret({
    organizationId: org.id,
    secretKey,
    environment: 'testing'
  });

  await core.secretVault.enableSecret({
    organizationId: org.id,
    secretKey,
    environment: 'testing'
  });

  const enabledFetch = await core.secretVault.getSecret({
    organizationId: org.id,
    secretKey,
    environment: 'testing'
  });

  const rows = await core.secretVault.listSecrets({
    organizationId: org.id,
    environment: 'testing',
    provider: 'test',
    limit: 20
  });

  const relevant = rows.filter(r => r.secret_key === secretKey);

  const checks = {
    createdVersionIs1: created.version === 1,
    fetched1Matches: fetched1?.value === firstValue,
    rotatedVersionIs2: rotated.version === 2,
    fetched2Matches: fetched2?.value === secondValue,
    disabledReturnsNull: disabledFetch === null,
    enabledFetchMatches: enabledFetch?.value === secondValue,
    listDoesNotExposePlaintext: relevant.every(r => !Object.prototype.hasOwnProperty.call(r, 'value')),
    maskedExists: relevant.every(r => Boolean(r.masked_value))
  };

  const failed = Object.entries(checks).filter(([, ok]) => !ok);

  await cleanup(secretKey);

  if (failed.length) {
    console.error('VALIDATION_FAILED:', failed);
    process.exit(1);
  }

  console.log({
    success: true,
    checks,
    versionsCreated: relevant.length,
    durationMs: Date.now() - started
  });
})().catch(async (err) => {
  console.error('VALIDATION_ERROR:', err.message);
  process.exit(1);
});
JS

node -c scripts/tests/36gf2c_secret_vault_validation.js

echo "Module 36G-F2-C validation suite installed."
