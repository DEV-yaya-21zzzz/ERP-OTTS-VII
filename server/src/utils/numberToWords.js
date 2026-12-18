'use strict';

/**
 * Pure JavaScript integer-to-words formatters for Algerian Dinars (Arabic & French).
 * Used on official A4 Factures / B2B statements without external dependencies.
 */

const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const AR_TENS = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_TEENS = [
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];
const AR_HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

function arUnder1000(n) {
  const num = Math.floor(n);
  if (num === 0) return '';
  const parts = [];
  const h = Math.floor(num / 100);
  const rem = num % 100;
  if (h > 0) parts.push(AR_HUNDREDS[h]);
  if (rem > 0) {
    if (rem < 10) parts.push(AR_ONES[rem]);
    else if (rem < 20) parts.push(AR_TEENS[rem - 10]);
    else {
      const o = rem % 10;
      const t = Math.floor(rem / 10);
      if (o > 0) parts.push(`${AR_ONES[o]} و${AR_TENS[t]}`);
      else parts.push(AR_TENS[t]);
    }
  }
  return parts.join(' و');
}

function intToArabic(num) {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'صفر';

  const scales = [
    { v: 1e9, s: 'مليار', d: 'ملياران', p: 'مليارات' },
    { v: 1e6, s: 'مليون', d: 'مليونان', p: 'ملايين' },
    { v: 1e3, s: 'ألف', d: 'ألفان', p: 'آلاف' },
  ];

  let rem = n;
  const segments = [];
  for (const sc of scales) {
    const q = Math.floor(rem / sc.v);
    rem %= sc.v;
    if (q === 0) continue;
    if (q === 1) segments.push(sc.s);
    else if (q === 2) segments.push(sc.d);
    else if (q >= 3 && q <= 10) segments.push(`${arUnder1000(q)} ${sc.p}`);
    else segments.push(`${arUnder1000(q)} ${sc.s}`);
  }
  if (rem > 0) segments.push(arUnder1000(rem));
  return segments.join(' و');
}

function numberToArabicDzd(amount) {
  const abs = Math.abs(Number(amount) || 0);
  const intPart = Math.floor(abs + 1e-6);
  const centimes = Math.round((abs - intPart) * 100);
  let out = `${intToArabic(intPart)} دينار جزائري`;
  if (centimes > 0) {
    out += ` و${intToArabic(centimes)} سنتيم`;
  }
  return out;
}

const FR_UNDER_20 = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
  'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf',
];
const FR_TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

function frUnder100(n) {
  if (n < 20) return FR_UNDER_20[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  if (t === 7 || t === 9) {
    const base = FR_TENS[t];
    const sub = o + 10;
    if (t === 7 && sub === 11) return `${base} et onze`;
    return `${base}-${FR_UNDER_20[sub]}`;
  }
  if (t === 8) {
    return o === 0 ? 'quatre-vingts' : `quatre-vingt-${FR_UNDER_20[o]}`;
  }
  if (o === 0) return FR_TENS[t];
  if (o === 1) return `${FR_TENS[t]} et un`;
  return `${FR_TENS[t]}-${FR_UNDER_20[o]}`;
}

function frUnder1000(n) {
  if (n === 0) return '';
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts = [];
  if (h === 1) parts.push('cent');
  else if (h > 1) parts.push(r === 0 ? `${FR_UNDER_20[h]} cents` : `${FR_UNDER_20[h]} cent`);
  if (r > 0) parts.push(frUnder100(r));
  return parts.join(' ');
}

function intToFrench(num) {
  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'zéro';
  let rem = n;
  const parts = [];

  const billions = Math.floor(rem / 1e9);
  rem %= 1e9;
  if (billions > 0) parts.push(`${frUnder1000(billions)} milliard${billions > 1 ? 's' : ''}`);

  const millions = Math.floor(rem / 1e6);
  rem %= 1e6;
  if (millions > 0) parts.push(`${frUnder1000(millions)} million${millions > 1 ? 's' : ''}`);

  const thousands = Math.floor(rem / 1e3);
  rem %= 1e3;
  if (thousands === 1) parts.push('mille');
  else if (thousands > 1) parts.push(`${frUnder1000(thousands)} mille`);

  if (rem > 0) parts.push(frUnder1000(rem));
  return parts.join(' ');
}

function numberToFrenchDzd(amount) {
  const abs = Math.abs(Number(amount) || 0);
  const intPart = Math.floor(abs + 1e-6);
  const centimes = Math.round((abs - intPart) * 100);
  const unit = intPart <= 1 ? 'Dinar Algérien' : 'Dinars Algériens';
  let out = `${intToFrench(intPart)} ${unit}`;
  if (centimes > 0) {
    out += ` et ${intToFrench(centimes)} centime${centimes > 1 ? 's' : ''}`;
  }
  return out.charAt(0).toUpperCase() + out.slice(1);
}

module.exports = {
  numberToArabicDzd,
  numberToFrenchDzd,
};
