const { getBusinessProfile, upsertBusinessProfile } = require('../config/database');

function normalizeProfile(profile = {}) {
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
    planTier: profile.plan_tier || 'free',
    profileData: profile.profile_data || {}
  };
}

async function getBusinessProfileForUser(userId) {
  const profile = await getBusinessProfile(userId);
  return normalizeProfile(profile);
}

module.exports = {
  getBusinessProfileForUser,
  upsertBusinessProfile,
  normalizeProfile
};
