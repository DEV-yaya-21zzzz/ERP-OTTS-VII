'use strict';

/**
 * Internal EAN-13 barcode generator, validator, and bar-pattern encoder (prefix 2x).
 * Zero external dependencies — works offline on both server PDF engine and verification tests.
 */

const L_CODES = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];

const G_CODES = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
];

const R_CODES = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
];

const FIRST_DIGIT_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];

function computeEan13CheckDigit(digits12) {
  const s = String(digits12 || '').replace(/\D/g, '');
  if (s.length !== 12) {
    throw new Error('EAN-13 base must be exactly 12 digits');
  }
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const d = Number(s[i]);
    sum += i % 2 === 0 ? d : d * 3;
  }
  return (10 - (sum % 10)) % 10;
}

function isValidEan13(code) {
  const s = String(code || '').trim();
  if (!/^\d{13}$/.test(s)) return false;
  return computeEan13CheckDigit(s.slice(0, 12)) === Number(s[12]);
}

function buildInternalEan13(seq) {
  const body = String(seq).padStart(11, '0').slice(-11);
  const base12 = `2${body}`;
  return `${base12}${computeEan13CheckDigit(base12)}`;
}

/**
 * Generates the next unique internal EAN-13 starting with "2" using DB counter + collision check.
 */
function allocateInternalEan13(db) {
  const existsStmt = db.prepare('SELECT 1 FROM products WHERE barcode = ? LIMIT 1');
  const getCounter = db.prepare("SELECT last_seq FROM invoice_counters WHERE counter_key = 'internal_ean13'");
  const upsertCounter = db.prepare(
    `INSERT INTO invoice_counters (counter_key, last_seq, updated_at)
     VALUES ('internal_ean13', ?, datetime('now'))
     ON CONFLICT(counter_key) DO UPDATE SET last_seq = excluded.last_seq, updated_at = datetime('now')`
  );

  let seq = Number(getCounter.get()?.last_seq || 0);
  if (seq === 0) {
    // Seed above any existing internal 2xxxxxxxxxxxx barcode so we never collide on first run
    const maxRow = db
      .prepare(
        `SELECT MAX(CAST(SUBSTR(barcode, 2, 11) AS INTEGER)) AS m
         FROM products
         WHERE LENGTH(barcode) = 13 AND barcode LIKE '2%' AND barcode NOT GLOB '*[^0-9]*'`
      )
      .get();
    seq = Math.max(100000, Number(maxRow?.m || 0));
  }

  for (let tries = 0; tries < 10000; tries += 1) {
    seq += 1;
    const candidate = buildInternalEan13(seq);
    if (!existsStmt.get(candidate)) {
      upsertCounter.run(seq);
      return candidate;
    }
  }
  throw new Error('تعذر توليد باركود داخلي فريد EAN-13');
}

function encodeEan13Bits(code) {
  const s = String(code || '').trim();
  if (!isValidEan13(s)) return null;
  const first = Number(s[0]);
  const parity = FIRST_DIGIT_PARITY[first];
  let bits = '101'; // Left guard
  for (let i = 1; i <= 6; i += 1) {
    const d = Number(s[i]);
    bits += parity[i - 1] === 'L' ? L_CODES[d] : G_CODES[d];
  }
  bits += '01010'; // Center guard
  for (let i = 7; i <= 12; i += 1) {
    bits += R_CODES[Number(s[i])];
  }
  bits += '101'; // Right guard
  return { text: s, bits };
}

module.exports = {
  computeEan13CheckDigit,
  isValidEan13,
  buildInternalEan13,
  allocateInternalEan13,
  encodeEan13Bits,
};
