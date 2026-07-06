'use strict';

const { getFeature, listFeatures } = require('./registry');
const { getRegistry } = require('./storage');
const { safeSlug } = require('./helpers');

function makeFinder(field) {
  return function(value) {
    const registry = getRegistry();
    const ids = registry.indexes?.[field]?.[safeSlug(value)] || [];
    return ids.map(id => getFeature(id)).filter(Boolean);
  };
}

function findByCategory(c) { return makeFinder('byCategory')(c); }
function findByStrategy(s) { return makeFinder('byStrategy')(s); }
function findByPackage(p) { return makeFinder('byPackage')(p); }
function findByStatus(s) { return makeFinder('byStatus')(s); }
function findByRuntimeStatus(r) { return makeFinder('byRuntimeStatus')(r); }
function findByCertificationLevel(c) { return makeFinder('byCertificationLevel')(c); }
function findByTag(t) { return makeFinder('byTag')(t); }
function findByCountry(c) { return makeFinder('byCountry')(c); }
function findByPartner(p) { return makeFinder('byPartner')(p); }
function findByTenant(t) { return makeFinder('byTenant')(t); }
function findByDependency(d) { return makeFinder('byDependency')(d); }
function findByRequiredCapability(r) { return makeFinder('byRequiredCapability')(r); }
function findByRequiredAgent(r) { return makeFinder('byRequiredAgent')(r); }
function findByRequiredPrompt(r) { return makeFinder('byRequiredPrompt')(r); }
function findByRequiredModel(r) { return makeFinder('byRequiredModel')(r); }
function findByRequiredPolicy(r) { return makeFinder('byRequiredPolicy')(r); }
function findByRequiredTool(r) { return makeFinder('byRequiredTool')(r); }

module.exports = {
  findByCategory, findByStrategy, findByPackage,
  findByStatus, findByRuntimeStatus, findByCertificationLevel,
  findByTag, findByCountry, findByPartner, findByTenant,
  findByDependency, findByRequiredCapability, findByRequiredAgent,
  findByRequiredPrompt, findByRequiredModel, findByRequiredPolicy, findByRequiredTool
};
