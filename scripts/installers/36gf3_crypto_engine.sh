#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F3 : Encryption & Cryptography Engine =="

mkdir -p src/services/taiCore/cryptoEngine

cat > src/services/taiCore/cryptoEngine/index.js <<'JS'
const crypto = require('crypto');

const DEFAULT_ALGORITHM = 'aes-256-gcm';

function sha256(value = '') {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

function hmacSha512(value = '', secret = '') {
  return crypto.createHmac('sha512', String(secret || '')).update(String(value || '')).digest('hex');
}

function randomHex(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function randomToken(prefix = 'tai', bytes = 32) {
  return `${prefix}_${randomHex(bytes)}`;
}

function deriveKey(secret) {
  return crypto.createHash('sha256').update(String(secret || '')).digest();
}

function encryptText(plainText, secret) {
  if (!secret) throw new Error('Encryption secret is required.');

  const iv = crypto.randomBytes(12);
  const key = deriveKey(secret);
  const cipher = crypto.createCipheriv(DEFAULT_ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(String(plainText || ''), 'utf8'),
    cipher.final()
  ]);

  const tag = cipher.getAuthTag();

  return {
    algorithm: DEFAULT_ALGORITHM,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('hex')
  };
}

function decryptText(payload = {}, secret) {
  if (!secret) throw new Error('Encryption secret is required.');
  if (!payload.iv || !payload.tag || !payload.ciphertext) {
    throw new Error('Invalid encrypted payload.');
  }

  const key = deriveKey(secret);
  const decipher = crypto.createDecipheriv(
    payload.algorithm || DEFAULT_ALGORITHM,
    key,
    Buffer.from(payload.iv, 'hex')
  );

  decipher.setAuthTag(Buffer.from(payload.tag, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'hex')),
    decipher.final()
  ]);

  return decrypted.toString('utf8');
}

function maskSecret(value = '', visible = 4) {
  const text = String(value || '');
  if (!text) return '';
  if (text.length <= visible * 2) return '*'.repeat(text.length);
  return `${text.slice(0, visible)}${'*'.repeat(Math.max(text.length - visible * 2, 4))}${text.slice(-visible)}`;
}

module.exports = {
  engine: 'cryptoEngine',
  version: '1.0.0',
  initialized: true,

  sha256,
  hmacSha512,
  randomHex,
  randomToken,
  encryptText,
  decryptText,
  maskSecret
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "crypto:" not in s:
    s = s.replace(
        "  apiKeys: require('./apiKeyEngine')",
        "  apiKeys: require('./apiKeyEngine'),\n  crypto: require('./cryptoEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/cryptoEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F3 installed successfully."
