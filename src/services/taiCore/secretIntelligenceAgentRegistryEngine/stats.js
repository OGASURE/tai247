'use strict';

const { getRegistry } = require('./storage');
const { getDependents } = require('./graph');
const { dashboard } = require('./dashboard');

function statistics() {
  const registry = getRegistry(); const agents = registry.agents;
  return {
    totalAgents: agents.length,
    averageCapabilities: agents.reduce((s, a) => s + a.capabilities.length, 0) / (agents.length || 1),
    averageTools: agents.reduce((s, a) => s + a.tools.length, 0) / (agents.length || 1),
    averagePrompts: agents.reduce((s, a) => s + a.prompts.length, 0) / (agents.length || 1),
    averageModels: agents.reduce((s, a) => s + a.models.length, 0) / (agents.length || 1),
    averageDependencies: agents.reduce((s, a) => s + getDependents(a.id).length, 0) / (agents.length || 1),
    averageDependents: agents.reduce((s, a) => s + getDependents(a.id).length, 0) / (agents.length || 1),
    runningCount: agents.filter(a => a.runtimeStatus === 'running').length,
    activeCount: agents.filter(a => a.status === 'active').length,
    certifiedCount: agents.filter(a => a.certified).length,
    highRiskCount: agents.filter(a => a.riskLevel === 'high' || a.riskLevel === 'critical').length,
    autonomousCount: agents.filter(a => a.autonomyLevel === 'autonomous').length,
    supervisionRequiredCount: agents.filter(a => a.supervisionRequired).length,
    humanReviewRequiredCount: agents.filter(a => a.requiresHumanReview).length,
    partnerReadyCount: agents.filter(a => a.partnerReady).length,
    whiteLabelReadyCount: agents.filter(a => a.whiteLabelReady).length
  };
}

function summary() {
  const d = dashboard();
  return {
    engine: d.engine, engineVersion: d.engineVersion, registryRevision: d.registryRevision,
    initialized: true, generatedAt: d.generatedAt,
    total: d.summary.totalAgents, active: d.summary.activeAgents,
    running: d.summary.runningAgents, certified: d.summary.certifiedAgents,
    categories: d.summary.categories, roles: d.summary.roles,
    industries: d.summary.industries,
    health: d.health.status,
    circularDependencies: d.health.circularDependencies,
    brokenDependencies: d.health.brokenDependencies,
    brokenExternalReferences: d.health.brokenExternalReferences,
    partnerReady: d.summary.partnerReadyCount,
    whiteLabelReady: d.summary.whiteLabelReadyCount,
    highRisk: d.summary.highRiskAgents,
    autonomous: d.summary.autonomousAgents,
    supervisionRequired: d.summary.supervisionRequiredAgents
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
      hasActiveAgents: d.summary.activeAgents > 0,
      hasRunningAgents: d.summary.runningAgents > 0,
      hasCertifiedAgents: d.summary.certifiedAgents > 0,
      partnerReady: d.summary.partnerReadyCount > 0,
      whiteLabelReady: d.summary.whiteLabelReadyCount > 0,
      observable: d.summary.observableCount > 0,
      explainable: d.summary.explainableCount > 0,
      evolvable: d.summary.evolvableCount > 0,
      noOrphans: d.health.orphanAgents === 0,
      noDuplicates: d.health.duplicateAgents === 0,
      noHighRisk: d.summary.highRiskAgents === 0
    },
    details: {
      brokenDependencies: d.health.brokenDependencies,
      brokenExternalReferences: d.health.brokenExternalReferences,
      circularDependencies: d.health.circularDependencies,
      orphanAgents: d.health.orphanAgents,
      duplicateAgents: d.health.duplicateAgents,
      activeAgents: d.summary.activeAgents,
      runningAgents: d.summary.runningAgents,
      certifiedAgents: d.summary.certifiedAgents,
      highRiskAgents: d.summary.highRiskAgents
    }
  };
}

module.exports = { statistics, summary, health };
