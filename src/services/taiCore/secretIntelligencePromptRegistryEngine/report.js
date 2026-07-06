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
    title: 'Secret Intelligence Prompt Registry Report',
    generatedAt: now(), _revision: getRegistryRevision(),
    purpose: 'Canonical registry of every prompt available inside TAI.',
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
    orphanPrompts: d.issues.orphanPrompts,
    duplicatePrompts: d.issues.duplicatePrompts,
    certification: {
      certified: d.summary.certifiedPrompts,
      internal: d.summary.internalPrompts,
      experimental: d.summary.experimentalPrompts,
      community: d.summary.communityPrompts
    },
    statistics: require('./stats').statistics(),
    summary: require('./stats').summary(),
    health: require('./stats').health(),
    audit: {
      totalEntries: (d.auditSummary || {}).totalEntries || 0,
      lastEntry: (d.auditSummary || {}).lastEntry || null
    },
    recommendations: [
      'Register new prompts as they become available',
      'Monitor dependency health using the dependency graph',
      'Resolve circular dependencies before deploying critical workflows',
      'Ensure all prompts are observable and explainable',
      'Mark prompts as partner-ready or white-label-ready where appropriate',
      'Resolve orphan prompts by adding dependencies or removing them',
      'Resolve duplicate prompts by merging or deprecating',
      'Review certified prompts periodically to ensure they meet standards',
      'Monitor runtime status to ensure critical prompts are enabled',
      'Review audit log for unauthorized changes'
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
