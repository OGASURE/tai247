'use strict';

const { getPrompt, listPrompts } = require('./registry');
const { getRegistry } = require('./storage');
const { safeSlug } = require('./helpers');

function makeFinder(field) {
  return function(value) {
    const registry = getRegistry();
    const ids = registry.indexes?.[field]?.[safeSlug(value)] || [];
    return ids.map(id => getPrompt(id)).filter(Boolean);
  };
}

function findByCategory(c) { return makeFinder('byCategory')(c); }
function findByType(t) { return makeFinder('byType')(t); }
function findByAgent(a) { return makeFinder('byAgent')(a); }
function findByCapability(c) { return makeFinder('byCapability')(c); }
function findByTool(t) { return makeFinder('byTool')(t); }
function findByModel(m) { return makeFinder('byModel')(m); }
function findByProvider(p) { return makeFinder('byProvider')(p); }
function findByCountry(c) { return makeFinder('byCountry')(c); }
function findByCompliance(c) { return makeFinder('byCompliance')(c); }
function findByPackage(p) { return makeFinder('byPackage')(p); }
function findByStatus(s) { return makeFinder('byStatus')(s); }
function findByRuntimeStatus(r) { return makeFinder('byRuntimeStatus')(r); }
function findByCertificationLevel(c) { return makeFinder('byCertificationLevel')(c); }
function findByTag(t) { return makeFinder('byTag')(t); }
function findByLanguage(l) { return makeFinder('byLanguage')(l); }
function findByPermission(p) { return makeFinder('byPermission')(p); }
function findByDependency(d) { return makeFinder('byDependency')(d); }
function findByRequiredPrompt(r) { return makeFinder('byRequiredPrompt')(r); }
function findByRequiredAgent(r) { return makeFinder('byRequiredAgent')(r); }
function findByRequiredCapability(r) { return makeFinder('byRequiredCapability')(r); }
function findByRequiredTool(r) { return makeFinder('byRequiredTool')(r); }
function findByRequiredModel(r) { return makeFinder('byRequiredModel')(r); }

module.exports = {
  findByCategory, findByType, findByAgent, findByCapability, findByTool,
  findByModel, findByProvider, findByCountry, findByCompliance,
  findByPackage, findByStatus, findByRuntimeStatus, findByCertificationLevel,
  findByTag, findByLanguage, findByPermission, findByDependency,
  findByRequiredPrompt, findByRequiredAgent, findByRequiredCapability,
  findByRequiredTool, findByRequiredModel
};
