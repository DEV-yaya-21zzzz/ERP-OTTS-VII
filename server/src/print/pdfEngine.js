const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { hasArabic, resolveFontPath, shapeVisualLine, wrapAndShapeLines } = require('./arabicText');
const { encodeCode128B } = require('./barcode128');
const { encodeEan13Bits, isValidEan13 } = require('../utils/ean13');

const MM_TO_PT = 72 / 25.4;

const PAPER_DIMENSIONS = {
  thermal_80: { width: 226.77, margin: 8.5, defaultMarginMm: 3, thermal: true },
  thermal_58: { width: 164.41, margin: 8.5, defaultMarginMm: 3, thermal: true },
  label_40x30: { width: 40 * MM_TO_PT, height: 30 * MM_TO_PT, margin: 4, label: true },
  label_50x30: { width: 50 * MM_TO_PT, height: 30 * MM_TO_PT, margin: 5, label: true },
  label_58x30: { width: 58 * MM_TO_PT, height: 30 * MM_TO_PT, margin: 6, label: true },
  label_58x40: { width: 58 * MM_TO_PT, height: 40 * MM_TO_PT, margin: 6, label: true },
  a4: { width: 595.28, height: 841.89, margin: 28.35, defaultMarginMm: 10, thermal: false },
  a5: { width: 419.53, height: 595.28, margin: 28.35, defaultMarginMm: 10, thermal: false },
  a6: { width: 297.64, height: 419.53, margin: 28.35, defaultMarginMm: 10, thermal: false },
  letter: { width: 612.0, height: 792.0, margin: 28.35, defaultMarginMm: 10, thermal: false },
};

function resolveSpecMarginsPt(baseSpec, marginsInput) {
  const defaultPt = (baseSpec.defaultMarginMm ?? 10) * MM_TO_PT;
  if (!marginsInput || marginsInput === 'default' || marginsInput.mode === 'default') {
    return { top: defaultPt, right: defaultPt, bottom: defaultPt, left: defaultPt };
  }
  if (marginsInput === 'none' || marginsInput.mode === 'none') {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const mm = (v) => {
    const n = Number(v);
    const clamped = Number.isFinite(n) ? Math.max(0, Math.min(50, n)) : (baseSpec.defaultMarginMm ?? 10);
    return clamped * MM_TO_PT;
  };
  return {
    top: mm(marginsInput.top),
    right: mm(marginsInput.right),
    bottom: mm(marginsInput.bottom),
    left: mm(marginsInput.left),
  };
}

function resolveScaleFactor(scaleInput) {
  if (!scaleInput) return 1;
  if (typeof scaleInput === 'number') {
    return Math.max(0.25, Math.min(2, scaleInput / 100));
  }
  if (scaleInput.mode === 'custom') {
    const pct = Number(scaleInput.percent);
    return Number.isFinite(pct) ? Math.max(0.25, Math.min(2, pct / 100)) : 1;
  }
  return 1;
}

function decodeDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/);
  if (!match) return null;
  try {
    return Buffer.from(match[1], 'base64');
  } catch {
    return null;
  }
}

function drawText(doc, text, x, y, options = {}) {
  const str = String(text ?? '');
  if (!str) return;
  const shaped = hasArabic(str) ? shapeVisualLine(str) : str;
  const align = options.align || (hasArabic(str) ? 'right' : 'left');
  doc.text(shaped, x, y, { ...options, align });
}

function drawWrappedText(doc, text, x, y, width, lineGap = 2) {
  const lines = wrapAndShapeLines(doc, text, width);
  let cursorY = y;
  const align = hasArabic(text) ? 'right' : 'left';
  for (const line of lines) {
    doc.text(line, x, cursorY, { width, align });
    cursorY += doc.currentLineHeight() + lineGap;
  }
  return cursorY;
}

function drawDivider(doc, x, y, width, thick = false) {
  doc
    .save()
    .lineWidth(thick ? 1.5 : 0.6)
    .strokeColor(thick ? '#0f172a' : '#cbd5e1')
    .moveTo(x, y)
    .lineTo(x + width, y)
    .stroke()
    .restore();
  return y + (thick ? 8 : 6);
}

function drawKeyValueRow(doc, label, value, x, y, width, bold = false, fontSize = 8.5) {
  doc.font(bold ? 'Bold' : 'Regular').fontSize(fontSize).fillColor('#0f172a');
  const labelW = width * 0.54;
  const valW = width * 0.44;
  drawText(doc, label, x, y, { width: labelW, align: hasArabic(label) ? 'right' : 'left' });
  drawText(doc, value, x + width * 0.56, y, { width: valW, align: 'right' });
  return y + doc.currentLineHeight() + 3;
}

function estimateThermalHeight(docModel) {
  if (docModel.kind === 'zreport') return 520;
  if (docModel.kind === 'customer_statement' || docModel.kind === 'supplier_statement') {
    const rows = docModel.statement?.ledger?.length || 0;
    return Math.max(520, 320 + rows * 20);
  }
  if (docModel.kind === 'payment_receipt') {
    const allocs = docModel.receipt?.allocations?.length || 0;
    return Math.max(360, 290 + allocs * 18);
  }
  if (docModel.kind === 'test') return 290;
  const tplCfg = docModel.template?.config || docModel.template || {};
  const barcodePad = tplCfg.showBarcodeRef !== false ? 48 : 0;
  const totalItems = docModel.invoices.reduce((sum, inv) => sum + inv.items.length, 0);
  const orderBlocks = docModel.invoices.filter((inv) => inv.isOrder).length;
  const customerBlocks = docModel.invoices.filter((inv) => inv.customer && inv.customer.name).length;
  return Math.max(
    320,
    200 +
      docModel.invoices.length * (145 + barcodePad) +
      totalItems * 24 +
      orderBlocks * 65 +
      customerBlocks * 28
  );
}

const DEFAULT_RENDER_TPL = {
  layoutVariant: 'modern-minimal',
  headerStyle: 'split',
  tableStyle: 'minimal-horizontal',
  primaryColor: '#0066cc',
  accentColor: '#f5f5f7',
  headerTextColor: '#ffffff',
  borderColor: '#cbd5e1',
  badgeBg: '#e0f2fe',
  textColor: '#0f172a',
  mutedTextColor: '#475569',
  fontScale: 1,
  showLogo: true,
  showLegalIds: true,
  showCustomerFiscal: true,
  showUnitColumn: false,
  showSkuColumn: false,
  showTaxBreakdown: true,
  showAmountInWords: true,
  showPaymentBlock: true,
  showSignatureBox: false,
  showStampBox: false,
  showValidityBanner: false,
  showBudgetBar: false,
  showChecklistColumn: false,
  showBarcodeRef: true,
  showIntegrityFooter: true,
  watermarkText: '',
  customHeaderNote: '',
  customFooterText: '',
};

function getDocTitle(inv, lang) {
  const kind = inv.docKind || inv.invoiceType || inv.docType;
  if (inv.isReturn) {
    if (lang === 'fr') return 'AVOIR / RETOUR';
    if (lang === 'bilingual') return 'AVOIR · إشعار مرتجع';
    return 'إشعار مرتجع';
  }
  if (kind === 'devis') {
    if (lang === 'fr') return 'DEVIS / PROFORMA';
    if (lang === 'bilingual') return 'DEVIS · عرض سعر';
    return 'عرض سعر (دوفيز)';
  }
  if (kind === 'wholesale_prep') {
    if (lang === 'fr') return 'LISTE PRÉPARATION GROS';
    if (lang === 'bilingual') return 'PREP GROS · تجهيز شراء جملة';
    return 'ورقة تجهيز شراء جملة';
  }
  if (kind === 'wholesale_client' || kind === 'wholesale_invoice') {
    if (lang === 'fr') return 'FACTURE DE GROS';
    if (lang === 'bilingual') return 'FACTURE GROS · فاتورة جملة';
    return 'فاتورة جملة';
  }
  if (inv.isOrder) {
    if (lang === 'fr') return 'BON DE LIVRAISON';
    if (lang === 'bilingual') return 'BON DE LIVRAISON · وصل توصيل';
    return 'طلبية توصيل';
  }
  if (lang === 'fr') return 'FACTURE';
  if (lang === 'bilingual') return 'FACTURE · فاتورة';
  return 'فاتورة';
}

function getLabels(lang) {
  if (lang === 'fr') {
    return {
      item: 'Désignation',
      sku: 'Réf',
      unit: 'Unité',
      qty: 'Qté',
      unitPrice: 'P.U',
      total: 'Total',
      client: 'Client',
      supplier: 'Fournisseur',
      zone: 'Zone gros',
      validUntil: 'Valable jusqu\'au',
      budget: 'Budget prévu',
      remaining: 'Reste',
      overBudget: 'Dépassement',
      subtotal: 'Total HT / Brut',
      discount: 'Remise',
      tva: 'TVA',
      timbre: 'Timbre Fiscal',
      delivery: 'Livraison',
      grandTotal: 'Total TTC',
      returnTotal: 'Total Avoir',
      paidNow: 'Payé',
      credit: 'Reste à payer',
      received: 'Reçu',
      change: 'Rendu',
      payment: 'Paiement',
      signature: 'Signature & Accusé',
      stamp: 'Cachet de l\'entreprise',
      notes: 'Remarques',
      wordsPrefix: 'Arrêtée la présente pièce à la somme de: ',
      thankYou: 'Merci de votre confiance',
    };
  }
  if (lang === 'bilingual') {
    return {
      item: 'الصنف / Désignation',
      sku: 'الرمز / Réf',
      unit: 'الوحدة',
      qty: 'Qté / الكمية',
      unitPrice: 'P.U / السعر',
      total: 'Total / المجموع',
      client: 'الزبون / Client',
      supplier: 'المورد / Fournisseur',
      zone: 'المنطقة / Zone',
      validUntil: 'صالح حتى / Validité',
      budget: 'الميزانية / Budget',
      remaining: 'المتبقي / Reste',
      overBudget: 'تجاوز / Dépassement',
      subtotal: 'المجموع / Total HT',
      discount: 'تخفيض / Remise',
      tva: 'TVA',
      timbre: 'الطابع / Timbre',
      delivery: 'توصيل / Livraison',
      grandTotal: 'الإجمالي / Total TTC',
      returnTotal: 'إجمالي المرتجع / Avoir',
      paidNow: 'مدفوع / Payé',
      credit: 'الآجل / Crédit',
      received: 'المستلم / Reçu',
      change: 'الباقي / Rendu',
      payment: 'الدفع / Paiement',
      signature: 'التوقيع / Signature',
      stamp: 'الختم / Cachet',
      notes: 'ملاحظات / Notes',
      wordsPrefix: 'حُددت هذه الوثيقة بمبلغ قدره: ',
      thankYou: 'شكراً لتعاملكم — Merci',
    };
  }
  return {
    item: 'الصنف',
    sku: 'الرمز',
    unit: 'الوحدة',
    qty: 'الكمية',
    unitPrice: 'سعر الوحدة',
    total: 'المجموع',
    client: 'الزبون',
    supplier: 'المورد',
    zone: 'منطقة الجملة',
    validUntil: 'صلاحية العرض حتى',
    budget: 'الميزانية المتوقعة',
    remaining: 'المتبقي من الميزانية',
    overBudget: 'تجاوز الميزانية',
    subtotal: 'مجموع السلع',
    discount: 'التخفيض',
    tva: 'الضريبة TVA',
    timbre: 'الطابع الجبائي',
    delivery: 'رسوم التوصيل',
    grandTotal: 'الإجمالي النهائي',
    returnTotal: 'إجمالي المرتجع',
    paidNow: 'المدفوع الآن',
    credit: 'المتبقي (آجل)',
    received: 'المبلغ المستلم',
    change: 'الباقي للزبون',
    payment: 'طريقة الدفع',
    signature: 'التوقيع والموافقة',
    stamp: 'ختم المؤسسة',
    notes: 'ملاحظات',
    wordsPrefix: 'حُددت هذه الوثيقة بمبلغ قدره: ',
    thankYou: 'شكراً لزيارتكم وتعاملـكم معنا',
  };
}

function drawBarcode128(doc, code, x, y, width, height) {
  const safeCode = String(code || '').trim().slice(0, 32);
  if (!safeCode) return y;
  const encoded = encodeCode128B(safeCode);
  const modW = width / Math.max(1, encoded.totalModules);
  let bx = x;
  doc.save();
  encoded.widths.forEach((w, idx) => {
    const segW = w * modW;
    if (idx % 2 === 0) {
      doc.rect(bx, y, segW, height).fill('#0f172a');
    }
    bx += segW;
  });
  doc.restore();
  doc.font('Regular').fontSize(6.5).fillColor('#64748b');
  doc.text(encoded.text, x, y + height + 1, { width, align: 'center' });
  return y + height + 10;
}

function drawWatermark(doc, text, width, height) {
  if (!text) return;
  doc.save();
  doc.opacity(0.06);
  doc.translate(width / 2, height / 2);
  doc.rotate(-32);
  doc.font('Bold').fontSize(68).fillColor('#0f172a');
  doc.text(String(text).toUpperCase(), -width / 2, -32, { width, align: 'center' });
  doc.restore();
}

function renderStoreHeader(doc, store, x, y, contentWidth, thermal, cfg = DEFAULT_RENDER_TPL, titleStr = '', docMeta = {}) {
  let cursorY = y;
  const headerStyle = thermal ? 'thermal-compact' : (cfg.headerStyle || 'split');
  const primary = cfg.primaryColor || '#0066cc';
  const accent = cfg.accentColor || '#f5f5f7';
  const textColor = cfg.textColor || '#0f172a';
  const muted = cfg.mutedTextColor || '#475569';
  const fsMul = cfg.fontScale || 1;
  const logoBuf = cfg.showLogo ? decodeDataUrl(store.storeLogo) : null;
  const showLegal = !thermal && cfg.showLegalIds && docMeta.showTaxFields !== false;

  const legalParts = [];
  if (showLegal && store.rc) legalParts.push(`RC: ${store.rc}`);
  if (showLegal && store.taxId) legalParts.push(`NIF: ${store.taxId}`);
  if (showLegal && store.nis) legalParts.push(`NIS: ${store.nis}`);
  if (showLegal && store.ai) legalParts.push(`AI: ${store.ai}`);
  const fullAddress = [store.address, store.commune, store.wilaya].filter(Boolean).join('، ');

  if (!thermal && (headerStyle === 'banner-solid' || headerStyle === 'banner-tint')) {
    const isSolid = headerStyle === 'banner-solid';
    const bannerH = legalParts.length > 0 ? 78 : 64;
    doc.save().roundedRect(x, cursorY, contentWidth, bannerH, 6).fill(isSolid ? primary : accent).restore();
    if (!isSolid) {
      doc.save().lineWidth(0.8).strokeColor(cfg.borderColor || primary).roundedRect(x, cursorY, contentWidth, bannerH, 6).stroke().restore();
    }
    const fg = isSolid ? (cfg.headerTextColor || '#ffffff') : primary;
    const subFg = isSolid ? (cfg.headerTextColor || '#ffffff') : muted;
    const pad = 12;
    let textX = x + pad;
    let leftW = contentWidth * 0.56;
    if (logoBuf) {
      try {
        doc.image(logoBuf, x + pad, cursorY + 12, { fit: [42, 42] });
        textX += 50;
        leftW -= 50;
      } catch {
        /* ignore invalid logo */
      }
    }
    doc.font('Bold').fontSize(14 * fsMul).fillColor(fg);
    drawText(doc, store.storeName || 'ERP-OTTS', textX, cursorY + 10, { width: leftW, align: 'left' });
    doc.font('Regular').fontSize(7.8 * fsMul).fillColor(subFg);
    let ly = cursorY + 28;
    if (fullAddress) {
      drawText(doc, fullAddress, textX, ly, { width: leftW, align: 'left' });
      ly += 11;
    }
    if (store.phone) {
      drawText(doc, `Tel: ${store.phone}`, textX, ly, { width: leftW, align: 'left' });
      ly += 11;
    }
    if (legalParts.length > 0) {
      doc.fontSize(6.8).fillColor(subFg);
      drawText(doc, legalParts.join(' · '), textX, ly, { width: leftW, align: 'left' });
    }
    doc.font('Bold').fontSize(13.5 * fsMul).fillColor(fg);
    drawText(doc, titleStr, x + contentWidth * 0.58, cursorY + 12, { width: contentWidth * 0.42 - pad, align: 'right' });
    doc.font('Regular').fontSize(8 * fsMul).fillColor(subFg);
    drawText(doc, docMeta.displayName || '', x + contentWidth * 0.58, cursorY + 34, { width: contentWidth * 0.42 - pad, align: 'right' });
    drawText(doc, docMeta.createdAt || '', x + contentWidth * 0.58, cursorY + 47, { width: contentWidth * 0.42 - pad, align: 'right' });
    return cursorY + bannerH + 10;
  }

  if (headerStyle === 'centered' || thermal) {
    if (logoBuf) {
      try {
        const logoSize = thermal ? 32 : 44;
        doc.image(logoBuf, x + (contentWidth - logoSize) / 2, cursorY, { fit: [logoSize, logoSize] });
        cursorY += logoSize + 4;
      } catch {
        /* ignore */
      }
    }
    doc.font('Bold').fontSize((thermal ? 11 : 15) * fsMul).fillColor(thermal ? '#0f172a' : primary);
    cursorY = drawWrappedText(doc, store.storeName || 'ERP-OTTS', x, cursorY, contentWidth);
    doc.font('Regular').fontSize((thermal ? 7.2 : 8.5) * fsMul).fillColor(muted);
    if (fullAddress) cursorY = drawWrappedText(doc, fullAddress, x, cursorY, contentWidth);
    if (store.phone) cursorY = drawWrappedText(doc, `Tel: ${store.phone}`, x, cursorY, contentWidth);
    if (legalParts.length > 0) cursorY = drawWrappedText(doc, legalParts.join(' · '), x, cursorY, contentWidth);
    if (!thermal && titleStr) {
      doc.font('Bold').fontSize(13 * fsMul).fillColor(primary);
      drawText(doc, titleStr, x, cursorY + 2, { width: contentWidth, align: 'center' });
      cursorY += doc.currentLineHeight() + 4;
    }
    return cursorY + 4;
  }

  // Split / minimal-line / logo-left-title-right
  const logoSize = 44;
  let infoX = x;
  let infoW = contentWidth * 0.58;
  if (logoBuf) {
    try {
      doc.image(logoBuf, x, cursorY, { fit: [logoSize, logoSize] });
      infoX += logoSize + 10;
      infoW -= logoSize + 10;
    } catch {
      /* ignore */
    }
  }
  doc.font('Bold').fontSize(15 * fsMul).fillColor(headerStyle === 'minimal-line' ? textColor : primary);
  let ly = drawWrappedText(doc, store.storeName || 'ERP-OTTS', infoX, cursorY, infoW);
  doc.font('Regular').fontSize(8 * fsMul).fillColor(muted);
  if (store.legalForm) {
    ly = drawWrappedText(doc, `${store.legalForm}${store.capitalSocial ? ` · Cap: ${store.capitalSocial}` : ''}`, infoX, ly, infoW);
  }
  if (fullAddress) ly = drawWrappedText(doc, fullAddress, infoX, ly, infoW);
  if (store.phone) ly = drawWrappedText(doc, `Tel: ${store.phone}`, infoX, ly, infoW);
  if (store.email) ly = drawWrappedText(doc, store.email, infoX, ly, infoW);
  if (legalParts.length > 0) {
    doc.fontSize(7.2).fillColor(muted);
    ly = drawWrappedText(doc, legalParts.join(' · '), infoX, ly, infoW);
  }

  const rightX = x + contentWidth * 0.6;
  const rightW = contentWidth * 0.4;
  doc.font('Bold').fontSize(14 * fsMul).fillColor(primary);
  drawText(doc, titleStr, rightX, cursorY, { width: rightW, align: 'right' });
  let ry = cursorY + doc.currentLineHeight() + 3;
  if (docMeta.displayName) {
    doc.font('Bold').fontSize(9.5 * fsMul).fillColor(textColor);
    drawText(doc, docMeta.displayName, rightX, ry, { width: rightW, align: 'right' });
    ry += doc.currentLineHeight() + 2;
  }
  if (docMeta.createdAt) {
    doc.font('Regular').fontSize(8 * fsMul).fillColor(muted);
    drawText(doc, docMeta.createdAt, rightX, ry, { width: rightW, align: 'right' });
    ry += doc.currentLineHeight() + 2;
  }

  cursorY = Math.max(ly, ry) + 6;
  doc.save().lineWidth(headerStyle === 'minimal-line' ? 0.7 : 1.8).strokeColor(primary).moveTo(x, cursorY).lineTo(x + contentWidth, cursorY).stroke().restore();
  return cursorY + 8;
}

function renderInvoice(doc, inv, store, spec, tplInput = null) {
  const { width, thermal } = spec;
  const cfg = { ...DEFAULT_RENDER_TPL, ...(tplInput?.config || tplInput || {}) };
  const primary = cfg.primaryColor || '#0066cc';
  const accent = cfg.accentColor || '#f5f5f7';
  const borderColor = cfg.borderColor || '#cbd5e1';
  const textColor = cfg.textColor || '#0f172a';
  const mutedColor = cfg.mutedTextColor || '#475569';
  const fsMul = thermal ? Math.min(1, cfg.fontScale || 1) : (cfg.fontScale || 1);
  const showTax = inv.showTaxFields !== false && cfg.showTaxBreakdown;

  const mTop = spec.marginTop ?? spec.margin;
  const mRight = spec.marginRight ?? spec.margin;
  const mLeft = spec.marginLeft ?? spec.margin;
  const mBottom = spec.marginBottom ?? spec.margin;
  const isCompact = !thermal && width < 430;
  let contentLeft = mLeft;
  let contentWidth = Math.max(80, width - mLeft - mRight);
  const scaleFactor = spec.scaleFactor || 1;
  let y = mTop;

  const lang = inv.docLang || 'ar';
  const L = getLabels(lang);
  const showFr = !thermal && (lang === 'fr' || lang === 'bilingual');
  const showAr = !thermal && (lang === 'ar' || lang === 'bilingual');
  const titleStr = getDocTitle(inv, lang);

  doc.save();
  if (scaleFactor !== 1) {
    doc.translate(mLeft, mTop);
    doc.scale(scaleFactor);
    doc.translate(-mLeft, -mTop);
  }

  // Layout frame decorations
  if (!thermal && cfg.layoutVariant === 'official-framed') {
    doc.save().lineWidth(1.2).strokeColor(primary).rect(mLeft - 6, mTop - 6, contentWidth + 12, spec.height - mTop - mBottom + 12).stroke().restore();
  } else if (!thermal && cfg.layoutVariant === 'sidebar-accent') {
    doc.save().rect(0, 0, 12, spec.height).fill(primary).restore();
    if (contentLeft < 24) {
      contentLeft = 24;
      contentWidth = Math.max(80, width - contentLeft - mRight);
    }
  } else if (thermal && cfg.layoutVariant === 'thermal-boxed') {
    doc.save().lineWidth(1).strokeColor('#0f172a').rect(mLeft - 3, mTop - 3, contentWidth + 6, spec.height - mTop - mBottom + 6).stroke().restore();
  }

  if (!thermal && cfg.watermarkText) {
    drawWatermark(doc, cfg.watermarkText, width, spec.height);
  }

  y = renderStoreHeader(doc, store, contentLeft, y, contentWidth, thermal, cfg, titleStr, {
    displayName: inv.displayName || inv.invoiceNumber,
    createdAt: inv.createdAt,
    showTaxFields: inv.showTaxFields,
  });

  if (thermal) {
    doc.font('Bold').fontSize(8.5 * fsMul).fillColor(textColor);
    drawText(doc, inv.displayName || inv.invoiceNumber, contentLeft, y, { width: contentWidth, align: 'left' });
    y += doc.currentLineHeight() + 2;
    doc.font('Regular').fontSize(7 * fsMul).fillColor(mutedColor);
    drawText(doc, `${inv.createdAt} · ${titleStr}`, contentLeft, y, { width: contentWidth, align: 'left' });
    y += doc.currentLineHeight() + 4;
    y = drawDivider(doc, contentLeft, y, contentWidth, true);
  }

  if (!thermal && cfg.customHeaderNote) {
    doc.save().roundedRect(contentLeft, y, contentWidth, 20, 4).fill(cfg.badgeBg || accent).restore();
    doc.font('Bold').fontSize(7.8 * fsMul).fillColor(primary);
    drawText(doc, cfg.customHeaderNote, contentLeft + 6, y + 5, { width: contentWidth - 12, align: 'center' });
    y += 26;
  }

  // Validity banner (Devis) or Wholesale Budget bar
  if (!thermal && cfg.showValidityBanner && inv.validUntil) {
    doc.save().roundedRect(contentLeft, y, contentWidth, 20, 4).fill(accent).restore();
    doc.save().lineWidth(0.5).strokeColor(borderColor).roundedRect(contentLeft, y, contentWidth, 20, 4).stroke().restore();
    doc.font('Bold').fontSize(8 * fsMul).fillColor(primary);
    drawText(doc, `${L.validUntil}: ${inv.validUntil}`, contentLeft + 8, y + 5, { width: contentWidth - 16, align: 'right' });
    y += 26;
  }

  if (!thermal && (cfg.showBudgetBar || inv.docKind === 'wholesale_prep') && inv.expectedBudget > 0) {
    const isOver = inv.totals.grandTotal > inv.expectedBudget;
    doc.save().roundedRect(contentLeft, y, contentWidth, 24, 4).fill(isOver ? '#fef2f2' : '#ecfdf5').restore();
    doc.font('Bold').fontSize(8 * fsMul).fillColor(isOver ? '#b91c1c' : '#047857');
    const summaryLine = `${L.budget}: ${inv.expectedBudgetFormatted}   |   ${isOver ? L.overBudget : L.remaining}: ${inv.budgetRemainingFormatted}`;
    drawText(doc, summaryLine, contentLeft + 8, y + 7, { width: contentWidth - 16, align: 'center' });
    y += 30;
  }

  // Party block (Customer / Supplier / Wholesale Zone)
  if ((inv.customer && inv.customer.name) || inv.wholesaleZone) {
    if (!thermal) {
      const boxStart = y;
      const boxLines = [];
      const partyLabel = inv.docKind === 'wholesale_prep' ? L.supplier : L.client;
      if (inv.customer?.name) boxLines.push({ bold: true, txt: `${partyLabel}: ${inv.customer.name}` });
      if (inv.wholesaleZone) boxLines.push({ bold: true, txt: `${L.zone}: ${inv.wholesaleZone}` });
      if (inv.customer?.phone) boxLines.push({ bold: false, txt: `Tel: ${inv.customer.phone}` });
      if (inv.customer?.address) boxLines.push({ bold: false, txt: inv.customer.address });
      if (cfg.showCustomerFiscal && inv.showTaxFields !== false && (inv.customer?.rc || inv.customer?.nif || inv.customer?.nis || inv.customer?.ai)) {
        const ids = [
          inv.customer.rc ? `RC: ${inv.customer.rc}` : '',
          inv.customer.nif ? `NIF: ${inv.customer.nif}` : '',
          inv.customer.nis ? `NIS: ${inv.customer.nis}` : '',
          inv.customer.ai ? `AI: ${inv.customer.ai}` : '',
        ].filter(Boolean).join(' · ');
        boxLines.push({ bold: false, txt: ids });
      }
      if (inv.customer?.company) {
        boxLines.push({ bold: false, txt: `Delivery: ${inv.customer.company}${inv.customer.trackingNumber ? ` (${inv.customer.trackingNumber})` : ''}` });
      }
      const boxH = Math.max(28, boxLines.length * 13 + 12);
      doc.save().roundedRect(contentLeft, boxStart, contentWidth, boxH, 4).fill(accent).restore();
      doc.save().lineWidth(0.6).strokeColor(borderColor).roundedRect(contentLeft, boxStart, contentWidth, boxH, 4).stroke().restore();
      let by = boxStart + 6;
      for (const bl of boxLines) {
        doc.font(bl.bold ? 'Bold' : 'Regular').fontSize((bl.bold ? 8.8 : 7.8) * fsMul).fillColor(bl.bold ? textColor : mutedColor);
        by = drawWrappedText(doc, bl.txt, contentLeft + 8, by, contentWidth - 16, 1);
      }
      y = boxStart + boxH + 8;
    } else if (inv.customer?.name) {
      doc.font('Bold').fontSize(7.5 * fsMul).fillColor(textColor);
      y = drawWrappedText(doc, `${L.client}: ${inv.customer.name}`, contentLeft, y, contentWidth);
      if (inv.customer.phone) {
        doc.font('Regular').fontSize(7 * fsMul).fillColor(mutedColor);
        y = drawWrappedText(doc, `Tel: ${inv.customer.phone}`, contentLeft, y, contentWidth);
      }
      y = drawDivider(doc, contentLeft, y + 2, contentWidth, false);
    }
  }

  // Table columns
  const showChk = !thermal && cfg.showChecklistColumn;
  const showSku = !thermal && !isCompact && cfg.showSkuColumn;
  const showUnit = !thermal && cfg.showUnitColumn;
  const colChk = showChk ? 20 : 0;
  const colSku = showSku ? 54 : 0;
  const colUnit = showUnit ? 42 : 0;
  const colQty = thermal ? 24 : isCompact ? 30 : lang === 'bilingual' ? 54 : 38;
  const colPrice = thermal ? 0 : isCompact ? 62 : 76;
  const colTotal = thermal ? 64 : isCompact ? 70 : 94;
  const colName = Math.max(46, contentWidth - colChk - colSku - colUnit - colQty - colPrice - colTotal - 8);
  const tblStyle = cfg.tableStyle || 'minimal-horizontal';
  const hdrSize = (thermal ? 7 : isCompact ? 7.2 : lang === 'bilingual' ? 7.4 : 8) * fsMul;
  const rowSize = (thermal ? 7.2 : isCompact ? 7.5 : tblStyle === 'grid-compact' ? 7.5 : 8.5) * fsMul;

  const drawTableHeader = () => {
    const rowH = thermal ? 14 : lang === 'bilingual' ? 22 : 20;
    if (!thermal && (tblStyle === 'header-solid' || tblStyle === 'header-tint')) {
      doc.save().rect(contentLeft, y, contentWidth, rowH).fill(tblStyle === 'header-solid' ? primary : accent).restore();
    } else if (!thermal && tblStyle === 'bordered') {
      doc.save().rect(contentLeft, y, contentWidth, rowH).fill(accent).restore();
      doc.save().lineWidth(0.6).strokeColor(borderColor).rect(contentLeft, y, contentWidth, rowH).stroke().restore();
    }
    const hdrColor = !thermal && tblStyle === 'header-solid' ? (cfg.headerTextColor || '#ffffff') : mutedColor;
    doc.font('Bold').fontSize(hdrSize).fillColor(hdrColor);
    const ty = y + (thermal ? 2 : 5);
    let cx = contentLeft + (thermal ? 0 : 4);
    if (showChk) {
      doc.text('✓', cx, ty, { width: colChk, align: 'center' });
      cx += colChk;
    }
    if (showSku) {
      drawText(doc, L.sku, cx, ty, { width: colSku, align: 'left' });
      cx += colSku;
    }
    drawText(doc, L.item, cx, ty, { width: colName, align: lang === 'fr' ? 'left' : 'right' });
    cx += colName + 2;
    if (showUnit) {
      drawText(doc, L.unit, cx, ty, { width: colUnit, align: 'center' });
      cx += colUnit;
    }
    drawText(doc, L.qty, cx, ty, { width: colQty, align: 'right' });
    cx += colQty + 2;
    if (colPrice > 0) {
      drawText(doc, L.unitPrice, cx, ty, { width: colPrice, align: 'right' });
      cx += colPrice + 2;
    }
    drawText(doc, L.total, cx, ty, { width: Math.max(36, contentLeft + contentWidth - cx - (thermal ? 0 : 4)), align: 'right' });
    y += rowH;
    if (thermal || tblStyle === 'minimal-horizontal' || tblStyle === 'striped') {
      y = drawDivider(doc, contentLeft, y, contentWidth, false);
    }
  };

  drawTableHeader();

  for (let i = 0; i < inv.items.length; i += 1) {
    const item = inv.items[i];
    if (!thermal && y > spec.height - mBottom - 95) {
      doc.restore();
      doc.addPage();
      doc.save();
      if (scaleFactor !== 1) {
        doc.translate(mLeft, mTop);
        doc.scale(scaleFactor);
        doc.translate(-mLeft, -mTop);
      }
      y = mTop;
      drawTableHeader();
    }

    doc.font('Regular').fontSize(rowSize).fillColor(textColor);
    const nameLines = wrapAndShapeLines(doc, item.name, colName - 2);
    const rowH = Math.max(tblStyle === 'grid-compact' ? 14 : 17, nameLines.length * (doc.currentLineHeight() + 1) + 4);

    if (!thermal && tblStyle === 'striped' && i % 2 === 1) {
      doc.save().rect(contentLeft, y, contentWidth, rowH).fill(accent).restore();
    }
    if (!thermal && (tblStyle === 'bordered' || tblStyle === 'grid-compact')) {
      doc.save().lineWidth(0.4).strokeColor(borderColor).rect(contentLeft, y, contentWidth, rowH).stroke().restore();
    }

    const ry = y + 3;
    let cx = contentLeft + (thermal ? 0 : 4);
    if (showChk) {
      doc.save().lineWidth(0.7).strokeColor(primary).rect(cx + 5, ry + 1, 8, 8).stroke().restore();
      if (item.checked) {
        doc.font('Bold').fontSize(7).fillColor(primary).text('X', cx + 5, ry + 1, { width: 8, align: 'center' });
      }
      cx += colChk;
    }
    if (showSku) {
      doc.font('Regular').fontSize(rowSize - 1).fillColor(mutedColor);
      doc.text(String(item.sku || '').slice(0, 12), cx, ry, { width: colSku - 2 });
      cx += colSku;
    }
    doc.font('Regular').fontSize(rowSize).fillColor(textColor);
    let ly = ry;
    for (const line of nameLines) {
      doc.text(line, cx, ly, { width: colName - 2, align: hasArabic(item.name) ? 'right' : 'left' });
      ly += doc.currentLineHeight() + 1;
    }
    cx += colName + 2;
    if (showUnit) {
      drawText(doc, item.unit || 'قطعة', cx, ry, { width: colUnit, align: 'center' });
      cx += colUnit;
    }
    doc.text(String(item.quantity), cx, ry, { width: colQty, align: 'right' });
    cx += colQty + 2;
    if (colPrice > 0) {
      doc.text(item.unitPriceFormatted, cx, ry, { width: colPrice, align: 'right' });
      cx += colPrice + 2;
    }
    doc.font('Bold').text(item.lineTotalFormatted, cx, ry, {
      width: Math.max(36, contentLeft + contentWidth - cx - (thermal ? 0 : 4)),
      align: 'right',
    });

    y += rowH;
    if (thermal || tblStyle === 'minimal-horizontal') {
      doc.save().lineWidth(0.35).strokeColor(borderColor).moveTo(contentLeft, y).lineTo(contentLeft + contentWidth, y).stroke().restore();
    }
  }

  y += 6;
  if (!thermal && y > spec.height - mBottom - 175) {
    doc.restore();
    doc.addPage();
    doc.save();
    if (scaleFactor !== 1) {
      doc.translate(mLeft, mTop);
      doc.scale(scaleFactor);
      doc.translate(-mLeft, -mTop);
    }
    y = mTop;
  }
  const sumW = thermal ? contentWidth : Math.min(255, contentWidth * 0.54);
  const sumX = thermal ? contentLeft : contentLeft + contentWidth - sumW;
  const summarySize = (thermal ? 7.8 : isCompact ? 8 : 9) * fsMul;

  y = drawKeyValueRow(doc, L.subtotal, inv.totals.goodsTotalFormatted, sumX, y, sumW, false, summarySize);
  if (inv.totals.discount > 0) {
    y = drawKeyValueRow(doc, L.discount, `-${inv.totals.discountFormatted}`, sumX, y, sumW, false, summarySize);
  }
  if (showTax && inv.totals.taxAmount > 0) {
    y = drawKeyValueRow(doc, `${L.tva} (${inv.totals.taxRate}%)`, inv.totals.taxAmountFormatted, sumX, y, sumW, false, summarySize);
  }
  if (showTax && inv.totals.timbreAmount > 0) {
    y = drawKeyValueRow(doc, L.timbre, inv.totals.timbreAmountFormatted, sumX, y, sumW, false, summarySize);
  }
  if (inv.totals.deliveryFee > 0) {
    y = drawKeyValueRow(doc, L.delivery, inv.totals.deliveryFeeFormatted, sumX, y, sumW, false, summarySize);
  }

  doc.save().roundedRect(sumX - 4, y + 1, sumW + 8, thermal ? 20 : 24, 4).fill(accent).restore();
  doc.save().lineWidth(1.2).strokeColor(primary).moveTo(sumX - 4, y + 1).lineTo(sumX + sumW + 4, y + 1).stroke().restore();
  y += 5;
  y = drawKeyValueRow(
    doc,
    inv.isReturn ? L.returnTotal : L.grandTotal,
    inv.totals.grandTotalFormatted,
    sumX,
    y,
    sumW,
    true,
    (thermal ? 9.5 : isCompact ? 10 : 11.5) * fsMul
  );
  y += 4;

  if (cfg.showPaymentBlock && inv.docKind !== 'devis' && inv.docKind !== 'wholesale_prep') {
    if (inv.totals.creditAmount > 0) {
      y = drawKeyValueRow(doc, L.paidNow, inv.totals.paidAmountFormatted, sumX, y, sumW, false, summarySize);
      y = drawKeyValueRow(doc, L.credit, inv.totals.creditAmountFormatted, sumX, y, sumW, true, summarySize);
    } else if (inv.totals.amountReceived != null) {
      y = drawKeyValueRow(doc, L.received, inv.totals.amountReceivedFormatted, sumX, y, sumW, false, summarySize);
    }
    if (inv.totals.changeDue != null && inv.totals.changeDue > 0) {
      y = drawKeyValueRow(doc, L.change, inv.totals.changeDueFormatted, sumX, y, sumW, false, summarySize);
    }
  }

  if (!thermal && cfg.showAmountInWords && (inv.totals.amountInWordsFr || inv.totals.amountInWordsAr)) {
    y += 4;
    doc.font('Regular').fontSize((isCompact ? 7 : 8) * fsMul).fillColor(mutedColor);
    if (showFr && inv.totals.amountInWordsFr) {
      y = drawWrappedText(doc, `Arrêtée la présente pièce à la somme de: ${inv.totals.amountInWordsFr}`, contentLeft, y, contentWidth);
    }
    if (showAr && inv.totals.amountInWordsAr) {
      y = drawWrappedText(doc, `${L.wordsPrefix}${inv.totals.amountInWordsAr}`, contentLeft, y + 2, contentWidth);
    }
  }

  if (!thermal && inv.notes) {
    y += 4;
    doc.font('Regular').fontSize(7.8 * fsMul).fillColor(mutedColor);
    y = drawWrappedText(doc, `${L.notes}: ${inv.notes}`, contentLeft, y, contentWidth);
  }

  if (!thermal && (cfg.showSignatureBox || cfg.showStampBox)) {
    const boxY = Math.max(y + 8, spec.height - mBottom - 144);
    const boxH = 40;
    const gap = 14;
    const boxW = cfg.showSignatureBox && cfg.showStampBox ? (contentWidth - gap) / 2 : contentWidth * 0.48;
    if (boxY + boxH < spec.height - mBottom - 70) {
      if (cfg.showSignatureBox) {
        doc.save().lineWidth(0.6).dash(3, { space: 2 }).strokeColor(borderColor).roundedRect(contentLeft, boxY, boxW, boxH, 4).stroke().restore();
        doc.font('Bold').fontSize(7.5).fillColor(mutedColor);
        drawText(doc, L.signature, contentLeft + 6, boxY + 5, { width: boxW - 12, align: 'center' });
      }
      if (cfg.showStampBox) {
        const sx = cfg.showSignatureBox ? contentLeft + boxW + gap : contentLeft + contentWidth - boxW;
        doc.save().lineWidth(0.6).dash(3, { space: 2 }).strokeColor(borderColor).roundedRect(sx, boxY, boxW, boxH, 4).stroke().restore();
        doc.font('Bold').fontSize(7.5).fillColor(mutedColor);
        drawText(doc, L.stamp, sx + 6, boxY + 5, { width: boxW - 12, align: 'center' });
      }
      y = boxY + boxH + 6;
    }
  }

  y = drawDivider(doc, contentLeft, y + 4, contentWidth, false);
  if (cfg.showBarcodeRef && (inv.invoiceNumber || inv.serialCode)) {
    const bw = Math.min(thermal ? contentWidth - 16 : 150, contentWidth);
    y = drawBarcode128(doc, inv.invoiceNumber || inv.serialCode.slice(0, 12), contentLeft + (contentWidth - bw) / 2, y, bw, thermal ? 18 : 19);
  }

  doc.font('Regular').fontSize((thermal ? 6.8 : 7.6) * fsMul).fillColor(mutedColor);
  const footerText = cfg.customFooterText
    ? cfg.customFooterText
    : store.receiptFooter
      ? `${store.receiptFooter} — ${store.storeName || 'ERP-OTTS'}`
      : `${L.thankYou} — ${store.storeName || 'ERP-OTTS'}`;
  y = drawWrappedText(doc, footerText, contentLeft, y, contentWidth, 1);

  if (cfg.showIntegrityFooter) {
    const metaParts = [`Ref: ${inv.invoiceNumber}`];
    if (inv.serialCode) metaParts.push(`SN: ${inv.serialCode}`);
    if (inv.integrityCode) metaParts.push(`HMAC: ${inv.integrityCode}`);
    doc.font('Regular').fontSize(thermal ? 5.6 : 6.4).fillColor('#94a3b8');
    const safeY = Math.min(y + 1, spec.height - mBottom - 10);
    doc.text(metaParts.join(' · '), contentLeft, safeY, {
      width: contentWidth,
      align: 'center',
      lineBreak: false,
    });
  }

  doc.restore();
}

function renderZReport(doc, docModel, spec) {
  const { width, margin, thermal } = spec;
  const contentWidth = width - margin * 2;
  const zr = docModel.zreport;
  let y = margin;

  y = renderStoreHeader(doc, docModel.store, margin, y, contentWidth, thermal);
  doc.font('Bold').fontSize(thermal ? 9.5 : 13).fillColor('#0f172a');
  drawText(doc, 'Daily Close Report (Z)', margin, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 2;
  doc.font('Regular').fontSize(thermal ? 7.5 : 9).fillColor('#475569');
  drawText(doc, `Date: ${zr.date}`, margin, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 4;

  y = drawDivider(doc, margin, y, contentWidth, true);

  const sz = thermal ? 8 : 9.5;
  y = drawKeyValueRow(doc, 'Invoices', String(zr.invoiceCount), margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Items sold', String(zr.itemsCount), margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Net sales', zr.sellFormatted, margin, y, contentWidth, true, sz);
  y = drawKeyValueRow(doc, 'Discounts', zr.discountFormatted, margin, y, contentWidth, false, sz);
  if (zr.taxFormatted) y = drawKeyValueRow(doc, 'TVA', zr.taxFormatted, margin, y, contentWidth, false, sz);
  if (zr.timbreFormatted) y = drawKeyValueRow(doc, 'Timbre', zr.timbreFormatted, margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Delivery fees', zr.deliveryFormatted, margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Returns', zr.returnsFormatted || '0.00', margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Cost of goods', zr.buyFormatted, margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Gross profit', zr.profitFormatted, margin, y, contentWidth, true, sz);

  y = drawDivider(doc, margin, y + 2, contentWidth, true);
  y = drawKeyValueRow(doc, 'Cash', zr.cashTotalFormatted || zr.cashReceivedFormatted, margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Bank Card', zr.cardTotalFormatted || '0.00', margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'BaridiMob', zr.baridimobTotalFormatted || '0.00', margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Cheque', zr.chequeTotalFormatted || '0.00', margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Customer Credit', zr.creditFormatted || '0.00', margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Debt Cash Collected', zr.debtCashFormatted || '0.00', margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Cash in drawer', zr.cashDrawerFormatted, margin, y, contentWidth, true, thermal ? 9 : 11);
}

function renderEntityStatement(doc, docModel, spec) {
  const { width, margin, thermal } = spec;
  const contentWidth = width - margin * 2;
  const st = docModel.statement;
  const ent = st.entity || st.customer;
  const isCust = st.entityType !== 'supplier';
  let y = margin;

  y = renderStoreHeader(doc, docModel.store, margin, y, contentWidth, thermal);
  doc.font('Bold').fontSize(thermal ? 10 : 14).fillColor('#1F5A3A');
  drawText(doc, isCust ? 'كشف حساب زبون' : 'كشف حساب مورد', margin, y, { width: contentWidth, align: 'right' });
  y += doc.currentLineHeight() + 3;
  doc.font('Regular').fontSize(8).fillColor('#475569');
  drawText(doc, `تاريخ الإصدار: ${st.generatedAt} · الفترة: ${st.dateRange}`, margin, y, { width: contentWidth, align: 'right' });
  y += doc.currentLineHeight() + 6;

  doc.font('Bold').fontSize(thermal ? 9.5 : 11).fillColor('#0f172a');
  y = drawWrappedText(doc, `${ent.code ? `[${ent.code}] ` : ''}${ent.name}`, margin, y, contentWidth);
  doc.font('Regular').fontSize(8).fillColor('#475569');
  if (ent.phone) y = drawWrappedText(doc, `الهاتف: ${ent.phone}`, margin, y, contentWidth);
  if (ent.contactPerson) y = drawWrappedText(doc, `المسؤول: ${ent.contactPerson}`, margin, y, contentWidth);
  if (ent.address) y = drawWrappedText(doc, `العنوان: ${ent.address}`, margin, y, contentWidth);
  if (ent.bankAccount) y = drawWrappedText(doc, `CCP / RIB: ${ent.bankAccount}`, margin, y, contentWidth);
  if (ent.rc || ent.nif) y = drawWrappedText(doc, [ent.rc ? `RC: ${ent.rc}` : '', ent.nif ? `NIF: ${ent.nif}` : '', ent.nis ? `NIS: ${ent.nis}` : '', ent.ai ? `AI: ${ent.ai}` : ''].filter(Boolean).join(' · '), margin, y, contentWidth);

  y = drawDivider(doc, margin, y + 4, contentWidth, true);
  y = drawKeyValueRow(doc, isCust ? 'إجمالي المشتريات' : 'إجمالي التوريدات', st.totalVolumeFormatted, margin, y, contentWidth, false, thermal ? 8 : 9);
  y = drawKeyValueRow(doc, 'إجمالي الآجل', st.creditTotalFormatted, margin, y, contentWidth, false, thermal ? 8 : 9);
  y = drawKeyValueRow(doc, 'إجمالي الدفعات', st.paidTotalFormatted, margin, y, contentWidth, false, thermal ? 8 : 9);
  y = drawKeyValueRow(doc, st.netBalanceLabel, st.netBalanceAbsFormatted, margin, y, contentWidth, true, thermal ? 9 : 11);
  y = drawDivider(doc, margin, y + 4, contentWidth, false);

  const ledger = st.ledger || [];
  doc.font('Bold').fontSize(thermal ? 8.5 : 10).fillColor('#0f172a');
  drawText(doc, `سجل الحركات (${ledger.length})`, margin, y, { width: contentWidth, align: 'right' });
  y += doc.currentLineHeight() + 5;

  if (ledger.length === 0) {
    doc.font('Regular').fontSize(8.5).fillColor('#64748b');
    drawText(doc, 'لا توجد حركات مسجلة في هذه الفترة', margin, y, { width: contentWidth, align: 'center' });
    return;
  }

  if (thermal) {
    for (const row of ledger) {
      if (y > spec.height - 60) { doc.addPage(); y = margin; }
      doc.font('Bold').fontSize(7.5).fillColor('#0f172a');
      drawText(doc, `${row.date} · ${row.typeLabel}`, margin, y, { width: contentWidth, align: 'right' });
      y += doc.currentLineHeight() + 1;
      doc.font('Regular').fontSize(7).fillColor('#334155');
      const amtText = row.debit > 0 ? `مدين: ${row.debitFormatted}` : row.credit > 0 ? `دائن: ${row.creditFormatted}` : row.refNumber;
      drawText(doc, `${amtText} | قبل: ${row.balanceBeforeFormatted} → بعد: ${row.balanceAfterFormatted}`, margin, y, { width: contentWidth, align: 'right' });
      y += doc.currentLineHeight() + 4;
    }
    return;
  }

  // A4 tabular ledger (RTL right-to-left column order)
  const cols = [
    { key: 'balanceAfterFormatted', label: 'الرصيد بعد', w: 0.14 },
    { key: 'balanceBeforeFormatted', label: 'الرصيد قبل', w: 0.14 },
    { key: 'creditFormatted', label: 'دائن (-)', w: 0.13 },
    { key: 'debitFormatted', label: 'مدين (+)', w: 0.13 },
    { key: 'refNumber', label: 'المرجع', w: 0.16 },
    { key: 'typeLabel', label: 'العملية', w: 0.15 },
    { key: 'date', label: 'التاريخ', w: 0.15 },
  ];

  const drawHeader = () => {
    doc.save();
    doc.rect(margin, y, contentWidth, 20).fill('#EFE8DA');
    doc.restore();
    let cx = margin;
    doc.font('Bold').fontSize(7.5).fillColor('#0F2A1D');
    for (const c of cols) {
      const cw = contentWidth * c.w;
      drawText(doc, c.label, cx + 2, y + 5, { width: cw - 4, align: 'center', lineBreak: false });
      cx += cw;
    }
    y += 22;
  };

  drawHeader();
  ledger.forEach((row, idx) => {
    if (y > spec.height - 55) {
      doc.addPage();
      y = margin;
      drawHeader();
    }
    if (idx % 2 === 1) {
      doc.save();
      doc.rect(margin, y, contentWidth, 18).fill('#F7F5EF');
      doc.restore();
    }
    let cx = margin;
    doc.font('Regular').fontSize(7).fillColor('#0f172a');
    for (const c of cols) {
      const cw = contentWidth * c.w;
      const val = String(row[c.key] || '');
      if (c.key === 'debitFormatted' && row.debit > 0) doc.fillColor('#A63226');
      else if (c.key === 'creditFormatted' && row.credit > 0) doc.fillColor('#2F5B31');
      else doc.fillColor('#0f172a');
      drawText(doc, val, cx + 2, y + 4.5, { width: cw - 4, align: 'center', lineBreak: false });
      cx += cw;
    }
    y += 19;
  });
}

function renderPaymentReceipt(doc, docModel, spec) {
  const { width, margin, thermal } = spec;
  const contentWidth = width - margin * 2;
  const r = docModel.receipt;
  let y = margin;

  y = renderStoreHeader(doc, docModel.store, margin, y, contentWidth, thermal);
  doc.font('Bold').fontSize(thermal ? 10 : 14).fillColor(r.status === 'voided' ? '#A63226' : '#1F5A3A');
  drawText(doc, r.status === 'voided' ? `${r.titleAr} [ملغى]` : r.titleAr, margin, y, { width: contentWidth, align: 'center' });
  y += doc.currentLineHeight() + 6;

  y = drawDivider(doc, margin, y, contentWidth, true);
  y = drawKeyValueRow(doc, 'رقم الوصل', r.receiptNumber, margin, y, contentWidth, true, thermal ? 8.5 : 10);
  y = drawKeyValueRow(doc, 'التاريخ', r.date, margin, y, contentWidth, false, thermal ? 7.5 : 9);
  y = drawKeyValueRow(doc, r.entityType === 'customer' ? 'الزبون' : 'المورد', `${r.entityCode ? `${r.entityCode} · ` : ''}${r.entityName}`, margin, y, contentWidth, true, thermal ? 8.5 : 10);
  if (r.entityPhone) {
    y = drawKeyValueRow(doc, 'الهاتف', r.entityPhone, margin, y, contentWidth, false, thermal ? 7.5 : 9);
  }
  y = drawKeyValueRow(doc, 'طريقة الدفع', r.methodLabel, margin, y, contentWidth, false, thermal ? 8 : 9.5);
  y = drawDivider(doc, margin, y + 3, contentWidth, true);

  y = drawKeyValueRow(doc, 'الرصيد قبل الدفع', r.balanceBeforeFormatted, margin, y, contentWidth, false, thermal ? 8.5 : 10);
  y = drawKeyValueRow(doc, 'المبلغ المدفوع', r.amountFormatted, margin, y, contentWidth, true, thermal ? 10.5 : 13);
  y = drawKeyValueRow(doc, 'الرصيد المتبقي بعد الدفع', r.balanceAfterFormatted, margin, y, contentWidth, true, thermal ? 9 : 11);

  if (r.allocations && r.allocations.length > 0) {
    y = drawDivider(doc, margin, y + 4, contentWidth, false);
    doc.font('Bold').fontSize(thermal ? 8 : 9.5).fillColor('#0f172a');
    drawText(doc, 'توزيع الدفعة على الفواتير', margin, y, { width: contentWidth, align: 'right' });
    y += doc.currentLineHeight() + 3;
    for (const a of r.allocations) {
      y = drawKeyValueRow(doc, `${a.docNumber} (${a.modeLabel})`, a.amountFormatted, margin, y, contentWidth, false, thermal ? 7.5 : 8.5);
    }
  }

  if (r.note) {
    y = drawDivider(doc, margin, y + 4, contentWidth, false);
    doc.font('Regular').fontSize(thermal ? 7.5 : 9).fillColor('#334155');
    y = drawWrappedText(doc, `ملاحظة: ${r.note}`, margin, y, contentWidth);
  }
  if (r.status === 'voided' && r.voidReason) {
    doc.font('Bold').fontSize(8).fillColor('#A63226');
    y = drawWrappedText(doc, `سبب الإلغاء: ${r.voidReason}`, margin, y + 4, contentWidth);
  }

  y = drawDivider(doc, margin, y + 6, contentWidth, false);
  if (!thermal) {
    y += 18;
    doc.font('Regular').fontSize(9).fillColor('#475569');
    drawText(doc, 'إمضاء وختم المتجر', margin, y, { width: contentWidth * 0.45, align: 'center' });
    drawText(doc, r.entityType === 'customer' ? 'إمضاء الزبون' : 'إمضاء المورد', margin + contentWidth * 0.55, y, { width: contentWidth * 0.45, align: 'center' });
    y += 34;
  }
  if (r.createdBy) {
    doc.font('Regular').fontSize(7).fillColor('#64748b');
    drawText(doc, `المستخدم: ${r.createdBy}`, margin, y, { width: contentWidth, align: 'center' });
  }
}

function drawBarcodeAuto(doc, code, x, y, width, height) {
  const clean = String(code || '').trim();
  if (isValidEan13(clean)) {
    const ean = encodeEan13Bits(clean);
    if (ean) {
      const modW = width / ean.bits.length;
      doc.save();
      for (let i = 0; i < ean.bits.length; i += 1) {
        if (ean.bits[i] === '1') {
          const isGuard = i < 3 || (i >= 45 && i < 50) || i >= 92;
          doc.rect(x + i * modW, y, modW + 0.05, isGuard ? height + 3 : height).fill('#0f172a');
        }
      }
      doc.restore();
      doc.font('Regular').fontSize(Math.max(5.5, Math.min(8, width / 16))).fillColor('#0f172a');
      doc.text(ean.text, x, y + height + 3, { width, align: 'center', lineBreak: false });
      return y + height + 11;
    }
  }
  const encoded = encodeCode128B(clean);
  const modW = width / Math.max(1, encoded.totalModules);
  let bx = x;
  doc.save();
  encoded.widths.forEach((w, idx) => {
    const segW = w * modW;
    if (idx % 2 === 0) doc.rect(bx, y, segW, height).fill('#0f172a');
    bx += segW;
  });
  doc.restore();
  doc.font('Regular').fontSize(Math.max(5.5, Math.min(7, width / 18))).fillColor('#334155');
  doc.text(encoded.text, x, y + height + 1.5, { width, align: 'center', lineBreak: false });
  return y + height + 10;
}

function drawSingleLabel(doc, lbl, store, x, y, boxW, boxH) {
  const pad = Math.max(2.5, Math.min(5, boxW * 0.03));
  const innerW = Math.max(30, boxW - pad * 2);
  const compact = boxH < 90 || boxW < 125;

  const storeFontSize = compact ? 5.2 : 6.4;
  const priceFontSize = compact ? 7.2 : 9;
  const nameFontSize = compact ? 6.0 : 7.2;

  doc.font('Bold').fontSize(storeFontSize).fillColor('#475569');
  drawText(doc, (store.storeName || 'ERP-OTTS').slice(0, 20), x + pad, y + 1.5, {
    width: innerW * 0.48,
    align: 'left',
    lineBreak: false,
  });

  doc.font('Bold').fontSize(priceFontSize).fillColor('#0F2A1D');
  drawText(doc, lbl.priceFormatted, x + pad + innerW * 0.42, y + 0.5, {
    width: innerW * 0.58,
    align: 'right',
    lineBreak: false,
  });

  let curY = y + (compact ? 10 : 12.5);
  if (lbl.hasPromo && lbl.oldPriceFormatted) {
    doc.font('Regular').fontSize(compact ? 4.8 : 5.6).fillColor('#A63226');
    drawText(doc, `-${lbl.discountPercent}%  ${lbl.oldPriceFormatted}`, x + pad, curY - 1, {
      width: innerW,
      align: 'right',
      lineBreak: false,
    });
    curY += compact ? 6.5 : 8;
  }

  doc.font('Regular').fontSize(nameFontSize).fillColor('#0f172a');
  const maxChars = compact ? 22 : 30;
  drawText(doc, String(lbl.name || '').slice(0, maxChars), x + pad, curY, {
    width: innerW,
    align: hasArabic(lbl.name) ? 'right' : 'left',
    lineBreak: false,
  });
  curY += compact ? 9.5 : 12;

  const remainingH = Math.max(18, y + boxH - curY - 10);
  drawBarcodeAuto(doc, lbl.code, x + pad + 1, curY, innerW - 2, remainingH);
}

function renderLabels(doc, docModel, spec) {
  const labels = docModel.labels || [];
  if (docModel.paperSize !== 'a4') {
    labels.forEach((lbl, idx) => {
      if (idx > 0) doc.addPage({ size: [spec.width, spec.height], margin: 0 });
      drawSingleLabel(doc, lbl, docModel.store, 1.5, 1.5, spec.width - 3, spec.height - 3);
    });
    return;
  }

  // A4 3x8 sticker grid (24 labels per page)
  const cols = 3;
  const rows = 8;
  const perPage = cols * rows;
  const margin = spec.margin;
  const cellW = (spec.width - margin * 2) / cols;
  const cellH = (spec.height - margin * 2) / rows;

  labels.forEach((lbl, idx) => {
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage({ size: [spec.width, spec.height], margin });
    }
    const pos = idx % perPage;
    const c = pos % cols;
    const r = Math.floor(pos / cols);
    const x = margin + c * cellW + 3;
    const y = margin + r * cellH + 3;
    doc.save().lineWidth(0.35).strokeColor('#cbd5e1').roundedRect(x, y, cellW - 6, cellH - 6, 4).stroke().restore();
    drawSingleLabel(doc, lbl, docModel.store, x + 2, y + 2, cellW - 10, cellH - 10);
  });
}

function renderPromoPoster(doc, docModel, spec) {
  const { width, height } = spec;
  const isA5 = docModel.paperSize === 'a5';
  const s = isA5 ? 0.72 : 1;
  const p = docModel.poster;
  const tpl = docModel.template || 'otts';

  const themes = {
    otts: { bg: '#F7F5EF', band: '#0F2A1D', accent: '#B6E04A', accentText: '#0F2A1D', primary: '#1F5A3A', text: '#0B0F0D', muted: '#495950' },
    bold: { bg: '#FFFFFF', band: '#A63226', accent: '#E8C07A', accentText: '#0B0F0D', primary: '#A63226', text: '#0B0F0D', muted: '#475569' },
    minimal: { bg: '#FFFFFF', band: '#FFFFFF', accent: '#0F2A1D', accentText: '#FFFFFF', primary: '#0F2A1D', text: '#0B0F0D', muted: '#475569' },
  };
  const T = themes[tpl] || themes.otts;

  doc.save().rect(0, 0, width, height).fill(T.bg).restore();
  // Outer architectural border
  doc.save().lineWidth(tpl === 'minimal' ? 2 : 0).strokeColor('#0F2A1D').rect(18 * s, 18 * s, width - 36 * s, height - 36 * s).stroke().restore();

  // Top banner
  const bandH = 148 * s;
  if (tpl !== 'minimal') {
    doc.save().rect(0, 0, width, bandH).fill(T.band).restore();
    doc.save().rect(0, bandH - 8 * s, width, 8 * s).fill(T.accent).restore();
  } else {
    doc.save().rect(36 * s, bandH, width - 72 * s, 4 * s).fill(T.accent).restore();
  }

  doc.font('Bold').fontSize(15 * s).fillColor(tpl === 'minimal' ? T.primary : '#F7F5EF');
  drawText(doc, docModel.store.storeName || 'ERP-OTTS', 36 * s, 32 * s, { width: width - 72 * s, align: 'center' });

  doc.font('Bold').fontSize(30 * s).fillColor(tpl === 'minimal' ? T.primary : T.accent);
  drawText(doc, p.headline || 'عرض خاص لفترة محدودة', 36 * s, 66 * s, { width: width - 72 * s, align: 'center' });

  let y = bandH + 46 * s;

  // Discount badge
  if (p.discountPercent > 0) {
    const badgeW = 160 * s;
    const badgeH = 54 * s;
    const bx = (width - badgeW) / 2;
    doc.save().roundedRect(bx, y, badgeW, badgeH, 10 * s).fill(tpl === 'otts' ? '#0F2A1D' : T.primary).restore();
    doc.font('Bold').fontSize(26 * s).fillColor(tpl === 'otts' ? '#B6E04A' : '#FFFFFF');
    doc.text(`-${p.discountPercent}%`, bx, y + 12 * s, { width: badgeW, align: 'center', lineBreak: false });
    y += badgeH + 34 * s;
  }

  // Product Name
  doc.font('Bold').fontSize(32 * s).fillColor(T.text);
  y = drawWrappedText(doc, p.productName, 40 * s, y, width - 80 * s, 6 * s);
  if (p.category) {
    doc.font('Regular').fontSize(14 * s).fillColor(T.muted);
    drawText(doc, `${p.category} · ${p.unit}`, 40 * s, y + 4 * s, { width: width - 80 * s, align: 'center' });
    y += 30 * s;
  }

  // Price showcase panel
  const priceBoxY = Math.max(y + 24 * s, height * 0.45);
  const priceBoxH = 210 * s;
  doc.save().roundedRect(44 * s, priceBoxY, width - 88 * s, priceBoxH, 14 * s).fill('#FFFFFF').restore();
  doc.save().lineWidth(2).strokeColor(T.primary).roundedRect(44 * s, priceBoxY, width - 88 * s, priceBoxH, 14 * s).stroke().restore();

  if (p.oldPriceFormatted) {
    doc.font('Regular').fontSize(22 * s).fillColor('#94a3b8');
    drawText(doc, p.oldPriceFormatted, 60 * s, priceBoxY + 32 * s, { width: width - 120 * s, align: 'center' });
    const strikeY = priceBoxY + 47 * s;
    doc.save().lineWidth(2).strokeColor('#A63226').moveTo(width * 0.28, strikeY).lineTo(width * 0.72, strikeY).stroke().restore();
  }

  doc.font('Bold').fontSize(54 * s).fillColor(T.primary);
  drawText(doc, p.newPriceFormatted, 52 * s, priceBoxY + (p.oldPriceFormatted ? 80 * s : 62 * s), {
    width: width - 104 * s,
    align: 'center',
  });

  if (p.endsAt) {
    doc.font('Bold').fontSize(15 * s).fillColor('#A63226');
    drawText(doc, `العرض صالح حتى: ${p.endsAt}`, 60 * s, priceBoxY + 162 * s, {
      width: width - 120 * s,
      align: 'center',
    });
  }

  // Bottom Barcode & Store Contact
  if (p.barcode) {
    const bw = 200 * s;
    drawBarcodeAuto(doc, p.barcode, (width - bw) / 2, height - 125 * s, bw, 46 * s);
  }
  doc.font('Regular').fontSize(11 * s).fillColor(T.muted);
  const footerLine = [docModel.store.phone ? `Tel: ${docModel.store.phone}` : '', docModel.store.address || ''].filter(Boolean).join(' · ');
  if (footerLine) {
    drawText(doc, footerLine, 36 * s, height - 48 * s, { width: width - 72 * s, align: 'center' });
  }
}

function renderStockReport(doc, docModel, spec) {
  const { width, height, margin } = spec;
  const cw = width - margin * 2;
  const rep = docModel.report;
  let y = margin;

  y = renderStoreHeader(doc, docModel.store, margin, y, cw, false, {
    ...DEFAULT_RENDER_TPL,
    primaryColor: '#1F5A3A',
    accentColor: '#EFE8DA',
    borderColor: '#cbd5e1',
  }, rep.scopeLabel, {
    displayName: `${rep.summary.totalProducts} صنف`,
    createdAt: rep.generatedAt,
    showTaxFields: false,
  });

  // Summary bar
  doc.save().roundedRect(margin, y, cw, 34, 6).fill('#EFE8DA').restore();
  doc.font('Bold').fontSize(8.5).fillColor('#0F2A1D');
  const colW = cw / 4;
  drawText(doc, `الأصناف: ${rep.summary.totalProducts}`, margin + 8, y + 11, { width: colW - 12, align: 'center' });
  drawText(doc, `الوحدات: ${rep.summary.totalUnits}`, margin + colW, y + 11, { width: colW - 8, align: 'center' });
  drawText(doc, `قيمة التكلفة: ${rep.totalCostFormatted}`, margin + colW * 2, y + 11, { width: colW - 8, align: 'center' });
  drawText(doc, `قيمة البيع: ${rep.totalRetailFormatted}`, margin + colW * 3, y + 11, { width: colW - 8, align: 'center' });
  y += 46;

  const cols = [
    { key: 'name', label: 'المنتج', w: cw * 0.31, align: 'right' },
    { key: 'barcode', label: 'الباركود', w: cw * 0.16, align: 'left' },
    { key: 'location', label: 'الموقع', w: cw * 0.11, align: 'center' },
    { key: 'qty', label: 'الكمية', w: cw * 0.08, align: 'center' },
    { key: 'buy', label: 'التكلفة', w: cw * 0.11, align: 'right' },
    { key: 'sell', label: 'البيع', w: cw * 0.11, align: 'right' },
    { key: 'val', label: 'قيمة المخزون', w: cw * 0.12, align: 'right' },
  ];

  const drawHdr = () => {
    doc.save().rect(margin, y, cw, 20).fill('#0F2A1D').restore();
    doc.font('Bold').fontSize(7.5).fillColor('#F7F5EF');
    let cx = margin;
    for (const c of cols) {
      drawText(doc, c.label, cx + 3, y + 5, { width: c.w - 6, align: c.align, lineBreak: false });
      cx += c.w;
    }
    y += 22;
  };

  drawHdr();

  for (let i = 0; i < rep.items.length; i += 1) {
    const it = rep.items[i];
    if (y > height - margin - 26) {
      doc.addPage({ size: [width, height], margin });
      y = margin;
      drawHdr();
    }
    const rowH = 16;
    if (i % 2 === 1) {
      doc.save().rect(margin, y, cw, rowH).fill('#F7F5EF').restore();
    }
    doc.font('Regular').fontSize(7).fillColor(it.status === 'out' ? '#A63226' : '#0B0F0D');
    let cx = margin;
    const vals = [
      String(it.name || '').slice(0, 34),
      String(it.barcode || '—').slice(0, 16),
      String(it.location || '—').slice(0, 12),
      String(it.stock_quantity),
      it.buyFormatted,
      it.sellFormatted,
      it.costValueFormatted,
    ];
    cols.forEach((c, idx) => {
      drawText(doc, vals[idx], cx + 3, y + 4, { width: c.w - 6, align: c.align, lineBreak: false });
      cx += c.w;
    });
    y += rowH;
    doc.save().lineWidth(0.25).strokeColor('#cbd5e1').moveTo(margin, y).lineTo(margin + cw, y).stroke().restore();
  }
}

function renderTest(doc, docModel, spec) {
  const { width, margin, thermal } = spec;
  const contentWidth = width - margin * 2;
  const tst = docModel.test;
  let y = margin;

  y = renderStoreHeader(doc, docModel.store, margin, y, contentWidth, thermal);
  y = drawDivider(doc, margin, y, contentWidth, true);
  doc.font('Bold').fontSize(thermal ? 9 : 12).fillColor('#0f172a');
  y = drawWrappedText(doc, tst.messageEn, margin, y, contentWidth);
  y = drawWrappedText(doc, tst.messageAr, margin, y + 4, contentWidth);
  y = drawDivider(doc, margin, y + 4, contentWidth, false);
  for (const row of tst.sampleItems) {
    y = drawKeyValueRow(doc, `${row.name} x${row.qty}`, row.total, margin, y, contentWidth, false, thermal ? 8 : 9.5);
  }
  y = drawDivider(doc, margin, y + 2, contentWidth, true);
  y = drawKeyValueRow(doc, 'Total', tst.totalFormatted, margin, y, contentWidth, true, thermal ? 9.5 : 11);
  doc.font('Regular').fontSize(7.5).fillColor('#64748b');
  drawText(doc, tst.printedAt, margin, y + 6, { width: contentWidth, align: 'left' });
}

/**
 * Generates a standalone Chromium-free PDF Buffer for an invoice batch, labels, promo posters, stock reports, Z-report, or test page.
 */
function generatePdfBuffer(docModel) {
  return new Promise((resolve, reject) => {
    const baseSpec =
      docModel.kind === 'labels' && docModel.paperSize === 'custom'
        ? {
            width: Math.min(150, Math.max(20, Number(docModel.customWidthMm) || 50)) * MM_TO_PT,
            height: Math.min(150, Math.max(15, Number(docModel.customHeightMm) || 30)) * MM_TO_PT,
            margin: 4,
            label: true,
          }
        : PAPER_DIMENSIONS[docModel.paperSize] || PAPER_DIMENSIONS.thermal_80;
    const isLandscape = !baseSpec.thermal && !baseSpec.label && docModel.orientation === 'landscape';
    const baseW = isLandscape ? baseSpec.height : baseSpec.width;
    const baseH = baseSpec.label
      ? baseSpec.height
      : baseSpec.thermal
        ? estimateThermalHeight(docModel)
        : (isLandscape ? baseSpec.width : baseSpec.height);
    const marginsPt = resolveSpecMarginsPt(baseSpec, docModel.margins);
    const scaleFactor = resolveScaleFactor(docModel.scale);
    const spec = {
      ...baseSpec,
      width: baseW,
      height: baseH,
      margin: marginsPt.left,
      marginTop: marginsPt.top,
      marginRight: marginsPt.right,
      marginBottom: marginsPt.bottom,
      marginLeft: marginsPt.left,
      scaleFactor,
    };

    const doc = new PDFDocument({
      size: [spec.width, spec.height],
      margin: baseSpec.label || docModel.kind === 'promo_poster' ? 0 : spec.margin,
      info: {
        Title: docModel.title || 'ERP-OTTS Document',
        Creator: 'ERP-OTTS Standalone Print Engine',
      },
    });

    const regularFont = resolveFontPath('regular');
    const boldFont = resolveFontPath('bold');
    if (regularFont) doc.registerFont('Regular', regularFont);
    if (boldFont) doc.registerFont('Bold', boldFont);
    if (!regularFont) doc.registerFont('Regular', 'Helvetica');
    if (!boldFont) doc.registerFont('Bold', 'Helvetica-Bold');

    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    if (docModel.kind === 'invoices') {
      docModel.invoices.forEach((inv, idx) => {
        if (idx > 0) doc.addPage({ size: [spec.width, spec.height], margin: spec.margin });
        renderInvoice(doc, { ...inv, docLang: docModel.docLang }, docModel.store, spec, docModel.template);
      });
    } else if (docModel.kind === 'labels') {
      renderLabels(doc, docModel, spec);
    } else if (docModel.kind === 'promo_poster') {
      renderPromoPoster(doc, docModel, spec);
    } else if (docModel.kind === 'stock_report') {
      renderStockReport(doc, docModel, spec);
    } else if (docModel.kind === 'zreport') {
      renderZReport(doc, docModel, spec);
    } else if (docModel.kind === 'customer_statement' || docModel.kind === 'supplier_statement') {
      renderEntityStatement(doc, docModel, spec);
    } else if (docModel.kind === 'payment_receipt') {
      renderPaymentReceipt(doc, docModel, spec);
    } else {
      renderTest(doc, docModel, spec);
    }

    doc.end();
  });
}

async function savePdfToFile(docModel, outputDir, filename) {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  const buffer = await generatePdfBuffer(docModel);
  const safeName = String(filename || `print-${Date.now()}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = path.join(outputDir, safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`);
  fs.writeFileSync(filePath, buffer);
  return { filePath, size: buffer.length };
}

module.exports = {
  generatePdfBuffer,
  savePdfToFile,
};
