const { createClient } = require('@supabase/supabase-js');
const { z } = require('zod');
const config = require('./env');
const pino = require('pino');
const { getRedisClient } = require('./redis');

const logger = pino({ level: config.LOG_LEVEL || 'info' });

// Initialize Supabase client
const supabase = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

// =====================================================
// ZOD VALIDATION SCHEMAS
// =====================================================
const UserIdSchema = z.string().uuid();
const CVIdSchema = z.string().uuid();
const TicketIdSchema = z.string().uuid();
const PhoneSchema = z.string().regex(/^[0-9]{10,15}$/);
const AmountSchema = z.number().positive().max(10000000);
const ServiceSchema = z.enum(['cv', 'cover_letter', 'ledger_subscription', 'receipt', 'invoice', 'wallet_funding']);
const TransactionTypeSchema = z.enum(['topup', 'purchase', 'refund', 'referral_bonus', 'subscription']);
const CVStatusSchema = z.enum(['preview', 'processing', 'paid', 'downloaded', 'expired']);
const LedgerTypeSchema = z.enum(['sale', 'expense']);
const TicketStatusSchema = z.enum(['open', 'assigned', 'resolved', 'closed']);
const FeatureFlagNameSchema = z.string().min(1).max(50);
const FeatureFlagUpdatesSchema = z.object({
  is_enabled: z.boolean().optional(),
  temperature: z.number().min(0).max(1).optional(),
  enabled_for_roles: z.array(z.string()).optional()
});
const SystemConfigKeySchema = z.string().min(1).max(100);
const CircuitBreakerStateSchema = z.enum(['closed', 'open', 'half_open']);
const SenderTypeSchema = z.enum(['user', 'admin', 'subadmin', 'system']);
const IdempotencyKeySchema = z.string().min(10).max(64);
const AiServiceSchema = z.enum(['cv_builder', 'cover_letter', 'ledger_sale', 'ledger_expense', 'receipt', 'intent_classifier', 'transcription', 'vision']);
const AiModelSchema = z.enum(['groq_llama_3.3', 'groq_llama_3.1', 'groq_whisper', 'deepseek_chat', 'deepseek_reasoner', 'gemini_flash', 'gemini_pro']);
const ServiceNameSchema = z.string().min(1).max(100);
const DaysSchema = z.number().int().min(1).max(365);

// Helper to enforce pagination limits
function safePagination(limit, offset) {
  return {
    limit: Math.min(limit, 1000),
    offset: Math.max(0, offset)
  };
}

// =====================================================
// CONSTANTS
// =====================================================
const ALLOWED_USER_FIELDS = [
  'full_name', 'email', 'state', 'city', 'preferred_channel'
];

// =====================================================
// AI COST BUFFERING (Redis-backed)
// =====================================================
const REDIS_QUEUE_PREFIX = config.REDIS_QUEUE_PREFIX || 'tai247';
const AI_COST_BUFFER_KEY = `${REDIS_QUEUE_PREFIX}:ai_cost_buffer`;

let bufferFlushTimer = null;
let isFlushing = false;

async function bufferAICost(costRecord) {
  try {
    const client = await getRedisClient();
    await client.lPush(AI_COST_BUFFER_KEY, JSON.stringify(costRecord));
    await client.expire(AI_COST_BUFFER_KEY, 86400);
  } catch (error) {
    logger.error({ error }, 'Failed to buffer AI cost to Redis');
  }
}

async function flushCostBuffer() {
  if (isFlushing) return;
  isFlushing = true;
  
  try {
    const client = await getRedisClient();
    const len = await client.lLen(AI_COST_BUFFER_KEY);
    
    if (len === 0) {
      isFlushing = false;
      return;
    }
    
    const batchSize = Math.min(len, 1000);
    const items = await client.lRange(AI_COST_BUFFER_KEY, 0, batchSize - 1);
    await client.lTrim(AI_COST_BUFFER_KEY, batchSize, -1);
    
    const records = [];
    for (const item of items) {
      try {
        records.push(JSON.parse(item));
      } catch (err) {
        logger.error({ err, item: item.substring(0, 100) }, 'Invalid AI cost buffer item, skipping');
      }
    }
    
    if (records.length === 0) {
      isFlushing = false;
      return;
    }
    
    const { error } = await supabase.from('ai_model_usage').insert(records);
    if (error) {
      logger.error({ error, count: records.length }, 'Failed to flush AI cost buffer');
      for (const record of records) {
        await client.lPush(AI_COST_BUFFER_KEY, JSON.stringify(record));
      }
    } else {
      logger.info({ count: records.length }, 'AI cost buffer flushed successfully');
    }
  } catch (error) {
    logger.error({ error }, 'Error flushing AI cost buffer');
  } finally {
    isFlushing = false;
  }
}

function scheduleBufferFlush(delay = 5000) {
  if (bufferFlushTimer) clearTimeout(bufferFlushTimer);
  bufferFlushTimer = setTimeout(flushCostBuffer, delay);
}

// =====================================================
// HELPER: Timeout wrapper for RPC calls
// =====================================================
const withTimeout = (promise, ms, label) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms))
]);

// =====================================================
// USER OPERATIONS
// =====================================================

async function getOrCreateUser(phone, name = null) {
  PhoneSchema.parse(phone);
  
  const { data, error } = await supabase.rpc('atomic_get_or_create_user', {
    p_phone: phone,
    p_name: name
  });
  if (error) throw new Error(`User operation failed: ${error.message}`);
  return data;
}

async function getUserById(userId) {
  UserIdSchema.parse(userId);
  
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(`Failed to fetch user: ${error.message}`);
  return data;
}

async function getUserByPhone(phone) {
  PhoneSchema.parse(phone);
  
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('phone', phone)
    .maybeSingle();
  if (error) throw new Error(`Failed to fetch user: ${error.message}`);
  return data;
}

async function updateUser(userId, updates) {
  UserIdSchema.parse(userId);
  
  const safeUpdates = {};
  for (const [key, value] of Object.entries(updates)) {
    if (ALLOWED_USER_FIELDS.includes(key)) {
      safeUpdates[key] = value;
    }
  }
  if (Object.keys(safeUpdates).length === 0) {
    throw new Error('No allowed fields to update');
  }
  safeUpdates.updated_at = new Date().toISOString();
  
  const { data, error } = await supabase
    .from('profiles')
    .update(safeUpdates)
    .eq('id', userId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Failed to update user: ${error.message}`);
  return data;
}

async function getAllUsers(limit = 100, offset = 0) {
  const { limit: safeLimit, offset: safeOffset } = safePagination(limit, offset);
  
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, phone, email, wallet_balance, subscription_tier, created_at, is_banned')
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (error) throw new Error(`Failed to fetch users: ${error.message}`);
  return data;
}

async function getUsersCount() {
  const { count, error } = await supabase
    .from('profiles')
    .select('*', { count: 'exact', head: true });
  if (error) throw new Error(`Failed to get user count: ${error.message}`);
  return count;
}

// =====================================================
// CV OPERATIONS
// =====================================================

async function saveCV(userId, cvData, watermarkUrl, templateTier = 'basic') {
  UserIdSchema.parse(userId);
  
  const validTiers = ['basic', 'premium', 'executive'];
  if (!validTiers.includes(templateTier)) {
    throw new Error(`Invalid template_tier: ${templateTier}`);
  }

  const result = await withTimeout(
    supabase.rpc('atomic_save_cv', {
      p_user_id: userId,
      p_cv_data: cvData,
      p_watermark_url: watermarkUrl,
      p_template_tier: templateTier
    }),
    30000,
    'saveCV'
  );

  const { data, error } = result;
  
  if (error) {
    throw new Error(`Failed to save CV: ${error.message}`);
  }
  
  if (!data?.success) {
    throw new Error(data?.message || 'CV save failed');
  }
  
  return data;
}

async function updateCVStatus(cvId, status, pdfUrl = null) {
  CVIdSchema.parse(cvId);
  CVStatusSchema.parse(status);
  
  const updates = { 
    status,
    updated_at: new Date().toISOString()
  };
  if (pdfUrl) updates.clean_pdf_url = pdfUrl;
  if (status === 'paid') updates.paid_at = new Date().toISOString();
  
  const { data, error } = await supabase
    .from('cv_orders')
    .update(updates)
    .eq('id', cvId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Failed to update CV: ${error.message}`);
  return data;
}

async function getCV(userId, cvId) {
  UserIdSchema.parse(userId);
  CVIdSchema.parse(cvId);
  
  const { data, error } = await supabase
    .from('cv_orders')
    .select('*')
    .eq('id', cvId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(`Failed to fetch CV: ${error.message}`);
  return data;
}

async function getUserCVs(userId, limit = 50, offset = 0) {
  UserIdSchema.parse(userId);
  const { limit: safeLimit, offset: safeOffset } = safePagination(limit, offset);
  
  const { data, error } = await supabase
    .from('cv_orders')
    .select('id, template_tier, status, amount_paid, created_at, paid_at, cv_data')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (error) throw new Error(`Failed to fetch user CVs: ${error.message}`);
  return data;
}

// =====================================================
// CV LOOKUP BY SHORT ID (for PAY command)
// Uses ::text casting for UUID prefix matching
// =====================================================
async function getCVByShortId(userId, shortId) {
  UserIdSchema.parse(userId);

  if (!shortId || typeof shortId !== 'string' || shortId.length < 6 || shortId.length > 12) {
    throw new Error('Invalid short ID: must be 6-12 characters');
  }

  const { data, error } = await supabase.rpc('get_cv_by_short_id', {
    p_user_id: userId,
    p_short_id: shortId
  });

  if (error) {
    logger.error({ error, userId, shortId }, 'Failed to get CV by short ID');
    throw new Error(`Failed to fetch CV: ${error.message}`);
  }

  return data;
}


// =====================================================
// CV TEMPLATE CONFIG HELPERS
// =====================================================

function normalizeCVTemplate(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const id = String(raw.id || '').trim();
  const name = String(raw.name || '').trim();
  const tier = String(raw.tier || '').trim().toLowerCase();
  const price = Number(raw.price);
  const enabled = raw.enabled !== false;
  const sort_order = Number(raw.sort_order || 999);

  const validTiers = ['basic', 'premium', 'executive'];

  if (!id || !/^[a-zA-Z0-9_-]{2,64}$/.test(id)) return null;
  if (!name || name.length > 100) return null;
  if (!validTiers.includes(tier)) return null;
  if (!Number.isFinite(price) || price <= 0 || price > 1000000) return null;

  return { id, name, tier, price, enabled, sort_order };
}

async function getCVTemplates({ enabledOnly = true } = {}) {
  const configRow = await getSystemConfig('cv_templates');
  const rawTemplates = Array.isArray(configRow?.templates) ? configRow.templates : [];

  const templates = rawTemplates
    .map(normalizeCVTemplate)
    .filter(Boolean)
    .filter(t => !enabledOnly || t.enabled)
    .sort((a, b) => a.sort_order - b.sort_order);

  return templates;
}

async function getCVTemplateById(templateId) {
  const safeId = String(templateId || '').trim();
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(safeId)) {
    throw new Error('Invalid template id');
  }

  const templates = await getCVTemplates({ enabledOnly: true });
  const template = templates.find(t => t.id === safeId);

  if (!template) {
    throw new Error('Template not found or disabled');
  }

  return template;
}

async function updateCVTemplateSelection(userId, cvId, template) {
  UserIdSchema.parse(userId);
  CVIdSchema.parse(cvId);

  const normalized = normalizeCVTemplate(template);
  if (!normalized || !normalized.enabled) {
    throw new Error('Invalid template selection');
  }

  const editsAllowedByTier = {
    basic: 1,
    premium: 3,
    executive: 5
  };

  const editDaysByTier = {
    basic: 1,
    premium: 7,
    executive: 14
  };

  const editDeadline = new Date(
    Date.now() + (editDaysByTier[normalized.tier] || 1) * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data, error } = await supabase
    .from('cv_orders')
    .update({
      template_tier: normalized.tier,
      selected_template_id: normalized.id,
      selected_template_name: normalized.name,
      selected_template_price: normalized.price,
      edits_allowed: editsAllowedByTier[normalized.tier] || 1,
      edit_deadline: editDeadline,
      updated_at: new Date().toISOString()
    })
    .eq('id', cvId)
    .eq('user_id', userId)
    .eq('status', 'preview')
    .select()
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to update template selection: ${error.message}`);
  }

  if (!data) {
    throw new Error('CV not found, already paid, or not selectable');
  }

  return data;
}

// =====================================================
// WALLET OPERATIONS
// =====================================================

async function deductWallet(userId, amount, service, idempotencyKey) {
  UserIdSchema.parse(userId);
  AmountSchema.parse(amount);
  ServiceSchema.parse(service);
  IdempotencyKeySchema.parse(idempotencyKey);
  
  const result = await withTimeout(
    supabase.rpc('atomic_deduct_wallet', {
      p_user_id: userId,
      p_amount: amount,
      p_service: service,
      p_idempotency_key: idempotencyKey
    }),
    10000,
    'deductWallet'
  );
  
  const { data, error } = result;
  if (error) throw new Error(`Wallet deduction failed: ${error.message}`);
  if (!data.success) throw new Error(data.message || 'Insufficient wallet balance');
  return data;
}

async function createWalletTransaction(userId, amount, type, service, paystackReference, metadata = {}) {
  UserIdSchema.parse(userId);
  AmountSchema.parse(amount);
  TransactionTypeSchema.parse(type);
  ServiceSchema.parse(service);
  
  try {
    const { data, error } = await supabase
      .from('wallet_transactions')
      .insert([{
        user_id: userId,
        amount: amount,
        type: type,
        service: service,
        paystack_reference: paystackReference,
        status: 'pending',
        metadata: metadata
      }])
      .select()
      .maybeSingle();
    
    if (error) {
      if (error.code === '23505') {
        throw new Error('DUPLICATE_TRANSACTION: Transaction already processed');
      }
      throw new Error(`Failed to create transaction: ${error.message}`);
    }
    return data;
  } catch (error) {
    if (error.message.includes('DUPLICATE_TRANSACTION')) throw error;
    logger.error({ error, userId, paystackReference }, 'Failed to create wallet transaction');
    throw error;
  }
}

async function completeWalletTransaction(reference, status) {
  if (!reference || reference.length < 5) throw new Error('Valid reference is required');
  
  const result = await withTimeout(
    supabase.rpc('atomic_complete_wallet_transaction', {
      p_reference: reference,
      p_status: status
    }),
    10000,
    'completeWalletTransaction'
  );
  
  const { data, error } = result;
  if (error) throw new Error(`Failed to complete transaction: ${error.message}`);
  return data;
}

async function getWalletTransactions(userId, limit = 50, offset = 0) {
  UserIdSchema.parse(userId);
  const { limit: safeLimit, offset: safeOffset } = safePagination(limit, offset);
  
  const { data, error } = await supabase
    .from('wallet_transactions')
    .select('id, amount, type, service, status, paystack_reference, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (error) throw new Error(`Failed to fetch wallet transactions: ${error.message}`);
  return data;
}

// =====================================================
// ATOMIC REFUND WALLET (RPC-based, safe)
// =====================================================
async function refundWallet(userId, amount, reason, reference) {
  UserIdSchema.parse(userId);
  AmountSchema.parse(amount);
  
  const result = await withTimeout(
    supabase.rpc('atomic_refund_wallet', {
      p_user_id: userId,
      p_amount: amount,
      p_reason: reason,
      p_reference: reference
    }),
    10000,
    'refundWallet'
  );
  
  const { data, error } = result;
  
  if (error) {
    logger.error({ error, userId, amount, reason, reference }, 'Wallet refund failed');
    throw new Error(`Wallet refund failed: ${error.message}`);
  }
  
  if (!data?.success) {
    throw new Error(data?.message || 'Refund failed');
  }
  
  return data;
}


// =====================================================
// BUSINESS PROFILE OPERATIONS
// =====================================================

async function getBusinessProfile(userId) {
  UserIdSchema.parse(userId);

  const { data, error } = await supabase
    .from('business_profiles')
    .select('id, user_id, business_name, business_phone, business_email, business_address, website, logo_url, brand_color, registration_number, tax_id, profile_data, source_channel, plan_tier, created_at, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch business profile: ${error.message}`);
  return data || null;
}

async function upsertBusinessProfile(userId, updates = {}) {
  UserIdSchema.parse(userId);

  const allowed = {
    user_id: userId,
    updated_at: new Date().toISOString()
  };

  const fields = [
    'business_name',
    'business_phone',
    'business_email',
    'business_address',
    'website',
    'logo_url',
    'brand_color',
    'registration_number',
    'tax_id',
    'profile_data',
    'source_channel',
    'plan_tier'
  ];

  for (const field of fields) {
    if (updates[field] !== undefined) allowed[field] = updates[field];
  }

  const { data, error } = await supabase
    .from('business_profiles')
    .upsert(allowed, { onConflict: 'user_id' })
    .select()
    .maybeSingle();

  if (error) throw new Error(`Failed to save business profile: ${error.message}`);
  return data;
}


// =====================================================
// QR ENGINE OPERATIONS
// =====================================================

async function createQRCodeRecord(input = {}) {
  const row = {
    code: input.code,
    user_id: input.userId || input.user_id || null,
    business_profile_id: input.businessProfileId || input.business_profile_id || null,
    title: input.title || null,
    qr_type: input.qrType || input.qr_type || 'url',
    destination_url: input.destinationUrl || input.destination_url,
    payload: input.payload || input.destinationUrl || input.destination_url,
    status: input.status || 'active',
    is_dynamic: input.isDynamic !== undefined ? !!input.isDynamic : true,
    is_permanent: input.isPermanent !== undefined ? !!input.isPermanent : false,
    expires_at: input.expiresAt || input.expires_at || null,
    metadata: input.metadata || {},
    updated_at: new Date().toISOString()
  };

  if (!row.code) throw new Error('QR code is required');
  if (!row.destination_url) throw new Error('QR destination_url is required');

  const { data, error } = await supabase
    .from('qr_codes')
    .insert(row)
    .select()
    .maybeSingle();

  if (error) throw new Error(`Failed to create QR code: ${error.message}`);
  return data;
}

async function getQRCodeByCode(code) {
  const { data, error } = await supabase
    .from('qr_codes')
    .select('*')
    .eq('code', code)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch QR code: ${error.message}`);
  return data || null;
}

async function getUserQRCodes(userId, limit = 20) {
  UserIdSchema.parse(userId);

  const { data, error } = await supabase
    .from('qr_codes')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(Math.min(Number(limit) || 20, 100));

  if (error) throw new Error(`Failed to fetch user QR codes: ${error.message}`);
  return data || [];
}

async function updateQRCodeByCode(code, updates = {}) {
  const allowed = {
    updated_at: new Date().toISOString()
  };

  const map = {
    title: 'title',
    qrType: 'qr_type',
    qr_type: 'qr_type',
    destinationUrl: 'destination_url',
    destination_url: 'destination_url',
    payload: 'payload',
    status: 'status',
    isDynamic: 'is_dynamic',
    is_dynamic: 'is_dynamic',
    isPermanent: 'is_permanent',
    is_permanent: 'is_permanent',
    expiresAt: 'expires_at',
    expires_at: 'expires_at',
    metadata: 'metadata'
  };

  for (const [from, to] of Object.entries(map)) {
    if (updates[from] !== undefined) allowed[to] = updates[from];
  }

  const { data, error } = await supabase
    .from('qr_codes')
    .update(allowed)
    .eq('code', code)
    .select()
    .maybeSingle();

  if (error) throw new Error(`Failed to update QR code: ${error.message}`);
  return data || null;
}

async function recordQRScan({ qrCodeId, code, userAgent, ipHash, referer, channel, metadata = {} }) {
  const { error } = await supabase
    .from('qr_scans')
    .insert({
      qr_code_id: qrCodeId || null,
      code,
      user_agent: userAgent || null,
      ip_hash: ipHash || null,
      referer: referer || null,
      channel: channel || null,
      metadata
    });

  if (error) throw new Error(`Failed to record QR scan: ${error.message}`);

  if (qrCodeId) {
    await supabase.rpc('increment_qr_scan_count', { p_qr_code_id: qrCodeId }).then(async ({ error: rpcError }) => {
      if (!rpcError) return;
      const { data: current } = await supabase
        .from('qr_codes')
        .select('scan_count')
        .eq('id', qrCodeId)
        .maybeSingle();

      await supabase
        .from('qr_codes')
        .update({
          scan_count: Number(current?.scan_count || 0) + 1,
          last_scan_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', qrCodeId);
    });
  }

  return true;
}



// =====================================================
// LEDGER OPERATIONS
// =====================================================

async function recordLedgerEntry(userId, type, item, quantity, unitPrice, total, rawInput, aiStructured, itemNote = null) {
  UserIdSchema.parse(userId);
  LedgerTypeSchema.parse(type);
  
  const { data, error } = await supabase
    .from('ledger_entries')
    .insert([{
      user_id: userId,
      type: type,
      item: item,
      quantity: quantity || 1,
      unit_price: unitPrice,
      total: total,
      raw_input: rawInput,
      ai_structured: aiStructured,
      confirmed: true
    }])
    .select()
    .maybeSingle();
  if (error) throw new Error(`Failed to record ledger entry: ${error.message}`);
  return data;
}

async function getLedgerEntries(userId, days = 7, limit = 500, offset = 0) {
  UserIdSchema.parse(userId);
  DaysSchema.parse(days);
  const { limit: safeLimit, offset: safeOffset } = safePagination(limit, offset);
  
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  const { data, error } = await supabase
    .from('ledger_entries')
    .select('id, type, item, item_note, quantity, unit_price, total, created_at')
    .eq('user_id', userId)
    .gte('created_at', startDate.toISOString())
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  if (error) throw new Error(`Failed to fetch ledger entries: ${error.message}`);
  return data;
}


function normalizeLedgerRef(ref) {
  return String(ref || '')
    .replace(/^#/,'')
    .replace(/^L/i,'')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

async function findLedgerEntryByRef(userId, ref) {
  UserIdSchema.parse(userId);
  const cleanRef = normalizeLedgerRef(ref);
  if (!cleanRef) return null;

  const { data, error } = await supabase
    .from('ledger_entries')
    .select('id, type, item, item_note, quantity, unit_price, total, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) throw new Error(`Failed to find ledger entry: ${error.message}`);

  return (data || []).find(entry =>
    String(entry.id || '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase()
      .startsWith(cleanRef)
  ) || null;
}

async function updateLedgerEntryById(userId, entryId, updates) {
  UserIdSchema.parse(userId);

  const allowed = {};
  if (updates.type) allowed.type = updates.type;
  if (updates.item) allowed.item = updates.item;
  if (updates.item_note !== undefined) allowed.item_note = updates.item_note;
  if (updates.quantity !== undefined) allowed.quantity = updates.quantity;
  if (updates.unit_price !== undefined) allowed.unit_price = updates.unit_price;
  if (updates.total !== undefined) allowed.total = updates.total;
  allowed.ai_structured = updates.ai_structured || { edited_manually: true };

  const { data, error } = await supabase
    .from('ledger_entries')
    .update(allowed)
    .eq('id', entryId)
    .eq('user_id', userId)
    .select()
    .maybeSingle();

  if (error) throw new Error(`Failed to update ledger entry: ${error.message}`);
  return data;
}

async function deleteLedgerEntryById(userId, entryId) {
  UserIdSchema.parse(userId);

  const { data, error } = await supabase
    .from('ledger_entries')
    .delete()
    .eq('id', entryId)
    .eq('user_id', userId)
    .select()
    .maybeSingle();

  if (error) throw new Error(`Failed to delete ledger entry: ${error.message}`);
  return data;
}




// =====================================================
// LEDGER EXTENDED DATA OPERATIONS
// =====================================================

function cleanLedgerNumber(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

async function recordLedgerBulkEntries(userId, entries, rawInput = '') {
  UserIdSchema.parse(userId);

  if (!Array.isArray(entries) || !entries.length) {
    throw new Error('No ledger entries supplied');
  }

  const rows = entries.map(entry => ({
    user_id: userId,
    type: entry.type || 'sale',
    item: entry.item,
    quantity: cleanLedgerNumber(entry.quantity, 1),
    unit_price: cleanLedgerNumber(entry.unit_price, 0),
    total: cleanLedgerNumber(entry.total, 0),
    raw_input: rawInput,
    ai_structured: entry,
    confirmed: true
  }));

  const { data, error } = await supabase
    .from('ledger_entries')
    .insert(rows)
    .select();

  if (error) throw new Error(`Failed to record bulk ledger entries: ${error.message}`);
  return data || [];
}

async function findLedgerEntryById(userId, entryId) {
  UserIdSchema.parse(userId);

  const { data, error } = await supabase
    .from('ledger_entries')
    .select('id, type, item, item_note, quantity, unit_price, total, raw_input, ai_structured, created_at')
    .eq('user_id', userId)
    .eq('id', entryId)
    .maybeSingle();

  if (error) throw new Error(`Failed to find ledger entry by id: ${error.message}`);
  return data;
}

async function getLedgerEntriesByDate(userId, startDate, endDate, limit = 500, offset = 0) {
  UserIdSchema.parse(userId);
  const { limit: safeLimit, offset: safeOffset } = safePagination(limit, offset);

  let query = supabase
    .from('ledger_entries')
    .select('id, type, item, item_note, quantity, unit_price, total, raw_input, ai_structured, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);

  if (startDate) query = query.gte('created_at', new Date(startDate).toISOString());
  if (endDate) query = query.lte('created_at', new Date(endDate).toISOString());

  const { data, error } = await query;
  if (error) throw new Error(`Failed to fetch ledger entries by date: ${error.message}`);
  return data || [];
}

async function getLedgerEntriesByType(userId, type, days = 365, limit = 500) {
  UserIdSchema.parse(userId);
  LedgerTypeSchema.parse(type);

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const { data, error } = await supabase
    .from('ledger_entries')
    .select('id, type, item, item_note, quantity, unit_price, total, raw_input, ai_structured, created_at')
    .eq('user_id', userId)
    .eq('type', type)
    .gte('created_at', startDate.toISOString())
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to fetch ledger entries by type: ${error.message}`);
  return data || [];
}

async function getLedgerEntriesByItem(userId, item, days = 365, limit = 500) {
  UserIdSchema.parse(userId);

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const { data, error } = await supabase
    .from('ledger_entries')
    .select('id, type, item, item_note, quantity, unit_price, total, raw_input, ai_structured, created_at')
    .eq('user_id', userId)
    .ilike('item', `%${String(item || '').trim()}%`)
    .gte('created_at', startDate.toISOString())
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to fetch ledger entries by item: ${error.message}`);
  return data || [];
}

async function searchLedgerEntries(userId, criteria = {}, limit = 50) {
  UserIdSchema.parse(userId);

  const startDate = criteria.startDate || criteria.start_date || null;
  const endDate = criteria.endDate || criteria.end_date || null;
  const item = criteria.item || criteria.target_item || null;
  const type = criteria.type || null;
  const unitPrice = cleanLedgerNumber(criteria.unit_price, null);
  const total = cleanLedgerNumber(criteria.total, null);
  const quantity = cleanLedgerNumber(criteria.quantity, null);
  const queryText = criteria.query || criteria.text || null;

  let query = supabase
    .from('ledger_entries')
    .select('id, type, item, item_note, quantity, unit_price, total, raw_input, ai_structured, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (startDate) query = query.gte('created_at', new Date(startDate).toISOString());
  if (endDate) query = query.lte('created_at', new Date(endDate).toISOString());
  if (type === 'sale' || type === 'expense') query = query.eq('type', type);
  if (item) query = query.ilike('item', `%${String(item).trim()}%`);
  if (unitPrice !== null) query = query.eq('unit_price', unitPrice);
  if (total !== null) query = query.eq('total', total);
  if (quantity !== null) query = query.eq('quantity', quantity);
  if (queryText) query = query.or(`item.ilike.%${queryText}%,item_note.ilike.%${queryText}%,raw_input.ilike.%${queryText}%`);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to search ledger entries: ${error.message}`);
  return data || [];
}

async function updateLedgerEntryByRef(userId, ref, updates) {
  const entry = await findLedgerEntryByRef(userId, ref);
  if (!entry) return null;
  return updateLedgerEntryById(userId, entry.id, updates);
}

async function deleteLedgerEntryByRef(userId, ref) {
  const entry = await findLedgerEntryByRef(userId, ref);
  if (!entry) return null;
  return deleteLedgerEntryById(userId, entry.id);
}

async function getLedgerSummary(userId, days = 30) {
  const rows = await getLedgerEntries(userId, days, 5000);

  let totalSales = 0;
  let totalExpenses = 0;
  let salesCount = 0;
  let expenseCount = 0;

  for (const row of rows || []) {
    const amount = Number(row.total || 0);
    if (row.type === 'expense') {
      totalExpenses += amount;
      expenseCount++;
    } else {
      totalSales += amount;
      salesCount++;
    }
  }

  return {
    totalSales,
    totalExpenses,
    netProfit: totalSales - totalExpenses,
    totalTransactions: rows.length,
    salesCount,
    expenseCount,
    periodDays: days
  };
}

async function getLedgerBalance(userId, days = 365) {
  const summary = await getLedgerSummary(userId, days);
  return summary.netProfit;
}

async function groupLedgerEntriesByDate(userId, days = 365) {
  const rows = await getLedgerEntries(userId, days, 5000);
  const groups = {};

  for (const row of rows || []) {
    const key = String(row.created_at || '').slice(0, 10);
    if (!groups[key]) groups[key] = { date: key, sales: 0, expenses: 0, count: 0, entries: [] };
    if (row.type === 'expense') groups[key].expenses += Number(row.total || 0);
    else groups[key].sales += Number(row.total || 0);
    groups[key].count++;
    groups[key].entries.push(row);
  }

  return Object.values(groups);
}

async function groupLedgerEntriesByItem(userId, days = 365) {
  const rows = await getLedgerEntries(userId, days, 5000);
  const groups = {};

  for (const row of rows || []) {
    const key = String(row.item || 'unknown').toLowerCase();
    if (!groups[key]) groups[key] = { item: row.item, sales: 0, expenses: 0, quantity: 0, count: 0, entries: [] };
    if (row.type === 'expense') groups[key].expenses += Number(row.total || 0);
    else groups[key].sales += Number(row.total || 0);
    groups[key].quantity += Number(row.quantity || 0);
    groups[key].count++;
    groups[key].entries.push(row);
  }

  return Object.values(groups);
}

async function groupLedgerEntriesByType(userId, days = 365) {
  const rows = await getLedgerEntries(userId, days, 5000);

  return {
    sale: rows.filter(r => r.type === 'sale'),
    expense: rows.filter(r => r.type === 'expense')
  };
}

async function getLedgerStats(userId, days = 365) {
  const rows = await getLedgerEntries(userId, days, 5000);
  const totals = rows.map(r => Number(r.total || 0));
  const sum = totals.reduce((a, b) => a + b, 0);

  return {
    count: rows.length,
    total: sum,
    average: rows.length ? sum / rows.length : 0,
    max: rows.length ? Math.max(...totals) : 0,
    min: rows.length ? Math.min(...totals) : 0
  };
}

async function getTopSellingItems(userId, days = 365, limit = 10) {
  const grouped = await groupLedgerEntriesByItem(userId, days);

  return grouped
    .sort((a, b) => b.sales - a.sales)
    .slice(0, limit);
}


// =====================================================
// SUPPORT TICKET OPERATIONS
// =====================================================

async function createSupportTicket(userId, userPhone, subject, issueType, message) {
  UserIdSchema.parse(userId);
  
  const { data, error } = await supabase.rpc('atomic_create_support_ticket', {
    p_user_id: userId,
    p_user_phone: userPhone,
    p_subject: subject,
    p_issue_type: issueType,
    p_message: message
  });
  if (error) throw new Error(`Failed to create support ticket: ${error.message}`);
  return data;
}

async function getSupportTickets(status = null, limit = 50, offset = 0) {
  if (status) TicketStatusSchema.parse(status);
  const { limit: safeLimit, offset: safeOffset } = safePagination(limit, offset);
  
  let query = supabase
    .from('support_tickets')
    .select('id, user_id, user_phone, subject, issue_type, status, priority, created_at, resolved_at, profiles(full_name, phone)')
    .order('created_at', { ascending: false })
    .range(safeOffset, safeOffset + safeLimit - 1);
  
  if (status) query = query.eq('status', status);
  
  const { data, error } = await query;
  if (error) throw new Error(`Failed to fetch support tickets: ${error.message}`);
  return data;
}

async function updateTicketStatus(ticketId, status, assignedTo = null) {
  TicketIdSchema.parse(ticketId);
  TicketStatusSchema.parse(status);
  if (assignedTo) UserIdSchema.parse(assignedTo);
  
  const updates = { 
    status,
    updated_at: new Date().toISOString()
  };
  if (assignedTo) updates.assigned_to = assignedTo;
  if (status === 'resolved') updates.resolved_at = new Date().toISOString();
  
  const { data, error } = await supabase
    .from('support_tickets')
    .update(updates)
    .eq('id', ticketId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Failed to update ticket: ${error.message}`);
  return data;
}

async function addTicketMessage(ticketId, senderType, message) {
  TicketIdSchema.parse(ticketId);
  SenderTypeSchema.parse(senderType);
  
  const { data, error } = await supabase.rpc('atomic_add_ticket_message', {
    p_ticket_id: ticketId,
    p_sender_type: senderType,
    p_message: message
  });
  if (error) throw new Error(`Failed to add ticket message: ${error.message}`);
  return data;
}

async function getTicketMessages(ticketId) {
  TicketIdSchema.parse(ticketId);
  
  const { data, error } = await supabase
    .from('support_messages')
    .select('id, sender_type, message, created_at')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(`Failed to fetch ticket messages: ${error.message}`);
  return data;
}

// =====================================================
// AI COST TRACKING (with Redis buffering)
// =====================================================
async function recordAICost(userId, service, model, inputTokens, outputTokens, costUsd, latencyMs) {
  UserIdSchema.parse(userId);
  AiServiceSchema.parse(service);
  AiModelSchema.parse(model);
  
  const costNgn = costUsd * config.EXCHANGE_RATE_NGN_USD;
  
  await bufferAICost({
    user_id: userId,
    service: service,
    ai_model: model,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cost_usd: costUsd,
    cost_ngn: costNgn,
    latency_ms: latencyMs,
    created_at: new Date().toISOString()
  });
  
  scheduleBufferFlush();
}

// =====================================================
// SYSTEM CONFIGURATION
// =====================================================

async function getSystemConfig(key) {
  SystemConfigKeySchema.parse(key);
  
  const { data, error } = await supabase
    .from('system_config')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) {
    logger.error({ error, key }, 'Failed to fetch system config');
    return null;
  }
  return data?.value || null;
}

async function updateSystemConfig(key, value) {
  SystemConfigKeySchema.parse(key);
  
  const allowedConfigKeys = ['exchange_rate', 'pricing', 'circuit_breakers', 'rate_limits'];
  if (!allowedConfigKeys.includes(key) && !key.startsWith('pricing_')) {
    throw new Error(`System config key '${key}' cannot be updated via API`);
  }
  
  const { data, error } = await supabase
    .from('system_config')
    .upsert({ key, value, updated_at: new Date().toISOString() })
    .select()
    .maybeSingle();
  if (error) throw new Error(`Failed to update system config: ${error.message}`);
  return data;
}

// =====================================================
// FEATURE FLAGS
// =====================================================

async function getFeatureFlag(featureName, defaultValue = false) {
  FeatureFlagNameSchema.parse(featureName);
  
  const { data, error } = await supabase
    .from('feature_flags')
    .select('is_enabled, temperature, enabled_for_roles')
    .eq('feature_name', featureName)
    .maybeSingle();
  if (error) {
    logger.error({ error, featureName }, 'Failed to fetch feature flag');
    return { is_enabled: defaultValue, feature_name: featureName };
  }
  return data || { is_enabled: defaultValue, feature_name: featureName };
}

async function updateFeatureFlag(featureName, updates) {
  FeatureFlagNameSchema.parse(featureName);
  const validatedUpdates = FeatureFlagUpdatesSchema.parse(updates);
  
  const { data, error } = await supabase
    .from('feature_flags')
    .upsert({ feature_name: featureName, ...validatedUpdates, updated_at: new Date().toISOString() })
    .select()
    .maybeSingle();
  if (error) throw new Error(`Failed to update feature flag: ${error.message}`);
  return data;
}

// =====================================================
// CIRCUIT BREAKERS
// =====================================================

async function getCircuitBreakerState(serviceName) {
  ServiceNameSchema.parse(serviceName);
  
  try {
    const { data, error } = await supabase
      .from('circuit_breakers')
      .select('state, failure_count, last_failure_at, next_attempt_at')
      .eq('service_name', serviceName)
      .maybeSingle();
    
    if (error) throw error;
    return data || { state: 'closed', failure_count: 0, degraded: false };
  } catch (error) {
    logger.error({ error, serviceName }, 'Failed to fetch circuit breaker state - using degraded mode');
    return { state: 'closed', failure_count: 0, degraded: true };
  }
}

async function updateCircuitBreakerState(serviceName, state, failureCount, lastFailureAt = null, nextAttemptAt = null) {
  ServiceNameSchema.parse(serviceName);
  CircuitBreakerStateSchema.parse(state);
  
  const updates = {
    service_name: serviceName,
    state: state,
    failure_count: failureCount,
    last_failure_at: lastFailureAt,
    updated_at: new Date().toISOString()
  };
  if (nextAttemptAt) updates.next_attempt_at = nextAttemptAt;
  if (lastFailureAt === null && state === 'closed') updates.last_success_at = new Date().toISOString();
  
  const { error } = await supabase
    .from('circuit_breakers')
    .upsert(updates, { onConflict: 'service_name' });
  
  if (error) throw new Error(`Failed to update circuit breaker: ${error.message}`);
}

// =====================================================
// EXPORTS
// =====================================================
module.exports = {
  // User operations
  getOrCreateUser,
  getUserById,
  getUserByPhone,
  updateUser,
  getAllUsers,
  getUsersCount,
  // CV operations
  saveCV,
  updateCVStatus,
  getCV,
  getUserCVs,
  getCVByShortId,
  getCVTemplates,
  getCVTemplateById,
  updateCVTemplateSelection,
  // Wallet operations
  deductWallet,
  createWalletTransaction,
  completeWalletTransaction,
  getWalletTransactions,
  refundWallet,
  // Ledger operations
  getBusinessProfile,
  upsertBusinessProfile,
  recordLedgerEntry,
  getLedgerEntries,
  findLedgerEntryByRef,
  updateLedgerEntryById,
  deleteLedgerEntryById,
  // Support operations
  createSupportTicket,
  getSupportTickets,
  updateTicketStatus,
  addTicketMessage,
  getTicketMessages,
  // AI tracking
  recordAICost,
  flushCostBuffer,
  // System config
  getSystemConfig,
  updateSystemConfig,
  // Feature flags
  getFeatureFlag,
  updateFeatureFlag,
  // Circuit breakers
  getCircuitBreakerState,
  updateCircuitBreakerState
};

// Export supabase for health checks
module.exports.supabase = supabase;


// Extended ledger operation exports
module.exports.recordLedgerBulkEntries = recordLedgerBulkEntries;
module.exports.findLedgerEntryById = findLedgerEntryById;
module.exports.getLedgerEntriesByDate = getLedgerEntriesByDate;
module.exports.getLedgerEntriesByType = getLedgerEntriesByType;
module.exports.getLedgerEntriesByItem = getLedgerEntriesByItem;
module.exports.searchLedgerEntries = searchLedgerEntries;
module.exports.updateLedgerEntryByRef = updateLedgerEntryByRef;
module.exports.deleteLedgerEntryByRef = deleteLedgerEntryByRef;
module.exports.getLedgerSummary = getLedgerSummary;
module.exports.getLedgerBalance = getLedgerBalance;
module.exports.groupLedgerEntriesByDate = groupLedgerEntriesByDate;
module.exports.groupLedgerEntriesByItem = groupLedgerEntriesByItem;
module.exports.groupLedgerEntriesByType = groupLedgerEntriesByType;
module.exports.getLedgerStats = getLedgerStats;
module.exports.getTopSellingItems = getTopSellingItems;


// QR operation exports
module.exports.createQRCodeRecord = createQRCodeRecord;
module.exports.getQRCodeByCode = getQRCodeByCode;
module.exports.getUserQRCodes = getUserQRCodes;
module.exports.updateQRCodeByCode = updateQRCodeByCode;
module.exports.recordQRScan = recordQRScan;
