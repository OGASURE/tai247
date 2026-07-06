'use strict';

const crypto = require('crypto');
const { randomUUID } = require('crypto');

function now() { return new Date().toISOString(); }
function safeSlug(v) {
  return String(v || '').trim().toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
}
function normalizeArray(arr) {
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr.map(item => safeSlug(item)).filter(Boolean))];
}
function normalizeString(v) { return String(v || '').trim(); }
function normalizeBoolean(v, fb = true) { return v !== undefined && v !== null ? Boolean(v) : fb; }
function normalizeNumber(v, fb = 0) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : fb; }
function generateId() { return `prompt_${randomUUID().replace(/-/g, '').slice(0, 16)}`; }
function computeChecksum(data) { return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex'); }

module.exports = {
  now, safeSlug, normalizeArray, normalizeString, normalizeBoolean,
  normalizeNumber, generateId, computeChecksum
};
