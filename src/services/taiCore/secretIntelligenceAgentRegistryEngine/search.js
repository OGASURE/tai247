'use strict';

const { getAgent, listAgents } = require('./registry');
const { getRegistry } = require('./storage');
const { safeSlug } = require('./helpers');

function makeFinder(field) {
  return function(value) {
    const registry = getRegistry();
    const ids = registry.indexes?.[field]?.[safeSlug(value)] || [];
    return ids.map(id => getAgent(id)).filter(Boolean);
  };
}

function findByCategory(c) { return makeFinder('byCategory')(c); }
function findByRole(r) { return makeFinder('byRole')(r); }
function findByIndustry(i) { return makeFinder('byIndustry')(i); }
function findByCapability(c) { return makeFinder('byCapability')(c); }
function findByTool(t) { return makeFinder('byTool')(t); }
function findByPrompt(p) { return makeFinder('byPrompt')(p); }
function findByModel(m) { return makeFinder('byModel')(m); }
function findByPackage(p) { return makeFinder('byPackage')(p); }
function findByStatus(s) { return makeFinder('byStatus')(s); }
function findByRuntimeStatus(r) { return makeFinder('byRuntimeStatus')(r); }
function findByCertificationLevel(c) { return makeFinder('byCertificationLevel')(c); }
function findByCountry(c) { return makeFinder('byCountry')(c); }
function findByChannel(c) { return makeFinder('byChannel')(c); }
function findByProvider(p) { return makeFinder('byProvider')(p); }
function findByCompliance(c) { return makeFinder('byCompliance')(c); }
function findByTag(t) { return makeFinder('byTag')(t); }
function findByPermission(p) { return makeFinder('byPermission')(p); }
function findBySupervisor(s) { return makeFinder('bySupervisor')(s); }
function findByTeam(t) { return makeFinder('byTeam')(t); }
function findByTenant(t) { return makeFinder('byTenant')(t); }

module.exports = {
  findByCategory, findByRole, findByIndustry, findByCapability, findByTool,
  findByPrompt, findByModel, findByPackage, findByStatus, findByRuntimeStatus,
  findByCertificationLevel, findByCountry, findByChannel, findByProvider,
  findByCompliance, findByTag, findByPermission, findBySupervisor, findByTeam, findByTenant
};
