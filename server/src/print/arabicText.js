const fs = require('fs');
const path = require('path');
const { ArabicShaper } = require('arabic-persian-reshaper');
const bidiFactory = require('bidi-js');

const bidi = bidiFactory();
const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

const FONT_CANDIDATES = {
  regular: [
    'C:\\Windows\\Fonts\\tahoma.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
    path.join(__dirname, '..', '..', '..', 'client', 'public', 'fonts', 'thmanyah.otf'),
  ],
  bold: [
    'C:\\Windows\\Fonts\\tahomabd.ttf',
    'C:\\Windows\\Fonts\\arialbd.ttf',
    'C:\\Windows\\Fonts\\tahoma.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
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
 * Shapes Arabic characters into contextual presentation forms and reorders
 * mixed RTL/LTR characters into visual display order for PDFKit.
 */
function shapeVisualLine(text) {
  const str = String(text ?? '');
  if (!str || !hasArabic(str)) return str;

  const shaped = ArabicShaper.convertArabic(str);
  const levels = bidi.getEmbeddingLevels(shaped, 'rtl');
  return bidi.getReorderedString(shaped, levels);
}

/**
 * Wraps a string to fit `maxWidth` in the given PDFKit document while
 * preserving logical word wrapping before BiDi visual reordering per line.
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
