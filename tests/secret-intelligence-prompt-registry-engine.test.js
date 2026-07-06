'use strict';

const assert = require('assert');
const registry = require('../src/services/taiCore/secretIntelligencePromptRegistryEngine');

(async () => {
  console.log('🧪 Testing W30 Prompt Registry Engine...');

  assert.strictEqual(registry.engine, 'secretIntelligencePromptRegistryEngine');
  assert.strictEqual(registry.version, '1.0.0');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerPrompt, 'function');
  assert.strictEqual(typeof registry.getPrompt, 'function');
  assert.strictEqual(typeof registry.listPrompts, 'function');
  assert.strictEqual(typeof registry.updatePrompt, 'function');
  assert.strictEqual(typeof registry.removePrompt, 'function');
  assert.strictEqual(typeof registry.certifyPrompt, 'function');
  assert.strictEqual(typeof registry.decertifyPrompt, 'function');
  assert.strictEqual(typeof registry.isCertified, 'function');
  assert.strictEqual(typeof registry.findByCategory, 'function');
  assert.strictEqual(typeof registry.findByAgent, 'function');
  assert.strictEqual(typeof registry.findByCapability, 'function');
  assert.strictEqual(typeof registry.findByTool, 'function');
  assert.strictEqual(typeof registry.findByModel, 'function');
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

  const testPrompt = await registry.registerPrompt({
    name: 'test-prompt', slug: 'test-prompt', title: 'Test Prompt',
    description: 'A test prompt for W30 validation',
    category: 'system', type: 'system', status: 'draft',
    language: 'en', temperature: 0.1, maxTokens: 500,
    systemPrompt: 'This is a test prompt.',
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testPrompt.success, true);
  assert.ok(testPrompt.prompt.id);

  const retrieved = registry.getPrompt(testPrompt.prompt.id);
  assert.strictEqual(retrieved.name, 'test-prompt');
  assert.strictEqual(retrieved.status, 'draft');

  const certified = await registry.certifyPrompt(testPrompt.prompt.id, {
    certifiedBy: 'test_runner', certificationLevel: 'certified'
  });
  assert.strictEqual(certified.success, true);
  assert.strictEqual(certified.prompt.certified, true);

  const isCert = registry.isCertified(testPrompt.prompt.id);
  assert.strictEqual(isCert, true);

  const decertified = await registry.decertifyPrompt(testPrompt.prompt.id, 'test_revocation', 'test_runner');
  assert.strictEqual(decertified.success, true);
  assert.strictEqual(decertified.prompt.certified, false);

  const updated = await registry.updatePrompt(testPrompt.prompt.id, {
    status: 'active', runtimeStatus: 'enabled'
  }, 'test_runner');

  assert.strictEqual(updated.success, true);
  assert.strictEqual(updated.prompt.status, 'active');
  assert.strictEqual(updated.prompt.runtimeStatus, 'enabled');

  assert.ok(registry.findByCategory('system').length >= 1);
  assert.ok(registry.findByTag('test').length >= 1);

  const graph = registry.buildDependencyGraph();
  assert.ok(typeof graph === 'object');
  assert.ok(graph[testPrompt.prompt.id]);

  const order = registry.resolveExecutionOrder();
  assert.ok(Array.isArray(order));

  const dash = registry.dashboard();
  assert.strictEqual(dash.engine, 'secretIntelligencePromptRegistryEngine');
  assert.ok(dash.summary.totalPrompts >= 1);

  const health = registry.health();
  assert.ok(health.status === 'healthy' || health.status === 'warning');

  const stats = registry.statistics();
  assert.ok(stats.totalPrompts >= 1);

  const summary = registry.summary();
  assert.ok(summary.total >= 1);

  const manifest = registry.getRegistryManifest();
  assert.strictEqual(manifest.engine, 'secretIntelligencePromptRegistryEngine');

  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(exported.data.prompts);

  const backup = registry.backupRegistry();
  assert.strictEqual(backup.success, true);
  assert.ok(backup.backupPath);

  await registry.removePrompt(testPrompt.prompt.id, true, 'test_cleanup');
  assert.strictEqual(registry.getPrompt(testPrompt.prompt.id), null);

  console.log('✅ All W30 tests passed');
  process.exit(0);
})().catch((err) => {
  console.error('❌ Test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
