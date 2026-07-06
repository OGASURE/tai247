'use strict';

const { DASHBOARD_PATH, REPORT_PATH, writeJsonAtomic, getReportCache, setReportCache, getRegistryRevision } = require('./storage');
const { dashboard } = require('./dashboard');
const { buildDependencyGraph } = require('./graph');
const { now } = require('./helpers');

function report() {
  const cache = getReportCache();
  const currentRevision = getRegistryRevision();
  if (cache && cache._revision === currentRevision) return cache;

  const d = dashboard();
  const graph = buildDependencyGraph();
  const result = {
    engine: d.engine, engineVersion: d.engineVersion, schemaVersion: d.schemaVersion,
    registryRevision: d.registryRevision, checksum: d.checksum, initialized: true,
    title: 'Secret Intelligence Agent Registry Report',
    generatedAt: now(), _revision: getRegistryRevision(),
    purpose: 'Canonical registry of AI employees/agents available inside TAI.',
    architecture: {
      aiFirst: true, eventDriven: true, providerNeutral: true, modular: true,
      pluginBased: true, observable: true, explainable: true, extensible: true,
      multiTenant: true, countryAware: true, complianceAware: true,
      partnerReady: true, whiteLabelReady: true
    },
    dashboard: d,
    dependencies: { graph },
    brokenDependencies: d.issues.brokenDependencies,
    brokenExternalReferences: d.issues.brokenExternalReferences,
    orphanAgents: d.issues.orphanAgents,
    duplicateAgents: d.issues.duplicateAgents,
    certification: {
      certified: d.summary.certifiedAgents,
      internal: d.summary.internalAgents,
      experimental: d.summary.experimentalAgents,
      community: d.summary.communityAgents
    },
    supervision: {
      supervisionRequired: d.summary.supervisionRequiredAgents,
      autonomous: d.summary.autonomousAgents,
      humanHandoff: d.summary.humanHandoffAgents,
      humanReview: d.summary.humanReviewAgents
    },
    securityCompliance: {
      highRisk: d.summary.highRiskAgents,
      approvalRequired: d.summary.approvalRequiredAgents,
      riskLevels: d.breakdown.byRiskLevel || {}
    },
    statistics: require('./stats').statistics(),
    summary: require('./stats').summary(),
    health: require('./stats').health(),
    audit: {
      totalEntries: (d.auditSummary || {}).totalEntries || 0,
      lastEntry: (d.auditSummary || {}).lastEntry || null
    },
    recommendations: [
      'Register new agents as they become available',
      'Monitor dependency health using the dependency graph',
      'Resolve circular dependencies before deploying critical workflows',
      'Ensure all agents are observable and explainable',
      'Mark agents as partner-ready or white-label-ready where appropriate',
      'Resolve orphan agents by adding supervisor relationships or removing them',
      'Resolve duplicate agents by merging or deprecating',
      'Review certified agents periodically to ensure they meet standards',
      'Monitor runtime status to ensure critical agents are running',
      'Review audit log for unauthorized changes',
      'Review high-risk agents and ensure proper supervision and controls are in place',
      'Ensure autonomous agents have appropriate safeguards'
    ]
  };
  setReportCache(result);
  return result;
}

function writeReport() {
  const reportData = report();
  writeJsonAtomic(REPORT_PATH, reportData);
  writeJsonAtomic(DASHBOARD_PATH, dashboard());
  return { success: true, reportPath: REPORT_PATH, dashboardPath: DASHBOARD_PATH, registryPath: require('./storage').REGISTRY_PATH, report: reportData };
}

module.exports = { report, writeReport };
