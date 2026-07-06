'use strict';

const {
  getRegistry, getRegistryRevision,
  getDashboardCache, setDashboardCache, now
} = require('./storage');
const {
  buildDependencyGraph, detectCircularDependencies,
  findBrokenDependencies, findBrokenExternalReferences,
  findOrphanFeatures, findDuplicateFeatures
} = require('./graph');

function dashboard() {
  const cache = getDashboardCache();
  const currentRevision = getRegistryRevision();
  if (cache && cache._revision === currentRevision) return cache;

  const registry = getRegistry(); const features = registry.features;
  const graph = buildDependencyGraph();
  const cycles = detectCircularDependencies();
  const broken = findBrokenDependencies();
  const brokenExt = findBrokenExternalReferences();
  const orphans = findOrphanFeatures();
  const duplicates = findDuplicateFeatures();

  const byCategory = {}, byStrategy = {}, byStatus = {}, byRuntimeStatus = {};
  const byCertificationLevel = {}, byPackage = {};

  let enabledCount = 0, disabledCount = 0, killSwitchCount = 0;

  for (const feature of features) {
    byCategory[feature.category] = (byCategory[feature.category] || 0) + 1;
    byStrategy[feature.rolloutStrategy] = (byStrategy[feature.rolloutStrategy] || 0) + 1;
    byStatus[feature.status] = (byStatus[feature.status] || 0) + 1;
    byRuntimeStatus[feature.runtimeStatus] = (byRuntimeStatus[feature.runtimeStatus] || 0) + 1;
    byCertificationLevel[feature.certificationLevel] = (byCertificationLevel[feature.certificationLevel] || 0) + 1;
    if (feature.package) byPackage[feature.package] = (byPackage[feature.package] || 0) + 1;

    if (feature.runtimeStatus === 'enabled') enabledCount++;
    if (feature.runtimeStatus === 'disabled') disabledCount++;
    if (feature.killSwitch) killSwitchCount++;
  }

  const graphNodes = Object.values(graph);
  const running = graphNodes.filter(n => n.status === 'active' && n.runtimeStatus === 'enabled');

  const result = {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: true,
    generatedAt: now(), _revision: getRegistryRevision(),
    summary: {
      totalFeatures: features.length,
      activeFeatures: features.filter(f => f.status === 'active').length,
      enabledFeatures: features.filter(f => f.runtimeStatus === 'enabled').length,
      certifiedFeatures: features.filter(f => f.certified).length,
      archivedFeatures: features.filter(f => f.status === 'archived').length,
      blockedFeatures: features.filter(f => f.status === 'blocked').length,
      categories: Object.keys(byCategory).length,
      strategies: Object.keys(byStrategy).length,
      packages: Object.keys(byPackage).length,
      enabledCount, disabledCount, killSwitchCount,
      partnerReadyCount: features.filter(f => f.partnerReady).length,
      whiteLabelReadyCount: features.filter(f => f.whiteLabelReady).length,
      observableCount: features.filter(f => f.observable).length,
      explainableCount: features.filter(f => f.explainable).length,
      evolvableCount: features.filter(f => f.evolvable).length,
      brokenDependencies: broken.length,
      brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length,
      orphanFeatures: orphans.length,
      duplicateFeatures: duplicates.length
    },
    breakdown: {
      byCategory, byStrategy, byStatus, byRuntimeStatus,
      byCertificationLevel, byPackage
    },
    health: {
      status: cycles.length > 0 || broken.length > 0 || brokenExt.length > 0 ? 'warning' : 'healthy',
      brokenDependencies: broken.length, brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length, orphanFeatures: orphans.length,
      duplicateFeatures: duplicates.length, enabledExecutionOrder: running.map(n => n.id)
    },
    topCategories: Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10),
    dependencies: { graph, circular: cycles },
    issues: { brokenDependencies: broken, brokenExternalReferences: brokenExt, orphanFeatures: orphans, duplicateFeatures: duplicates },
    auditSummary: { totalEntries: (registry.auditLog || []).length, lastEntry: registry.auditLog?.slice(-1)[0] || null }
  };

  setDashboardCache(result);
  return result;
}

module.exports = { dashboard };
