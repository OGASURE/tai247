'use strict';

const { getRegistry, saveRegistry, getFreshRegistry, REGISTRY_PATH, writeJsonAtomic, now } = require('./storage');
const { validateFeature } = require('./validation');
const { rebuildIndexes } = require('./featureFlag');
const path = require('path');

function exportRegistry() {
  const registry = getRegistry();
  return { success: true, data: registry, checksum: registry.checksum, exportedAt: now() };
}

function importRegistry(data) {
  if (!data || !Array.isArray(data.features)) return { success: false, reason: 'INVALID_REGISTRY_DATA' };
  const registry = getFreshRegistry(); registry.features = [];
  for (const feature of data.features) {
    const validation = validateFeature(feature, { strict: false });
    if (validation.valid) registry.features.push(feature);
    else console.warn(`Skipping invalid feature: ${feature.id} - ${validation.errors.join(', ')}`);
  }
  rebuildIndexes(registry); saveRegistry(registry);
  return { success: true, importedCount: registry.features.length };
}

function backupRegistry() {
  const backupPath = path.join(path.dirname(REGISTRY_PATH), `feature-flags-${Date.now()}.json`);
  writeJsonAtomic(backupPath, getRegistry());
  return { success: true, backupPath, timestamp: now() };
}

function restoreRegistry(backupPath) {
  const { readJson } = require('./storage');
  const backup = readJson(backupPath, null);
  if (!backup || !Array.isArray(backup.features)) return { success: false, reason: 'INVALID_BACKUP_FILE' };
  return importRegistry(backup);
}

function getRegistryManifest() {
  const registry = getRegistry();
  return {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: registry.initialized,
    totalFeatures: registry.features.length,
    certifiedFeatures: registry.features.filter(f => f.certified).length,
    lastUpdated: registry.updatedAt, auditCount: (registry.auditLog || []).length
  };
}

function upgradeRegistry(schemaVersion) {
  const registry = getRegistry();
  const current = registry.schemaVersion || '1.0.0';
  if (current === schemaVersion) return { success: true, message: 'Already at target schema' };
  registry.schemaVersion = schemaVersion; registry.updatedAt = now(); saveRegistry(registry);
  return { success: true, from: current, to: schemaVersion, migratedAt: now() };
}

function migrateSchema(schemaVersion) { return upgradeRegistry(schemaVersion); }

module.exports = {
  exportRegistry, importRegistry, backupRegistry, restoreRegistry,
  getRegistryManifest, upgradeRegistry, migrateSchema
};
