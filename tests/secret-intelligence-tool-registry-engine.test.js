'use strict';

const assert = require('assert');
const registry = require('../src/services/taiCore/secretIntelligenceToolRegistryEngine');

(async () => {
  console.log('🧪 Testing W28 Tool Registry Engine...');

  // Test exports
  assert.strictEqual(registry.engine, 'secretIntelligenceToolRegistryEngine');
  assert.strictEqual(registry.version, '1.0.0');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerTool, 'function');
  assert.strictEqual(typeof registry.getTool, 'function');
  assert.strictEqual(typeof registry.listTools, 'function');
  assert.strictEqual(typeof registry.updateTool, 'function');
  assert.strictEqual(typeof registry.removeTool, 'function');
  assert.strictEqual(typeof registry.certifyTool, 'function');
  assert.strictEqual(typeof registry.decertifyTool, 'function');
  assert.strictEqual(typeof registry.isCertified, 'function');
  assert.strictEqual(typeof registry.findByCategory, 'function');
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

  // Create test tool
  const testTool = await registry.registerTool({
    name: 'test-tool',
    title: 'Test Tool',
    description: 'A test tool for W28 validation',
    category: 'core',
    status: 'draft',
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testTool.success, true);
  assert.ok(testTool.tool.id);

  const retrieved = registry.getTool(testTool.tool.id);
  assert.strictEqual(retrieved.name, 'test-tool');
  assert.strictEqual(retrieved.status, 'draft');

  // Test certification
  const certified = await registry.certifyTool(testTool.tool.id, {
    certifiedBy: 'test_runner',
    certificationLevel: 'certified'
  });
  assert.strictEqual(certified.success, true);
  assert.strictEqual(certified.tool.certified, true);
  assert.strictEqual(certified.tool.certificationLevel, 'certified');

  const isCert = registry.isCertified(testTool.tool.id);
  assert.strictEqual(isCert, true);

  // Test decertification
  const decertified = await registry.decertifyTool(testTool.tool.id, 'test_revocation', 'test_runner');
  assert.strictEqual(decertified.success, true);
  assert.strictEqual(decertified.tool.certified, false);
  assert.strictEqual(decertified.tool.certificationLevel, 'internal');

  // Test update
  const updated = await registry.updateTool(testTool.tool.id, {
    status: 'active',
    runtimeStatus: 'running'
  }, 'test_runner');

  assert.strictEqual(updated.success, true);
  assert.strictEqual(updated.tool.status, 'active');
  assert.strictEqual(updated.tool.runtimeStatus, 'running');

  // Test search
  const byCategory = registry.findByCategory('core');
  assert.ok(byCategory.length >= 1);

  const byCertLevel = registry.findByCertificationLevel('internal');
  assert.ok(byCertLevel.length >= 1);

  // Test dependency graph
  const graph = registry.buildDependencyGraph();
  assert.ok(typeof graph === 'object');
  assert.ok(graph[testTool.tool.id]);

  // Test execution order
  const order = registry.resolveExecutionOrder();
  assert.ok(Array.isArray(order));

  // Test dashboard
  const dashboard = registry.dashboard();
  assert.strictEqual(dashboard.engine, 'secretIntelligenceToolRegistryEngine');
  assert.ok(dashboard.summary.totalTools >= 1);

  // Test health
  const health = registry.health();
  assert.ok(health.status === 'healthy' || health.status === 'warning');

  // Test statistics
  const stats = registry.statistics();
  assert.ok(stats.totalTools >= 1);

  // Test summary
  const summary = registry.summary();
  assert.ok(summary.total >= 1);

  // Test registry manifest
  const manifest = registry.getRegistryManifest();
  assert.strictEqual(manifest.engine, 'secretIntelligenceToolRegistryEngine');

  // Test export
  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(exported.data.tools);

  // Test backup
  const backup = registry.backupRegistry();
  assert.strictEqual(backup.success, true);
  assert.ok(backup.backupPath);

  // Clean up
  await registry.removeTool(testTool.tool.id, true, 'test_cleanup');
  const afterDelete = registry.getTool(testTool.tool.id);
  assert.strictEqual(afterDelete, null);

  console.log('✅ All W28 tests passed');
  process.exit(0);
})().catch((err) => {
  console.error('❌ Test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
