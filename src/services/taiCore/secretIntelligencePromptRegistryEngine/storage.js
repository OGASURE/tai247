'use strict';

const fs = require('fs'); const path = require('path');
const { now, computeChecksum } = require('./helpers');

const DOC_ROOT = path.resolve(process.cwd(), 'docs/secret-intelligence/w30-prompt-registry');
const REGISTRY_PATH = path.join(DOC_ROOT, 'prompt-registry.json');
const DASHBOARD_PATH = path.join(DOC_ROOT, 'prompt-dashboard.json');
const REPORT_PATH = path.join(DOC_ROOT, 'prompt-report.json');

const ENGINE_NAME = 'secretIntelligencePromptRegistryEngine';
const ENGINE_VERSION = '1.0.0';
const SCHEMA_VERSION = '1.0.0';

let registryCache = null, dirty = true;
let graphCache = null, graphDirty = true;
let dashboardCache = null, dashboardCacheRevision = -1;
let reportCache = null, reportCacheRevision = -1;
let currentRevision = 0, currentChecksum = null;

function ensureDir() { fs.mkdirSync(DOC_ROOT, { recursive: true }); }
function readJson(p, fb) {
  try { if (!fs.existsSync(p)) return fb; const r = fs.readFileSync(p, 'utf8'); if (!r.trim()) return fb; return JSON.parse(r); } catch { return fb; }
}
function writeJsonAtomic(p, d) {
  ensureDir(); const tmp = p + '.tmp.' + Date.now(); const bk = p + '.backup';
  if (fs.existsSync(p)) fs.copyFileSync(p, bk);
  fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, p); return p;
}
function getFreshRegistry() {
  return { engine: ENGINE_NAME, engineVersion: ENGINE_VERSION, schemaVersion: SCHEMA_VERSION,
    minimumEngineVersion: '1.0.0', minimumRegistryVersion: '1.0.0',
    registryRevision: 0, checksum: null, initialized: true, prompts: [], auditLog: [], indexes: {},
    createdAt: now(), updatedAt: now() };
}
function loadRegistry() {
  if (registryCache && !dirty) return registryCache;
  const raw = readJson(REGISTRY_PATH, null);
  if (raw && Array.isArray(raw.prompts)) {
    registryCache = raw; dirty = false;
    currentRevision = raw.registryRevision || 0; currentChecksum = raw.checksum || null;
    return registryCache;
  }
  const fresh = getFreshRegistry(); registryCache = fresh; dirty = false;
  currentRevision = 0; currentChecksum = null; graphDirty = true;
  dashboardCacheRevision = -1; reportCacheRevision = -1;
  return registryCache;
}
function saveRegistry(registry) {
  registry.registryRevision = (registry.registryRevision || 0) + 1;
  registry.updatedAt = now(); registry.checksum = computeChecksum(registry);
  registryCache = registry; dirty = false;
  currentRevision = registry.registryRevision; currentChecksum = registry.checksum;
  graphDirty = true; dashboardCacheRevision = -1; reportCacheRevision = -1;
  writeJsonAtomic(REGISTRY_PATH, registry); return registry;
}
function getRegistry() { return loadRegistry(); }
function getRegistryRevision() { return currentRevision; }
function getRegistryChecksum() { return currentChecksum; }
function getEngineInfo() { return { engine: ENGINE_NAME, version: ENGINE_VERSION, schema: SCHEMA_VERSION }; }
function invalidateGraphCache() { graphDirty = true; graphCache = null; }
function invalidateDashboardCache() { dashboardCacheRevision = -1; dashboardCache = null; }
function invalidateReportCache() { reportCacheRevision = -1; reportCache = null; }
function getGraphCache() { return graphCache; }
function setGraphCache(g) { graphCache = g; graphDirty = false; }
function getDashboardCache() { return dashboardCache; }
function setDashboardCache(d) { dashboardCache = d; dashboardCacheRevision = getRegistryRevision(); }
function getReportCache() { return reportCache; }
function setReportCache(r) { reportCache = r; reportCacheRevision = getRegistryRevision(); }

module.exports = {
  DOC_ROOT, REGISTRY_PATH, DASHBOARD_PATH, REPORT_PATH,
  ENGINE_NAME, ENGINE_VERSION, SCHEMA_VERSION,
  ensureDir, readJson, writeJsonAtomic, getFreshRegistry,
  loadRegistry, saveRegistry, getRegistry, getRegistryRevision,
  getRegistryChecksum, getEngineInfo,
  invalidateGraphCache, invalidateDashboardCache, invalidateReportCache,
  getGraphCache, setGraphCache, getDashboardCache, setDashboardCache,
  getReportCache, setReportCache, now
};
