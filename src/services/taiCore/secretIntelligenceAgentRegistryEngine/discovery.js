'use strict';

const { listAgents } = require('./registry');
const { safeSlug } = require('./helpers');

function discoverAgents(filter = {}) { return listAgents(filter); }
function discoverByAgent(n) { return listAgents({ tag: safeSlug(n), status: 'active', runtimeStatus: 'running' }); }
function discoverByRole(r) { return listAgents({ role: safeSlug(r) }); }
function discoverByIndustry(i) { return listAgents({ industry: safeSlug(i) }); }
function discoverByCapability(c) { return listAgents({ capability: safeSlug(c) }); }
function discoverByTool(t) { return listAgents({ tool: safeSlug(t) }); }
function discoverByChannel(c) { return listAgents({ channel: safeSlug(c) }); }
function discoverByCountry(c) { return listAgents({ country: safeSlug(c) }); }
function discoverByCompliance(c) { return listAgents({ compliance: safeSlug(c) }); }

module.exports = {
  discoverAgents, discoverByAgent, discoverByRole, discoverByIndustry,
  discoverByCapability, discoverByTool, discoverByChannel,
  discoverByCountry, discoverByCompliance
};
