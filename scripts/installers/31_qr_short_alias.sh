#!/usr/bin/env bash
set -euo pipefail

echo "🔗 31_qr_short_alias"

mkdir -p backups supabase/migrations
cp src/services/qrEngine/qrRegistry.js "backups/qrRegistry.before-short-alias.$(date +%Y%m%d_%H%M%S).js"

cat > supabase/migrations/009_qr_short_alias.sql <<'SQL'
alter table qr_codes add column if not exists short_alias text;
create unique index if not exists idx_qr_codes_short_alias on qr_codes(short_alias) where short_alias is not null;
SQL

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/qrRegistry.js")
s = p.read_text()

if "function randomShortAlias" not in s:
    s = s.replace(
"""function ipHash(ip = '') {
  return crypto.createHash('sha256').update(String(ip || '')).digest('hex').slice(0, 32);
}
""",
"""function ipHash(ip = '') {
  return crypto.createHash('sha256').update(String(ip || '')).digest('hex').slice(0, 32);
}

function randomShortAlias(length = 5) {
  const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}
"""
    )

if "async function getQRCodeByCodeOrAlias" not in s:
    s = s.replace(
"""async function resolveQRCode({ code, req = null }) {
  const qr = await getQRCodeByCode(code);
""",
"""async function getQRCodeByCodeOrAlias(value) {
  const direct = await getQRCodeByCode(value);
  if (direct) return direct;

  const { supabase } = require('../../config/database');
  const { data, error } = await supabase
    .from('qr_codes')
    .select('*')
    .eq('short_alias', String(value || '').toLowerCase())
    .maybeSingle();

  if (error) return null;
  return data || null;
}

async function resolveQRCode({ code, req = null }) {
  const qr = await getQRCodeByCodeOrAlias(code);
"""
    )

s = s.replace(
"""  const code = input.code || randomQrCode('QR');
  const isDynamic = input.isDynamic !== false;
""",
"""  const code = input.code || randomQrCode('QR');
  const shortAlias = String(input.shortAlias || randomShortAlias()).toLowerCase();
  const isDynamic = input.isDynamic !== false;
"""
)

s = s.replace(
"""      source: input.source || 'qr_engine',
      original_input: input
""",
"""      source: input.source || 'qr_engine',
      short_alias: shortAlias,
      short_url: `${publicBaseUrl()}/q/${shortAlias}`,
      original_input: input
"""
)

s = s.replace(
"""  const buffer = input.branded
""",
"""  {
    const { supabase } = require('../../config/database');
    await supabase
      .from('qr_codes')
      .update({
        short_alias: shortAlias,
        metadata: {
          ...(qrRecord.metadata || {}),
          short_alias: shortAlias,
          short_url: `${publicBaseUrl()}/q/${shortAlias}`
        },
        updated_at: new Date().toISOString()
      })
      .eq('id', qrRecord.id);
  }

  const buffer = input.branded
"""
)

s = s.replace(
"""    dynamicUrl,
    destinationUrl: finalDestination
""",
"""    dynamicUrl,
    shortAlias,
    shortUrl: `${publicBaseUrl()}/q/${shortAlias}`,
    destinationUrl: finalDestination
"""
)

p.write_text(s)
print("✅ QR registry supports short aliases")
PY

node -c src/services/qrEngine/qrRegistry.js

echo "✅ Module 31 passed."
