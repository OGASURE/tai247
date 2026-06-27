const { getBusinessProfile, upsertBusinessProfile } = require('../../config/database');

function normalizeIdentity(profile = {}) {
  if (!profile) return null;

  return {
    businessName: profile.business_name || null,
    phone: profile.business_phone || null,
    email: profile.business_email || null,
    address: profile.business_address || null,
    website: profile.website || null,
    logoUrl: profile.logo_url || null,
    brandColor: profile.brand_color || '#111827',
    registrationNumber: profile.registration_number || null,
    taxId: profile.tax_id || null,
    sourceChannel: profile.source_channel || null,
    planTier: profile.plan_tier || 'free',
    data: profile.profile_data || {}
  };
}

function cleanIdentityUpdates(input = {}) {
  const updates = {};

  const map = {
    businessName: 'business_name',
    phone: 'business_phone',
    email: 'business_email',
    address: 'business_address',
    website: 'website',
    logoUrl: 'logo_url',
    brandColor: 'brand_color',
    registrationNumber: 'registration_number',
    taxId: 'tax_id',
    sourceChannel: 'source_channel',
    planTier: 'plan_tier',
    data: 'profile_data'
  };

  for (const [from, to] of Object.entries(map)) {
    if (input[from] !== undefined && input[from] !== null && input[from] !== '') {
      updates[to] = input[from];
    }
  }

  return updates;
}

async function getIdentity(userId) {
  return normalizeIdentity(await getBusinessProfile(userId));
}

async function saveIdentity(userId, input = {}) {
  const updates = cleanIdentityUpdates(input);
  return normalizeIdentity(await upsertBusinessProfile(userId, updates));
}

function identitySummary(identity) {
  if (!identity) return 'No business identity has been set yet.';

  const lines = [
    identity.businessName ? `Business: ${identity.businessName}` : null,
    identity.phone ? `Phone: ${identity.phone}` : null,
    identity.email ? `Email: ${identity.email}` : null,
    identity.address ? `Address: ${identity.address}` : null,
    identity.website ? `Website: ${identity.website}` : null,
    identity.registrationNumber ? `Reg No: ${identity.registrationNumber}` : null,
    identity.taxId ? `Tax ID: ${identity.taxId}` : null
  ].filter(Boolean);

  return lines.length ? lines.join('\n') : 'Business identity exists but no visible fields are set yet.';
}

module.exports = {
  getIdentity,
  saveIdentity,
  normalizeIdentity,
  cleanIdentityUpdates,
  identitySummary
};
