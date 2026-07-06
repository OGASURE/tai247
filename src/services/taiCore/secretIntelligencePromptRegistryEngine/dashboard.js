'use strict';

const {
  getRegistry, getRegistryRevision,
  getDashboardCache, setDashboardCache, now
} = require('./storage');
const {
  buildDependencyGraph, detectCircularDependencies,
  findBrokenDependencies, findBrokenExternalReferences,
  findOrphanPrompts, findDuplicatePrompts
} = require('./graph');

function dashboard() {
  const cache = getDashboardCache();
  const currentRevision = getRegistryRevision();
  if (cache && cache._revision === currentRevision) return cache;

  const registry = getRegistry(); const prompts = registry.prompts;
  const graph = buildDependencyGraph();
  const cycles = detectCircularDependencies();
  const broken = findBrokenDependencies();
  const brokenExt = findBrokenExternalReferences();
  const orphans = findOrphanPrompts();
  const duplicates = findDuplicatePrompts();

  const byCategory = {}, byType = {}, byAgent = {}, byStatus = {}, byRuntimeStatus = {};
  const byCertificationLevel = {}, byChannel = {}, byCountry = {}, byProvider = {};
  const byCompliance = {}, byPackage = {}, byLanguage = {}, byModel = {};

  for (const prompt of prompts) {
    byCategory[prompt.category] = (byCategory[prompt.category] || 0) + 1;
    byType[prompt.type] = (byType[prompt.type] || 0) + 1;
    if (prompt.agent) byAgent[prompt.agent] = (byAgent[prompt.agent] || 0) + 1;
    byStatus[prompt.status] = (byStatus[prompt.status] || 0) + 1;
    byRuntimeStatus[prompt.runtimeStatus] = (byRuntimeStatus[prompt.runtimeStatus] || 0) + 1;
    byCertificationLevel[prompt.certificationLevel] = (byCertificationLevel[prompt.certificationLevel] || 0) + 1;
    for (const ch of prompt.channels) byChannel[ch] = (byChannel[ch] || 0) + 1;
    for (const c of prompt.countries) byCountry[c] = (byCountry[c] || 0) + 1;
    for (const p of prompt.providers) byProvider[p] = (byProvider[p] || 0) + 1;
    for (const c of prompt.compliance) byCompliance[c] = (byCompliance[c] || 0) + 1;
    if (prompt.package) byPackage[prompt.package] = (byPackage[prompt.package] || 0) + 1;
    if (prompt.language) byLanguage[prompt.language] = (byLanguage[prompt.language] || 0) + 1;
    for (const m of prompt.models) byModel[m] = (byModel[m] || 0) + 1;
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
      totalPrompts: prompts.length,
      activePrompts: prompts.filter(p => p.status === 'active').length,
      enabledPrompts: prompts.filter(p => p.runtimeStatus === 'enabled').length,
      certifiedPrompts: prompts.filter(p => p.certified).length,
      internalPrompts: prompts.filter(p => p.certificationLevel === 'internal').length,
      experimentalPrompts: prompts.filter(p => p.certificationLevel === 'experimental').length,
      communityPrompts: prompts.filter(p => p.certificationLevel === 'community').length,
      archivedPrompts: prompts.filter(p => p.status === 'archived').length,
      blockedPrompts: prompts.filter(p => p.status === 'blocked').length,
      categories: Object.keys(byCategory).length,
      types: Object.keys(byType).length,
      agents: Object.keys(byAgent).length,
      capabilities: new Set(prompts.flatMap(p => p.capabilities)).size,
      tools: new Set(prompts.flatMap(p => p.tools)).size,
      models: new Set(prompts.flatMap(p => p.models)).size,
      channels: Object.keys(byChannel).length,
      countries: Object.keys(byCountry).length,
      providers: Object.keys(byProvider).length,
      packages: Object.keys(byPackage).length,
      languages: Object.keys(byLanguage).length,
      partnerReadyCount: prompts.filter(p => p.partnerReady).length,
      whiteLabelReadyCount: prompts.filter(p => p.whiteLabelReady).length,
      observableCount: prompts.filter(p => p.observable).length,
      explainableCount: prompts.filter(p => p.explainable).length,
      evolvableCount: prompts.filter(p => p.evolvable).length,
      brokenDependencies: broken.length,
      brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length,
      orphanPrompts: orphans.length,
      duplicatePrompts: duplicates.length
    },
    breakdown: {
      byCategory, byType, byAgent, byStatus, byRuntimeStatus,
      byCertificationLevel, byChannel, byCountry, byProvider,
      byCompliance, byPackage, byLanguage, byModel
    },
    health: {
      status: cycles.length > 0 || broken.length > 0 || brokenExt.length > 0 ? 'warning' : 'healthy',
      brokenDependencies: broken.length, brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length, orphanPrompts: orphans.length,
      duplicatePrompts: duplicates.length, enabledExecutionOrder: running.map(n => n.id)
    },
    topCategories: Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10),
    dependencies: { graph, circular: cycles },
    issues: { brokenDependencies: broken, brokenExternalReferences: brokenExt, orphanPrompts: orphans, duplicatePrompts: duplicates },
    auditSummary: { totalEntries: (registry.auditLog || []).length, lastEntry: registry.auditLog?.slice(-1)[0] || null }
  };

  setDashboardCache(result);
  return result;
}

module.exports = { dashboard };
