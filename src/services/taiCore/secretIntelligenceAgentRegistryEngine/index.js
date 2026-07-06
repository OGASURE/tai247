'use strict';

const constants = require('./constants');
Object.assign(module.exports, constants);

const helpers = require('./helpers');
Object.assign(module.exports, helpers);

const storage = require('./storage');
Object.assign(module.exports, {
  getRegistry: storage.getRegistry, saveRegistry: storage.saveRegistry,
  getRegistryRevision: storage.getRegistryRevision,
  getRegistryChecksum: storage.getRegistryChecksum,
  getEngineInfo: storage.getEngineInfo,
  REGISTRY_PATH: storage.REGISTRY_PATH,
  DASHBOARD_PATH: storage.DASHBOARD_PATH,
  REPORT_PATH: storage.REPORT_PATH, DOC_ROOT: storage.DOC_ROOT
});

const agent = require('./agent');
Object.assign(module.exports, {
  normalizeAgent: agent.normalizeAgent, appendAuditLog: agent.appendAuditLog,
  rebuildIndexes: agent.rebuildIndexes
});

const registry = require('./registry');
Object.assign(module.exports, {
  getAgent: registry.getAgent, agentExists: registry.agentExists,
  registerAgent: registry.registerAgent, updateAgent: registry.updateAgent,
  removeAgent: registry.removeAgent, listAgents: registry.listAgents
});

const certification = require('./certification');
Object.assign(module.exports, {
  certifyAgent: certification.certifyAgent, decertifyAgent: certification.decertifyAgent,
  isCertified: certification.isCertified,
  isCertificationLevel: certification.isCertificationLevel,
  listCertifiedAgents: certification.listCertifiedAgents
});

const search = require('./search');
Object.assign(module.exports, search);

const graph = require('./graph');
Object.assign(module.exports, graph);

const discovery = require('./discovery');
Object.assign(module.exports, discovery);

const dashboardMod = require('./dashboard');
Object.assign(module.exports, { dashboard: dashboardMod.dashboard });

const reportMod = require('./report');
Object.assign(module.exports, { report: reportMod.report, writeReport: reportMod.writeReport });

const stats = require('./stats');
Object.assign(module.exports, { statistics: stats.statistics, summary: stats.summary, health: stats.health });

const registryManagement = require('./registryManagement');
Object.assign(module.exports, {
  exportRegistry: registryManagement.exportRegistry,
  importRegistry: registryManagement.importRegistry,
  backupRegistry: registryManagement.backupRegistry,
  restoreRegistry: registryManagement.restoreRegistry,
  getRegistryManifest: registryManagement.getRegistryManifest,
  upgradeRegistry: registryManagement.upgradeRegistry,
  migrateSchema: registryManagement.migrateSchema
});

const seeds = require('./seeds');
Object.assign(module.exports, { seedAgents: seeds.seedAgents });

module.exports.engine = storage.ENGINE_NAME;
module.exports.version = storage.ENGINE_VERSION;
module.exports.initialized = true;
module.exports.schemaVersion = storage.SCHEMA_VERSION;
