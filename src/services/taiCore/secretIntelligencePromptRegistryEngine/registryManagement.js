'use strict';

const { getRegistry, saveRegistry, getFreshRegistry, REGISTRY_PATH, writeJsonAtomic, now } = require('./storage');
const { validatePrompt } = require('./validation');
const { rebuildIndexes } = require('./prompt');
const path = require('path');

function exportRegistry() {
  const registry = getRegistry();
  return { success: true, data: registry, checksum: registry.checksum, exportedAt: now() };
}

function importRegistry(data) {
  if (!data || !Array.isArray(data.prompts)) return { success: false, reason: 'INVALID_REGISTRY_DATA' };
  const registry = getFreshRegistry(); registry.prompts = [];
  for (const prompt of data.prompts) {
    const validation = validatePrompt(prompt, { strict: false });
    if (validation.valid) registry.prompts.push(prompt);
    else console.warn(`Skipping invalid prompt: ${prompt.id} - ${validation.errors.join(', ')}`);
  }
  rebuildIndexes(registry); saveRegistry(registry);
  return { success: true, importedCount: registry.prompts.length };
}

function backupRegistry() {
  const backupPath = path.join(path.dirname(REGISTRY_PATH), `prompt-registry-${Date.now()}.json`);
  writeJsonAtomic(backupPath, getRegistry());
  return { success: true, backupPath, timestamp: now() };
}

function restoreRegistry(backupPath) {
  const { readJson } = require('./storage');
  const backup = readJson(backupPath, null);
  if (!backup || !Array.isArray(backup.prompts)) return { success: false, reason: 'INVALID_BACKUP_FILE' };
  return importRegistry(backup);
}

function getRegistryManifest() {
  const registry = getRegistry();
  return {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: registry.initialized,
    totalPrompts: registry.prompts.length,
    certifiedPrompts: registry.prompts.filter(p => p.certified).length,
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
