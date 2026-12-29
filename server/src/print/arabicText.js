const fs = require('fs');
const path = require('path');

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

const FONT_CANDIDATES = {
  regular: [
    'C:\\Windows\\Fonts\\tahoma.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    path.join(__dirname, '..', '..', '..', 'client', 'dist', 'fonts', 'rubik.ttf'),
    path.join(__dirname, '..', '..', '..', 'client', 'public', 'fonts', 'rubik.ttf'),
  ],
  bold: [
    'C:\\Windows\\Fonts\\tahomabd.ttf',
    'C:\\Windows\\Fonts\\arialbd.ttf',
    'C:\\Windows\\Fonts\\tahoma.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    path.join(__dirname, '..', '..', '..', 'client', 'dist', 'fonts', 'rubik.ttf'),
    path.join(__dirname, '..', '..', '..', 'client', 'public', 'fonts', 'rubik.ttf'),
  ],
};

function resolveFontPath(kind = 'regular') {
  const list = FONT_CANDIDATES[kind] || FONT_CANDIDATES.regular;
  return list.find((p) => fs.existsSync(p)) || null;
}

function hasArabic(text) {
  return ARABIC_RE.test(String(text || ''));
}

/**
 * Reorders mixed RTL/LTR token sequences for PDFKit v0.21+, which already performs
 * native OpenType Arabic glyph shaping (GSUB) but lays out word order LTR.
 * Keeping contiguous LTR/numeric runs intact prevents reversing model names,
 * prices, fiscal IDs, and parenthetical percentages.
 */
function shapeVisualLine(text) {
  const str = String(text ?? '');
  if (!str || !hasArabic(str)) return str;

  const tokens = str.trim().split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return str;

  const runs = [];
  const isLtrToken = (tok) => /[A-Za-z0-9]/.test(tok) && !ARABIC_RE.test(tok);

  for (const tok of tokens) {
    const ltr = isLtrToken(tok);
    const prev = runs[runs.length - 1];
    if (prev && prev.ltr === ltr && ltr) {
      prev.words.push(tok);
    } else {
      runs.push({ ltr, words: [tok] });
    }
  }

  return runs
    .reverse()
    .map((r) => r.words.join(' '))
    .join(' ');
}

/**
 * Wraps a string to fit `maxWidth` in the given PDFKit document while
 * preserving logical word wrapping before RTL token reordering per line.
 */
function wrapAndShapeLines(doc, text, maxWidth) {
  const raw = String(text ?? '').trim();
  if (!raw) return [''];
  if (!hasArabic(raw)) return [raw];
  if (!maxWidth || doc.widthOfString(shapeVisualLine(raw)) <= maxWidth) {
    return [shapeVisualLine(raw)];
  }

  const words = raw.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (doc.widthOfString(shapeVisualLine(candidate)) <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(shapeVisualLine(current));
      current = word;
    }
  }
  if (current) lines.push(shapeVisualLine(current));
  return lines;
}

module.exports = {
  hasArabic,
  resolveFontPath,
  shapeVisualLine,
  wrapAndShapeLines,
};
