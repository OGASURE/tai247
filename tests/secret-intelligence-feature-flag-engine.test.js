'use strict';

const assert = require('assert');
const registry = require('../src/services/taiCore/secretIntelligenceFeatureFlagEngine');

(async () => {
  console.log('🧪 Testing W31 Feature Flag Engine...');

  assert.strictEqual(registry.engine, 'secretIntelligenceFeatureFlagEngine');
  assert.strictEqual(registry.version, '1.0.0');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerFeature, 'function');
  assert.strictEqual(typeof registry.getFeature, 'function');
  assert.strictEqual(typeof registry.listFeatures, 'function');
  assert.strictEqual(typeof registry.updateFeature, 'function');
  assert.strictEqual(typeof registry.removeFeature, 'function');
  assert.strictEqual(typeof registry.certifyFeature, 'function');
  assert.strictEqual(typeof registry.decertifyFeature, 'function');
  assert.strictEqual(typeof registry.isCertified, 'function');
  assert.strictEqual(typeof registry.findByCategory, 'function');
  assert.strictEqual(typeof registry.findByStrategy, 'function');
  assert.strictEqual(typeof registry.findByCertificationLevel, 'function');
  assert.strictEqual(typeof registry.buildDependencyGraph, 'function');
  assert.strictEqual(typeof registry.detectCircularDependencies, 'function');
  assert.strictEqual(typeof registry.resolveExecutionOrder, 'function');
  assert.strictEqual(typeof registry.dashboard, 'function');
  assert.strictEqual(typeof registry.report, 'function');
  assert.strictEqual(typeof registry.writeReport, 'function');
  assert.strictEqual(typeof registry.health, 'function');
  assert.strictEqual(typeof registry.statistics, 'function');
  assert.strictEqual(typeof registry.summary, 'function');
  assert.strictEqual(typeof registry.exportRegistry, 'function');
  assert.strictEqual(typeof registry.backupRegistry, 'function');
  assert.strictEqual(typeof registry.getRegistryManifest, 'function');
  assert.strictEqual(typeof registry.enableFeature, 'function');
  assert.strictEqual(typeof registry.disableFeature, 'function');
  assert.strictEqual(typeof registry.toggleFeature, 'function');
  assert.strictEqual(typeof registry.evaluateFeature, 'function');
  assert.strictEqual(typeof registry.isFeatureEnabled, 'function');

  const testFeature = await registry.registerFeature({
    name: 'test-feature', slug: 'test-feature', title: 'Test Feature',
    description: 'A test feature for W31 validation',
    category: 'core', rolloutStrategy: 'manual',
    status: 'draft',
    defaultState: false, currentState: false, priority: 50,
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testFeature.success, true);
  assert.ok(testFeature.feature.id);

  const retrieved = registry.getFeature(testFeature.feature.id);
  assert.strictEqual(retrieved.name, 'test-feature');
  assert.strictEqual(retrieved.status, 'draft');

  const certified = await registry.certifyFeature(testFeature.feature.id, {
    certifiedBy: 'test_runner', certificationLevel: 'certified'
  });
  assert.strictEqual(certified.success, true);
  assert.strictEqual(certified.feature.certified, true);

  const isCert = registry.isCertified(testFeature.feature.id);
  assert.strictEqual(isCert, true);

  const decertified = await registry.decertifyFeature(testFeature.feature.id, 'test_revocation', 'test_runner');
  assert.strictEqual(decertified.success, true);
  assert.strictEqual(decertified.feature.certified, false);

  const enabled = await registry.enableFeature(testFeature.feature.id, 'test_runner');
  assert.strictEqual(enabled.success, true);
  assert.strictEqual(enabled.feature.runtimeStatus, 'enabled');
  assert.strictEqual(enabled.feature.currentState, true);

  const disabled = await registry.disableFeature(testFeature.feature.id, 'test_runner');
  assert.strictEqual(disabled.success, true);
  assert.strictEqual(disabled.feature.runtimeStatus, 'disabled');
  assert.strictEqual(disabled.feature.currentState, false);

  const toggled = await registry.toggleFeature(testFeature.feature.id, 'test_runner');
  assert.strictEqual(toggled.success, true);
  assert.strictEqual(toggled.feature.runtimeStatus, 'enabled');
  assert.strictEqual(toggled.feature.currentState, true);

  const evaluated = registry.evaluateFeature(testFeature.feature.id, { userId: 'test-123' });
  assert.strictEqual(evaluated.enabled, true);

  const isEnabled = registry.isFeatureEnabled(testFeature.feature.id, { userId: 'test-123' });
  assert.strictEqual(isEnabled, true);

  assert.ok(registry.findByCategory('core').length >= 1);
  assert.ok(registry.findByTag('test').length >= 1);

  const graph = registry.buildDependencyGraph();
  assert.ok(typeof graph === 'object');
  assert.ok(graph[testFeature.feature.id]);

  const order = registry.resolveExecutionOrder();
  assert.ok(Array.isArray(order));

  const dash = registry.dashboard();
  assert.strictEqual(dash.engine, 'secretIntelligenceFeatureFlagEngine');
  assert.ok(dash.summary.totalFeatures >= 1);

  const health = registry.health();
  assert.ok(health.status === 'healthy' || health.status === 'warning');

  const stats = registry.statistics();
  assert.ok(stats.totalFeatures >= 1);

  const summary = registry.summary();
  assert.ok(summary.total >= 1);

  const manifest = registry.getRegistryManifest();
  assert.strictEqual(manifest.engine, 'secretIntelligenceFeatureFlagEngine');

  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(exported.data.features);

  const backup = registry.backupRegistry();
  assert.strictEqual(backup.success, true);
  assert.ok(backup.backupPath);

  await registry.removeFeature(testFeature.feature.id, true, 'test_cleanup');
  assert.strictEqual(registry.getFeature(testFeature.feature.id), null);

  console.log('✅ All W31 tests passed');
  process.exit(0);
})().catch((err) => {
  console.error('❌ Test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
