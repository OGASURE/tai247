'use strict';

const assert = require('assert');
const marketplace = require('../src/services/taiCore/secretIntelligenceMarketplaceEngine');

(async () => {
  assert.strictEqual(marketplace.engine, 'secretIntelligenceMarketplaceEngine');
  assert.strictEqual(marketplace.initialized, true);
  assert.ok(Array.isArray(marketplace.PACKAGE_TYPES));
  assert.ok(marketplace.PACKAGE_TYPES.includes('agent'));
  assert.ok(marketplace.PACKAGE_TYPES.includes('business_blueprint'));

  const manifest = marketplace.createPackageManifest({
    name: 'Sales AI Employee',
    type: 'agent',
    status: 'draft',
    capabilities: ['sales-ai', 'quotation', 'invoice'],
    channels: ['whatsapp', 'web']
  });

  assert.strictEqual(manifest.type, 'agent');
  assert.strictEqual(manifest.status, 'draft');
  assert.ok(manifest.providerNeutral);
  assert.ok(manifest.channelAgnostic);
  assert.ok(manifest.eventDriven);
  assert.ok(manifest.identityFirst);
  assert.ok(manifest.observable);
  assert.ok(manifest.explainable);

  const registered = marketplace.registerPackage(manifest);
  assert.strictEqual(registered.success, true);
  assert.ok(['registered', 'updated'].includes(registered.action));

  const cert = marketplace.certifyPackage(manifest.id, {
    certifiedBy: 'test',
    checks: ['manifest', 'policy', 'observability']
  });
  assert.strictEqual(cert.success, true);
  assert.strictEqual(cert.package.status, 'certified');

  const active = marketplace.activatePackage(manifest.id, {
    activatedBy: 'test'
  });
  assert.strictEqual(active.success, true);
  assert.strictEqual(active.package.status, 'active');

  const plan = marketplace.resolvePackagePlan(manifest.id);
  assert.strictEqual(plan.executable, true);
  assert.ok(plan.steps.includes('register_capability'));

  const install = marketplace.installPackage(manifest.id);
  assert.strictEqual(install.success, true);
  assert.strictEqual(install.action, 'install_simulated');

  const capabilities = marketplace.discoverCapabilities({
    capability: 'sales-ai'
  });
  assert.ok(capabilities.length >= 1);

  const dashboard = marketplace.dashboard();
  assert.strictEqual(dashboard.engine, marketplace.engine);
  assert.ok(dashboard.summary.totalPackages >= 1);

  const reportWrite = marketplace.writeReport();
  assert.strictEqual(reportWrite.success, true);
  assert.ok(reportWrite.report.title.includes('Marketplace'));

  console.log('W26 marketplace engine tests passed');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
