#!/usr/bin/env bash
set -euo pipefail

echo "🧩 15_fix_qr_payload_and_repair_destinations"

mkdir -p backups
cp src/services/qrEngine/qrGenerator.js "backups/qrGenerator.before-destination-repair.$(date +%Y%m%d_%H%M%S).js"

node -c src/services/qrEngine/qrGenerator.js

echo "=== Broken nested QR destinations BEFORE ==="
node - <<'NODE'
const { supabase } = require('./src/config/database');

(async () => {
  const { data } = await supabase
    .from('qr_codes')
    .select('code, qr_type, destination_url, metadata')
    .ilike('destination_url', '%/q/QR-%');

  console.log(JSON.stringify(data, null, 2));
})();
NODE

echo "=== Repairing ==="
node - <<'NODE'
const { supabase } = require('./src/config/database');
const { buildQrPayload } = require('./src/services/qrEngine/qrGenerator');

(async () => {
  const { data: rows, error } = await supabase
    .from('qr_codes')
    .select('id, code, qr_type, destination_url, metadata');

  if (error) throw error;

  let repaired = 0;

  for (const qr of rows || []) {
    if (!/\/q\/QR-[A-Z0-9]+/i.test(String(qr.destination_url || ''))) continue;

    const original = qr.metadata?.original_input || {};
    const repairInput = { ...original };

    if ((repairInput.type === 'whatsapp' || repairInput.kind === 'whatsapp') && !repairInput.phone) {
      repairInput.phone = repairInput.destination || repairInput.url || repairInput.link;
    }

    let fixed;
    try {
      fixed = buildQrPayload(repairInput);
    } catch (e) {
      console.warn('SKIP', qr.code, e.message);
      continue;
    }

    if (!fixed || /\/q\/QR-[A-Z0-9]+/i.test(String(fixed))) {
      console.warn('UNSAFE_SKIP', qr.code, fixed);
      continue;
    }

    const { error: updateError } = await supabase
      .from('qr_codes')
      .update({ destination_url: fixed, updated_at: new Date().toISOString() })
      .eq('id', qr.id);

    if (updateError) throw updateError;

    repaired++;
    console.log('REPAIRED', qr.code, '=>', fixed);
  }

  console.log('✅ repaired=' + repaired);
})();
NODE

echo "=== Broken nested QR destinations AFTER ==="
node - <<'NODE'
const { supabase } = require('./src/config/database');

(async () => {
  const { data } = await supabase
    .from('qr_codes')
    .select('code, qr_type, destination_url')
    .ilike('destination_url', '%/q/QR-%');

  console.log(JSON.stringify(data, null, 2));
})();
NODE

echo "✅ Module 15 passed."
