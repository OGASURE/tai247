'use strict';

const assert = require('assert');
const registry = require('../src/services/taiCore/secretIntelligenceAgentRegistryEngine');

(async () => {
  console.log('🧪 Testing W29 Agent Registry Engine...');

  // Test exports
  assert.strictEqual(registry.engine, 'secretIntelligenceAgentRegistryEngine');
  assert.strictEqual(registry.version, '1.0.0');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerAgent, 'function');
  assert.strictEqual(typeof registry.getAgent, 'function');
  assert.strictEqual(typeof registry.listAgents, 'function');
  assert.strictEqual(typeof registry.updateAgent, 'function');
  assert.strictEqual(typeof registry.removeAgent, 'function');
  assert.strictEqual(typeof registry.certifyAgent, 'function');
  assert.strictEqual(typeof registry.decertifyAgent, 'function');
  assert.strictEqual(typeof registry.isCertified, 'function');
  assert.strictEqual(typeof registry.findByRole, 'function');
  assert.strictEqual(typeof registry.findByCapability, 'function');
  assert.strictEqual(typeof registry.findByTool, 'function');
  assert.strictEqual(typeof registry.findByCertificationLevel, 'function');
  assert.strictEqual(typeof registry.buildDependencyGraph, 'function');
  assert.strictEqual(typeof registry.detectCircularDependencies, 'function');
  assert.strictEqual(typeof registry.resolveActivationOrder, 'function');
  assert.strictEqual(typeof registry.dashboard, 'function');
  assert.strictEqual(typeof registry.report, 'function');
  assert.strictEqual(typeof registry.writeReport, 'function');
  assert.strictEqual(typeof registry.health, 'function');
  assert.strictEqual(typeof registry.statistics, 'function');
  assert.strictEqual(typeof registry.summary, 'function');
  assert.strictEqual(typeof registry.exportRegistry, 'function');
  assert.strictEqual(typeof registry.backupRegistry, 'function');
  assert.strictEqual(typeof registry.getRegistryManifest, 'function');

  // Create test agent
  const testAgent = await registry.registerAgent({
    name: 'test-agent', title: 'Test Agent',
    description: 'A test agent for W29 validation',
    category: 'core', role: 'sales', status: 'draft',
    autonomyLevel: 'assisted', riskLevel: 'low',
    capabilities: ['test-capability-1'], tools: ['test-tool-1'],
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testAgent.success, true);
  assert.ok(testAgent.agent.id);

  const retrieved = registry.getAgent(testAgent.agent.id);
  assert.strictEqual(retrieved.name, 'test-agent');
  assert.strictEqual(retrieved.status, 'draft');
  assert.strictEqual(retrieved.role, 'sales');

  const certified = await registry.certifyAgent(testAgent.agent.id, {
    certifiedBy: 'test_runner', certificationLevel: 'certified'
  });
  assert.strictEqual(certified.success, true);
  assert.strictEqual(certified.agent.certified, true);
  assert.strictEqual(certified.agent.certificationLevel, 'certified');

  const isCert = registry.isCertified(testAgent.agent.id);
  assert.strictEqual(isCert, true);

  const decertified = await registry.decertifyAgent(testAgent.agent.id, 'test_revocation', 'test_runner');
  assert.strictEqual(decertified.success, true);
  assert.strictEqual(decertified.agent.certified, false);
  assert.strictEqual(decertified.agent.certificationLevel, 'internal');

  const updated = await registry.updateAgent(testAgent.agent.id, {
    status: 'active', runtimeStatus: 'running', autonomyLevel: 'semi-autonomous'
  }, 'test_runner');

  assert.strictEqual(updated.success, true);
  assert.strictEqual(updated.agent.status, 'active');
  assert.strictEqual(updated.agent.runtimeStatus, 'running');
  assert.strictEqual(updated.agent.autonomyLevel, 'semi-autonomous');

  assert.ok(registry.findByRole('sales').length >= 1);
  assert.ok(registry.findByCertificationLevel('internal').length >= 1);
  assert.ok(registry.findByCapability('test-capability-1').length >= 1);

  const graph = registry.buildDependencyGraph();
  assert.ok(typeof graph === 'object');
  assert.ok(graph[testAgent.agent.id]);

  const order = registry.resolveActivationOrder();
  assert.ok(Array.isArray(order));

  const dash = registry.dashboard();
  assert.strictEqual(dash.engine, 'secretIntelligenceAgentRegistryEngine');
  assert.ok(dash.summary.totalAgents >= 1);

  const health = registry.health();
  assert.ok(health.status === 'healthy' || health.status === 'warning');

  const stats = registry.statistics();
  assert.ok(stats.totalAgents >= 1);

  const summary = registry.summary();
  assert.ok(summary.total >= 1);

  const manifest = registry.getRegistryManifest();
  assert.strictEqual(manifest.engine, 'secretIntelligenceAgentRegistryEngine');

  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(exported.data.agents);

  const backup = registry.backupRegistry();
  assert.strictEqual(backup.success, true);
  assert.ok(backup.backupPath);

  await registry.removeAgent(testAgent.agent.id, true, 'test_cleanup');
  assert.strictEqual(registry.getAgent(testAgent.agent.id), null);

  console.log('✅ All W29 tests passed');
  process.exit(0);
})().catch((err) => {
  console.error('❌ Test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
