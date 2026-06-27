const {
  getIdentity,
  saveIdentity,
  normalizeIdentity
} = require('./identityEngine');

async function getBusinessProfileForUser(userId) {
  return getIdentity(userId);
}

module.exports = {
  getBusinessProfileForUser,
  upsertBusinessProfile: saveIdentity,
  normalizeProfile: normalizeIdentity
};
