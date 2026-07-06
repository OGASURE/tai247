'use strict';

const { listPrompts } = require('./registry');
const { safeSlug } = require('./helpers');

function discoverPrompts(filter = {}) { return listPrompts(filter); }
function discoverByAgent(a) { return listPrompts({ agent: safeSlug(a) }); }
function discoverByCapability(c) { return listPrompts({ capability: safeSlug(c) }); }
function discoverByTool(t) { return listPrompts({ tool: safeSlug(t) }); }
function discoverByModel(m) { return listPrompts({ model: safeSlug(m) }); }
function discoverByLanguage(l) { return listPrompts({ language: safeSlug(l) }); }
function discoverByCategory(c) { return listPrompts({ category: safeSlug(c) }); }
function discoverByChannel(c) { return listPrompts({ channel: safeSlug(c) }); }
function discoverByCountry(c) { return listPrompts({ country: safeSlug(c) }); }
function discoverByCompliance(c) { return listPrompts({ compliance: safeSlug(c) }); }

module.exports = {
  discoverPrompts, discoverByAgent, discoverByCapability, discoverByTool,
  discoverByModel, discoverByLanguage, discoverByCategory,
  discoverByChannel, discoverByCountry, discoverByCompliance
};
