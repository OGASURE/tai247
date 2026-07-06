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
    title: 'Secret Intelligence Feature Flag Registry Report',
    generatedAt: now(), _revision: getRegistryRevision(),
    purpose: 'Centralized feature management system of the TAI Operating System.',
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
    orphanFeatures: d.issues.orphanFeatures,
    duplicateFeatures: d.issues.duplicateFeatures,
    certification: {
      certified: d.summary.certifiedFeatures,
      internal: d.summary.internalFeatures,
      experimental: d.summary.experimentalFeatures,
      community: d.summary.communityFeatures
    },
    rollout: {
      byStrategy: d.breakdown.byStrategy || {},
      enabled: d.summary.enabledCount,
      disabled: d.summary.disabledCount,
      killSwitch: d.summary.killSwitchCount
    },
    statistics: require('./stats').statistics(),
    summary: require('./stats').summary(),
    health: require('./stats').health(),
    audit: {
      totalEntries: (d.auditSummary || {}).totalEntries || 0,
      lastEntry: (d.auditSummary || {}).lastEntry || null
    },
    recommendations: [
      'Register new feature flags as they become available',
      'Monitor dependency health using the dependency graph',
      'Resolve circular dependencies before deploying critical features',
      'Ensure all features are observable and explainable',
      'Mark features as partner-ready or white-label-ready where appropriate',
      'Resolve orphan features by adding dependencies or removing them',
      'Resolve duplicate features by merging or deprecating',
      'Review certified features periodically to ensure they meet standards',
      'Monitor runtime status to ensure critical features are enabled',
      'Review audit log for unauthorized changes',
      'Use killSwitch for emergency feature disablement',
      'Review enable/disable logs for compliance'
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
