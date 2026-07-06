'use strict';

const {
  getRegistry, getRegistryRevision,
  getDashboardCache, setDashboardCache, now
} = require('./storage');
const {
  buildDependencyGraph, detectCircularDependencies,
  findBrokenDependencies, findBrokenExternalReferences,
  findOrphanAgents, findDuplicateAgents
} = require('./graph');

function dashboard() {
  const cache = getDashboardCache();
  const currentRevision = getRegistryRevision();
  if (cache && cache._revision === currentRevision) return cache;

  const registry = getRegistry(); const agents = registry.agents;
  const graph = buildDependencyGraph();
  const cycles = detectCircularDependencies();
  const broken = findBrokenDependencies();
  const brokenExt = findBrokenExternalReferences();
  const orphans = findOrphanAgents();
  const duplicates = findDuplicateAgents();

  const byCategory = {}, byRole = {}, byIndustry = {}, byStatus = {}, byRuntimeStatus = {};
  const byCertificationLevel = {}, byChannel = {}, byCountry = {}, byProvider = {};
  const byCompliance = {}, byPackage = {}, byAutonomyLevel = {}, byRiskLevel = {};

  let highRiskCount = 0, approvalRequiredCount = 0, humanReviewCount = 0;
  let humanHandoffCount = 0, supervisionRequiredCount = 0, autonomousCount = 0;
  const capabilities = new Set(), tools = new Set(), prompts = new Set(), models = new Set();

  for (const agent of agents) {
    byCategory[agent.category] = (byCategory[agent.category] || 0) + 1;
    byRole[agent.role] = (byRole[agent.role] || 0) + 1;
    if (agent.industry) byIndustry[agent.industry] = (byIndustry[agent.industry] || 0) + 1;
    byStatus[agent.status] = (byStatus[agent.status] || 0) + 1;
    byRuntimeStatus[agent.runtimeStatus] = (byRuntimeStatus[agent.runtimeStatus] || 0) + 1;
    byCertificationLevel[agent.certificationLevel] = (byCertificationLevel[agent.certificationLevel] || 0) + 1;
    for (const ch of agent.channels) byChannel[ch] = (byChannel[ch] || 0) + 1;
    for (const c of agent.countries) byCountry[c] = (byCountry[c] || 0) + 1;
    for (const p of agent.providers) byProvider[p] = (byProvider[p] || 0) + 1;
    for (const c of agent.compliance) byCompliance[c] = (byCompliance[c] || 0) + 1;
    if (agent.package) byPackage[agent.package] = (byPackage[agent.package] || 0) + 1;
    byAutonomyLevel[agent.autonomyLevel] = (byAutonomyLevel[agent.autonomyLevel] || 0) + 1;
    byRiskLevel[agent.riskLevel] = (byRiskLevel[agent.riskLevel] || 0) + 1;

    for (const cap of agent.capabilities) capabilities.add(cap);
    for (const t of agent.tools) tools.add(t);
    for (const p of agent.prompts) prompts.add(p);
    for (const m of agent.models) models.add(m);

    if (agent.riskLevel === 'high' || agent.riskLevel === 'critical') highRiskCount++;
    if (agent.requiresApproval) approvalRequiredCount++;
    if (agent.requiresHumanReview) humanReviewCount++;
    if (agent.humanHandoffRequired) humanHandoffCount++;
    if (agent.supervisionRequired) supervisionRequiredCount++;
    if (agent.autonomyLevel === 'autonomous') autonomousCount++;
  }

  const graphNodes = Object.values(graph);
  const running = graphNodes.filter(n => n.status === 'active' && n.runtimeStatus === 'running');

  const result = {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: true,
    generatedAt: now(), _revision: getRegistryRevision(),
    summary: {
      totalAgents: agents.length,
      activeAgents: agents.filter(a => a.status === 'active').length,
      runningAgents: agents.filter(a => a.runtimeStatus === 'running').length,
      certifiedAgents: agents.filter(a => a.certified).length,
      internalAgents: agents.filter(a => a.certificationLevel === 'internal').length,
      experimentalAgents: agents.filter(a => a.certificationLevel === 'experimental').length,
      communityAgents: agents.filter(a => a.certificationLevel === 'community').length,
      archivedAgents: agents.filter(a => a.status === 'archived').length,
      blockedAgents: agents.filter(a => a.status === 'blocked').length,
      categories: Object.keys(byCategory).length,
      roles: Object.keys(byRole).length,
      industries: Object.keys(byIndustry).length,
      capabilities: capabilities.size, tools: tools.size,
      prompts: prompts.size, models: models.size,
      channels: Object.keys(byChannel).length,
      countries: Object.keys(byCountry).length,
      providers: Object.keys(byProvider).length,
      packages: Object.keys(byPackage).length,
      partnerReadyCount: agents.filter(a => a.partnerReady).length,
      whiteLabelReadyCount: agents.filter(a => a.whiteLabelReady).length,
      observableCount: agents.filter(a => a.observable).length,
      explainableCount: agents.filter(a => a.explainable).length,
      evolvableCount: agents.filter(a => a.evolvable).length,
      highRiskAgents: highRiskCount,
      approvalRequiredAgents: approvalRequiredCount,
      humanReviewAgents: humanReviewCount,
      humanHandoffAgents: humanHandoffCount,
      supervisionRequiredAgents: supervisionRequiredCount,
      autonomousAgents: autonomousCount,
      brokenDependencies: broken.length,
      brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length,
      orphanAgents: orphans.length,
      duplicateAgents: duplicates.length
    },
    breakdown: {
      byCategory, byRole, byIndustry, byStatus, byRuntimeStatus,
      byCertificationLevel, byChannel, byCountry, byProvider,
      byCompliance, byPackage, byAutonomyLevel, byRiskLevel
    },
    health: {
      status: cycles.length > 0 || broken.length > 0 || brokenExt.length > 0 ? 'warning' : 'healthy',
      brokenDependencies: broken.length, brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length, orphanAgents: orphans.length,
      duplicateAgents: duplicates.length, runningActivationOrder: running.map(n => n.id)
    },
    topCategories: Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10),
    dependencies: { graph, circular: cycles },
    issues: { brokenDependencies: broken, brokenExternalReferences: brokenExt, orphanAgents: orphans, duplicateAgents: duplicates },
    auditSummary: { totalEntries: (registry.auditLog || []).length, lastEntry: registry.auditLog?.slice(-1)[0] || null }
  };

  setDashboardCache(result);
  return result;
}

module.exports = { dashboard };
