'use strict';

const { listFeatures } = require('./registry');
const { safeSlug } = require('./helpers');

function discoverFeatures(filter = {}) { return listFeatures(filter); }
function discoverByCategory(c) { return listFeatures({ category: safeSlug(c) }); }
function discoverByStrategy(s) { return listFeatures({ rolloutStrategy: safeSlug(s) }); }
function discoverByPackage(p) { return listFeatures({ package: safeSlug(p) }); }
function discoverByCountry(c) { return listFeatures({ country: safeSlug(c) }); }
function discoverByPartner(p) { return listFeatures({ partner: safeSlug(p) }); }
function discoverByTenant(t) { return listFeatures({ tenant: safeSlug(t) }); }
function discoverByChannel(c) { return listFeatures({ channel: safeSlug(c) }); }
function discoverByCompliance(c) { return listFeatures({ compliance: safeSlug(c) }); }

module.exports = {
  discoverFeatures, discoverByCategory, discoverByStrategy,
  discoverByPackage, discoverByCountry, discoverByPartner,
  discoverByTenant, discoverByChannel, discoverByCompliance
};
