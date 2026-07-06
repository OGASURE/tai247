'use strict';

const { getRegistry } = require('./storage');
const { getDependents } = require('./graph');
const { dashboard } = require('./dashboard');

function statistics() {
  const registry = getRegistry(); const features = registry.features;
  return {
    totalFeatures: features.length,
    averageDependencies: features.reduce((s, f) => s + getDependents(f.id).length, 0) / (features.length || 1),
    averageDependents: features.reduce((s, f) => s + getDependents(f.id).length, 0) / (features.length || 1),
    enabledCount: features.filter(f => f.runtimeStatus === 'enabled').length,
    activeCount: features.filter(f => f.status === 'active').length,
    certifiedCount: features.filter(f => f.certified).length,
    killSwitchCount: features.filter(f => f.killSwitch).length,
    partnerReadyCount: features.filter(f => f.partnerReady).length,
    whiteLabelReadyCount: features.filter(f => f.whiteLabelReady).length,
    categories: new Set(features.map(f => f.category)).size,
    strategies: new Set(features.map(f => f.rolloutStrategy)).size
  };
}

function summary() {
  const d = dashboard();
  return {
    engine: d.engine, engineVersion: d.engineVersion, registryRevision: d.registryRevision,
    initialized: true, generatedAt: d.generatedAt,
    total: d.summary.totalFeatures,
    active: d.summary.activeFeatures,
    enabled: d.summary.enabledFeatures,
    certified: d.summary.certifiedFeatures,
    categories: d.summary.categories,
    strategies: d.summary.strategies,
    packages: d.summary.packages,
    health: d.health.status,
    circularDependencies: d.health.circularDependencies,
    brokenDependencies: d.health.brokenDependencies,
    brokenExternalReferences: d.health.brokenExternalReferences,
    partnerReady: d.summary.partnerReadyCount,
    whiteLabelReady: d.summary.whiteLabelReadyCount,
    killSwitch: d.summary.killSwitchCount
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
      hasActiveFeatures: d.summary.activeFeatures > 0,
      hasEnabledFeatures: d.summary.enabledFeatures > 0,
      hasCertifiedFeatures: d.summary.certifiedFeatures > 0,
      partnerReady: d.summary.partnerReadyCount > 0,
      whiteLabelReady: d.summary.whiteLabelReadyCount > 0,
      observable: d.summary.observableCount > 0,
      explainable: d.summary.explainableCount > 0,
      evolvable: d.summary.evolvableCount > 0,
      noOrphans: d.health.orphanFeatures === 0,
      noDuplicates: d.health.duplicateFeatures === 0
    },
    details: {
      brokenDependencies: d.health.brokenDependencies,
      brokenExternalReferences: d.health.brokenExternalReferences,
      circularDependencies: d.health.circularDependencies,
      orphanFeatures: d.health.orphanFeatures,
      duplicateFeatures: d.health.duplicateFeatures,
      activeFeatures: d.summary.activeFeatures,
      enabledFeatures: d.summary.enabledFeatures,
      certifiedFeatures: d.summary.certifiedFeatures,
      killSwitchCount: d.summary.killSwitchCount
    }
  };
}

module.exports = { statistics, summary, health };
