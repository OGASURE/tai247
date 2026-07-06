'use strict';

const assert = require('assert');
const registry = require('../src/services/taiCore/secretIntelligenceCapabilityRegistryEngine');

(async () => {
  console.log('🧪 Testing W27 Capability Registry Engine...');

  assert.strictEqual(registry.engine, 'secretIntelligenceCapabilityRegistryEngine');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerCapability, 'function');
  assert.strictEqual(typeof registry.getCapability, 'function');
  assert.strictEqual(typeof registry.listCapabilities, 'function');
  assert.strictEqual(typeof registry.buildDependencyGraph, 'function');
  assert.strictEqual(typeof registry.dashboard, 'function');
  assert.strictEqual(typeof registry.report, 'function');
  assert.strictEqual(typeof registry.health, 'function');

  const testCap = registry.registerCapability({
    name: 'test-capability',
    title: 'Test Capability',
    description: 'A test capability for W27 validation',
    category: 'core',
    status: 'draft',
    runtimeStatus: 'running',
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testCap.success, true);
  assert.ok(testCap.capability.id);

  const retrieved = registry.getCapability(testCap.capability.id);
  assert.strictEqual(retrieved.name, 'test-capability');

  const updated = registry.updateCapability(testCap.capability.id, {
    status: 'active',
    runtimeStatus: 'running'
  }, 'test_runner');

  assert.strictEqual(updated.success, true);
  assert.strictEqual(updated.capability.status, 'active');

  assert.ok(registry.listCapabilities().length > 0);
  assert.ok(registry.findByTag('test').length >= 1);
  assert.ok(registry.buildDependencyGraph()[testCap.capability.id]);
  assert.ok(Array.isArray(registry.resolveExecutionOrder()));

  const dashboard = registry.dashboard();
  assert.strictEqual(dashboard.engine, 'secretIntelligenceCapabilityRegistryEngine');

  assert.ok(['healthy', 'warning'].includes(registry.health().status));
  assert.ok(registry.statistics().totalCapabilities >= 1);
  assert.ok(registry.summary().total >= 1);
  assert.strictEqual(registry.getRegistryManifest().engine, 'secretIntelligenceCapabilityRegistryEngine');

  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(Array.isArray(exported.data.capabilities));

  registry.removeCapability(testCap.capability.id, true, 'test_cleanup');
  assert.strictEqual(registry.getCapability(testCap.capability.id), null);

  console.log('✅ All W27 tests passed');
})().catch((err) => {
  console.error('❌ Test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
