const { createClient } = require('@supabase/supabase-js');
const { deleteUserState } = require('../../config/redis');
require('dotenv').config();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function phoneVariants(phone = '') {
  const clean = String(phone || '').replace(/\D/g, '');
  const last6 = clean.slice(-6);

  const variants = new Set();
  if (clean) variants.add(clean);
  if (clean.startsWith('234')) variants.add(clean.slice(3));
  if (last6) variants.add(last6);

  return [...variants];
}

async function findUserByPhone(phone) {
  const clean = String(phone || '').replace(/\D/g, '');

  const { data, error } = await supabase
    .from('profiles')
    .select('id, phone, full_name, email, created_at')
    .or(`phone.ilike.%${clean}%,phone.ilike.%${clean.slice(-10)}%,phone.ilike.%${clean.slice(-6)}%`)
    .limit(20);

  if (error) throw error;
  return data || [];
}

async function getUserSupportSnapshot(userId) {
  const [{ data: profile, error: pErr }, { data: business, error: bErr }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('business_profiles').select('*').eq('user_id', userId).maybeSingle()
  ]);

  if (pErr) throw pErr;
  if (bErr) throw bErr;

  return { profile, business };
}

async function resetBusinessProfile(userId) {
  const { data, error } = await supabase
    .from('business_profiles')
    .update({
      business_name: null,
      business_phone: null,
      business_email: null,
      business_address: null,
      website: null,
      logo_url: null,
      brand_color: null,
      registration_number: null,
      tax_id: null,
      profile_data: {},
      source_channel: null
    })
    .eq('user_id', userId)
    .select('*');

  if (error) throw error;
  return data;
}

async function clearUserWhatsappStates(phone) {
  const variants = phoneVariants(phone);

  for (const p of variants) {
    await deleteUserState(p);
  }

  return variants;
}

async function resetBusinessOnboardingByPhone(phone) {
  const users = await findUserByPhone(phone);

  if (!users.length) {
    return { success: false, message: 'No user found for that phone.', users: [] };
  }

  if (users.length > 1) {
    return {
      success: false,
      message: 'Multiple users found. Select the exact user first.',
      users
    };
  }

  const user = users[0];
  const business = await resetBusinessProfile(user.id);
  const clearedStates = await clearUserWhatsappStates(user.phone || phone);

  return {
    success: true,
    message: 'Business onboarding reset successfully.',
    user,
    business,
    clearedStates
  };
}

module.exports = {
  findUserByPhone,
  getUserSupportSnapshot,
  resetBusinessProfile,
  clearUserWhatsappStates,
  resetBusinessOnboardingByPhone
};
