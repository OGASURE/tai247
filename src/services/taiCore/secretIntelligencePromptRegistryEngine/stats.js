'use strict';

const { getRegistry } = require('./storage');
const { getDependents } = require('./graph');
const { dashboard } = require('./dashboard');

function statistics() {
  const registry = getRegistry(); const prompts = registry.prompts;
  return {
    totalPrompts: prompts.length,
    averageCapabilities: prompts.reduce((s, p) => s + p.capabilities.length, 0) / (prompts.length || 1),
    averageTools: prompts.reduce((s, p) => s + p.tools.length, 0) / (prompts.length || 1),
    averageModels: prompts.reduce((s, p) => s + p.models.length, 0) / (prompts.length || 1),
    averageDependencies: prompts.reduce((s, p) => s + getDependents(p.id).length, 0) / (prompts.length || 1),
    averageDependents: prompts.reduce((s, p) => s + getDependents(p.id).length, 0) / (prompts.length || 1),
    enabledCount: prompts.filter(p => p.runtimeStatus === 'enabled').length,
    activeCount: prompts.filter(p => p.status === 'active').length,
    certifiedCount: prompts.filter(p => p.certified).length,
    partnerReadyCount: prompts.filter(p => p.partnerReady).length,
    whiteLabelReadyCount: prompts.filter(p => p.whiteLabelReady).length,
    languages: new Set(prompts.map(p => p.language)).size
  };
}

function summary() {
  const d = dashboard();
  return {
    engine: d.engine, engineVersion: d.engineVersion, registryRevision: d.registryRevision,
    initialized: true, generatedAt: d.generatedAt,
    total: d.summary.totalPrompts,
    active: d.summary.activePrompts,
    enabled: d.summary.enabledPrompts,
    certified: d.summary.certifiedPrompts,
    categories: d.summary.categories,
    types: d.summary.types,
    agents: d.summary.agents,
    health: d.health.status,
    circularDependencies: d.health.circularDependencies,
    brokenDependencies: d.health.brokenDependencies,
    brokenExternalReferences: d.health.brokenExternalReferences,
    partnerReady: d.summary.partnerReadyCount,
    whiteLabelReady: d.summary.whiteLabelReadyCount
  };
}

function health() {
  const d = dashboard();
  return {
    status: d.health.status,
    checks: {
      circularDependencies: d.health.circularDependencies === 0,
      brokenDependencies: d.health.brokenDependencies === 0,
      brokenExternalReferences: d.health.brokenExternalReferences === 0,
      hasActivePrompts: d.summary.activePrompts > 0,
      hasEnabledPrompts: d.summary.enabledPrompts > 0,
      hasCertifiedPrompts: d.summary.certifiedPrompts > 0,
      partnerReady: d.summary.partnerReadyCount > 0,
      whiteLabelReady: d.summary.whiteLabelReadyCount > 0,
      observable: d.summary.observableCount > 0,
      explainable: d.summary.explainableCount > 0,
      evolvable: d.summary.evolvableCount > 0,
      noOrphans: d.health.orphanPrompts === 0,
      noDuplicates: d.health.duplicatePrompts === 0
    },
    details: {
      brokenDependencies: d.health.brokenDependencies,
      brokenExternalReferences: d.health.brokenExternalReferences,
      circularDependencies: d.health.circularDependencies,
      orphanPrompts: d.health.orphanPrompts,
      duplicatePrompts: d.health.duplicatePrompts,
      activePrompts: d.summary.activePrompts,
      enabledPrompts: d.summary.enabledPrompts,
      certifiedPrompts: d.summary.certifiedPrompts
    }
  };
}

module.exports = { statistics, summary, health };
