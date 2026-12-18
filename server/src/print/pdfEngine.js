const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { hasArabic, resolveFontPath, shapeVisualLine, wrapAndShapeLines } = require('./arabicText');
const { encodeCode128B } = require('./barcode128');

const MM_TO_PT = 72 / 25.4;

const PAPER_DIMENSIONS = {
  thermal_80: { width: 226.77, margin: 8.5, defaultMarginMm: 3, thermal: true },
  thermal_58: { width: 164.41, margin: 8.5, defaultMarginMm: 3, thermal: true },
  label_58x30: { width: 164.41, height: 85.04, margin: 6, label: true },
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
  drawText(doc, label, x, y, { width: width * 0.55, align: hasArabic(label) ? 'right' : 'left' });
  drawText(doc, value, x + width * 0.45, y, { width: width * 0.55, align: 'right' });
  return y + doc.currentLineHeight() + 3;
}

function estimateThermalHeight(docModel) {
  if (docModel.kind === 'zreport') return 520;
  if (docModel.kind === 'customer_statement') return 560;
  if (docModel.kind === 'test') return 290;
  const totalItems = docModel.invoices.reduce((sum, inv) => sum + inv.items.length, 0);
  const orderBlocks = docModel.invoices.filter((inv) => inv.isOrder).length;
  return Math.max(300, 190 + docModel.invoices.length * 140 + totalItems * 24 + orderBlocks * 65);
}

function renderStoreHeader(doc, store, x, y, contentWidth, thermal) {
  let cursorY = y;
  const logoBuf = decodeDataUrl(store.storeLogo);
  if (logoBuf) {
    try {
      const logoSize = thermal ? 34 : 46;
      doc.image(logoBuf, x, cursorY, { fit: [logoSize, logoSize] });
      cursorY += logoSize + 4;
    } catch {
      /* ignore invalid logo buffer */
    }
  }

  doc.font('Bold').fontSize(thermal ? 11 : 16).fillColor('#0f172a');
  cursorY = drawWrappedText(doc, store.storeName || 'ERP-OTTS', x, cursorY, contentWidth);

  doc.font('Regular').fontSize(thermal ? 7.5 : 9).fillColor('#475569');
  if (!thermal && store.legalForm) {
    cursorY = drawWrappedText(doc, store.legalForm + (store.capitalSocial ? ` · Cap: ${store.capitalSocial}` : ''), x, cursorY, contentWidth);
  }
  const fullAddress = [store.address, store.commune, store.wilaya].filter(Boolean).join('، ');
  if (fullAddress) {
    cursorY = drawWrappedText(doc, fullAddress, x, cursorY, contentWidth);
  }
  if (store.phone) {
    cursorY = drawWrappedText(doc, `Tel: ${store.phone}`, x, cursorY, contentWidth);
  }
  if (!thermal && store.email) {
    cursorY = drawWrappedText(doc, store.email, x, cursorY, contentWidth);
  }
  if (!thermal && store.website) {
    cursorY = drawWrappedText(doc, store.website, x, cursorY, contentWidth);
  }
  if (!thermal && store.rc) {
    cursorY = drawWrappedText(doc, `RC: ${store.rc}`, x, cursorY, contentWidth);
  }
  if (!thermal && store.taxId) {
    cursorY = drawWrappedText(doc, `NIF: ${store.taxId}`, x, cursorY, contentWidth);
  }
  if (!thermal && store.nis) {
    cursorY = drawWrappedText(doc, `NIS: ${store.nis}`, x, cursorY, contentWidth);
  }
  if (!thermal && store.ai) {
    cursorY = drawWrappedText(doc, `AI: ${store.ai}`, x, cursorY, contentWidth);
  }
  return cursorY + 4;
}

function renderInvoice(doc, inv, store, spec) {
  const { width, thermal } = spec;
  const mTop = spec.marginTop ?? spec.margin;
  const mRight = spec.marginRight ?? spec.margin;
  const mLeft = spec.marginLeft ?? spec.margin;
  const mBottom = spec.marginBottom ?? spec.margin;
  const isCompact = !thermal && width < 380;
  const contentWidth = Math.max(80, width - mLeft - mRight);
  const scaleFactor = spec.scaleFactor || 1;
  let y = mTop;

  doc.save();
  if (scaleFactor !== 1) {
    doc.translate(mLeft, mTop);
    doc.scale(scaleFactor);
    doc.translate(-mLeft, -mTop);
  }

  y = renderStoreHeader(doc, store, mLeft, y, contentWidth, thermal);

  const lang = inv.docLang || 'ar';
  const showFr = !thermal && (lang === 'fr' || lang === 'bilingual');
  const showAr = !thermal && (lang === 'ar' || lang === 'bilingual');

  if (!thermal) {
    const titleStr = lang === 'fr' ? (inv.isReturn ? 'AVOIR / RETOUR' : 'FACTURE') : lang === 'bilingual' ? (inv.isReturn ? 'AVOIR · إشعار مرتجع' : 'FACTURE · فاتورة') : (inv.isReturn ? 'إشعار مرتجع' : 'فاتورة');
    doc.font('Bold').fontSize(isCompact ? 11 : 14).fillColor('#0066cc');
    drawText(doc, titleStr, mLeft, y, { width: contentWidth, align: 'right' });
    y += doc.currentLineHeight() + 2;
  }

  doc.font('Bold').fontSize(thermal ? 8.5 : isCompact ? 9.5 : 11).fillColor('#0f172a');
  drawText(doc, inv.displayName || inv.invoiceNumber, mLeft, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 2;

  doc.font('Regular').fontSize(thermal ? 7 : isCompact ? 7.5 : 8.5).fillColor('#475569');
  drawText(doc, `${inv.createdAt} · ${inv.typeLabel}`, mLeft, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 4;

  y = drawDivider(doc, mLeft, y, contentWidth, true);

  if (inv.customer && inv.customer.name) {
    doc.font('Bold').fontSize(thermal ? 7.5 : isCompact ? 8 : 9).fillColor('#0f172a');
    y = drawWrappedText(doc, `${showFr ? 'Client: ' : 'الزبون: '}${inv.customer.name}`, mLeft, y, contentWidth);
    doc.font('Regular').fontSize(thermal ? 7 : isCompact ? 7.5 : 8.5).fillColor('#334155');
    if (inv.customer.phone) {
      y = drawWrappedText(doc, `Tel: ${inv.customer.phone}`, mLeft, y, contentWidth);
    }
    if (inv.customer.address) {
      y = drawWrappedText(doc, `Adresse: ${inv.customer.address}`, mLeft, y, contentWidth);
    }
    if (!thermal && (inv.customer.rc || inv.customer.nif || inv.customer.nis || inv.customer.ai)) {
      const ids = [
        inv.customer.rc ? `RC: ${inv.customer.rc}` : '',
        inv.customer.nif ? `NIF: ${inv.customer.nif}` : '',
        inv.customer.nis ? `NIS: ${inv.customer.nis}` : '',
        inv.customer.ai ? `AI: ${inv.customer.ai}` : '',
      ].filter(Boolean).join(' · ');
      y = drawWrappedText(doc, ids, mLeft, y, contentWidth);
    }
    if (inv.customer.company) {
      y = drawWrappedText(
        doc,
        `Delivery: ${inv.customer.company}${inv.customer.trackingNumber ? ` (${inv.customer.trackingNumber})` : ''}`,
        mLeft,
        y,
        contentWidth
      );
    }
    y = drawDivider(doc, mLeft, y + 2, contentWidth, false);
  }

  const colQty = thermal ? 24 : isCompact ? 28 : 44;
  const colTotal = thermal ? 52 : isCompact ? 62 : 90;
  const colName = Math.max(40, contentWidth - colQty - colTotal - 8);
  const headerSize = thermal ? 7 : isCompact ? 7.5 : 8.5;

  doc.font('Bold').fontSize(headerSize).fillColor('#475569');
  doc.text('Item', mLeft, y, { width: colName });
  doc.text('Qty', mLeft + colName + 4, y, { width: colQty, align: 'right' });
  doc.text('Total', mLeft + colName + colQty + 8, y, { width: colTotal, align: 'right' });
  y += doc.currentLineHeight() + 3;
  y = drawDivider(doc, mLeft, y, contentWidth, false);

  const rowSize = thermal ? 7.5 : isCompact ? 7.5 : 9;
  for (const item of inv.items) {
    if (!thermal && y > spec.height - mBottom - 100) {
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

    doc.font('Regular').fontSize(rowSize).fillColor('#0f172a');
    const nameLines = wrapAndShapeLines(doc, item.name, colName);
    let lineY = y;
    for (const line of nameLines) {
      doc.text(line, mLeft, lineY, {
        width: colName,
        align: hasArabic(item.name) ? 'right' : 'left',
      });
      lineY += doc.currentLineHeight() + 1;
    }
    doc.text(String(item.quantity), mLeft + colName + 4, y, { width: colQty, align: 'right' });
    doc.font('Bold').text(item.lineTotalFormatted, mLeft + colName + colQty + 8, y, {
      width: colTotal,
      align: 'right',
    });

    y = Math.max(lineY, y + doc.currentLineHeight() + 3) + 2;
  }

  y = drawDivider(doc, mLeft, y + 2, contentWidth, false);

  const summarySize = thermal ? 8 : isCompact ? 8 : 9.5;
  y = drawKeyValueRow(doc, 'Goods total', inv.totals.goodsTotalFormatted, mLeft, y, contentWidth, false, summarySize);
  if (inv.totals.discount > 0) {
    y = drawKeyValueRow(doc, 'Discount', `-${inv.totals.discountFormatted}`, mLeft, y, contentWidth, false, summarySize);
  }
  if (inv.totals.taxAmount > 0) {
    y = drawKeyValueRow(doc, `TVA (${inv.totals.taxRate}%)`, inv.totals.taxAmountFormatted, mLeft, y, contentWidth, false, summarySize);
  }
  if (inv.totals.timbreAmount > 0) {
    y = drawKeyValueRow(doc, 'Timbre Fiscal', inv.totals.timbreAmountFormatted, mLeft, y, contentWidth, false, summarySize);
  }
  if (inv.isOrder && inv.totals.deliveryFee > 0) {
    y = drawKeyValueRow(doc, 'Delivery fee', inv.totals.deliveryFeeFormatted, mLeft, y, contentWidth, false, summarySize);
  }

  y = drawDivider(doc, mLeft, y + 1, contentWidth, true);
  y = drawKeyValueRow(
    doc,
    inv.isReturn ? 'Credit Return Total' : 'Grand Total',
    inv.totals.grandTotalFormatted,
    mLeft,
    y,
    contentWidth,
    true,
    thermal ? 9.5 : isCompact ? 10 : 12
  );

  if (inv.totals.creditAmount > 0) {
    y = drawKeyValueRow(doc, 'Paid Now', inv.totals.paidAmountFormatted, mLeft, y + 2, contentWidth, false, summarySize);
    y = drawKeyValueRow(doc, 'Balance Credit', inv.totals.creditAmountFormatted, mLeft, y, contentWidth, true, summarySize);
  } else if (inv.totals.amountReceived != null) {
    y = drawKeyValueRow(doc, 'Paid', inv.totals.amountReceivedFormatted, mLeft, y + 2, contentWidth, false, summarySize);
  }
  if (inv.totals.changeDue != null && inv.totals.changeDue > 0) {
    y = drawKeyValueRow(doc, 'Change', inv.totals.changeDueFormatted, mLeft, y, contentWidth, false, summarySize);
  }

  if (!thermal && (inv.totals.amountInWordsFr || inv.totals.amountInWordsAr)) {
    y += 6;
    doc.font('Regular').fontSize(isCompact ? 7 : 8.5).fillColor('#334155');
    if (showFr && inv.totals.amountInWordsFr) {
      y = drawWrappedText(doc, `Arrêtée la présente facture à la somme de: ${inv.totals.amountInWordsFr}`, mLeft, y, contentWidth);
    }
    if (showAr && inv.totals.amountInWordsAr) {
      y = drawWrappedText(doc, `حُددت هذه الفاتورة بمبلغ قدره: ${inv.totals.amountInWordsAr}`, mLeft, y + 2, contentWidth);
    }
  }

  y = drawDivider(doc, mLeft, y + 6, contentWidth, false);
  doc.font('Regular').fontSize(thermal ? 7 : isCompact ? 7.5 : 8.5).fillColor('#64748b');
  const footerText = store.receiptFooter
    ? `${store.receiptFooter} — ${store.storeName || 'ERP-OTTS'}`
    : `Thank you — ${store.storeName || 'ERP-OTTS'}`;
  y = drawWrappedText(doc, footerText, mLeft, y, contentWidth);

  const metaParts = [`Ref: ${inv.invoiceNumber}`];
  if (inv.serialCode) metaParts.push(`SN: ${inv.serialCode}`);
  if (inv.integrityCode) metaParts.push(`HMAC: ${inv.integrityCode}`);
  doc.font('Regular').fontSize(thermal ? 6 : 6.5).fillColor('#94a3b8');
  drawWrappedText(doc, metaParts.join(' · '), mLeft, y + 2, contentWidth);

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

function renderCustomerStatement(doc, docModel, spec) {
  const { width, margin, thermal } = spec;
  const contentWidth = width - margin * 2;
  const st = docModel.statement;
  let y = margin;

  y = renderStoreHeader(doc, docModel.store, margin, y, contentWidth, thermal);
  doc.font('Bold').fontSize(thermal ? 9.5 : 13).fillColor('#0f172a');
  drawText(doc, 'Customer Statement', margin, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 4;
  doc.font('Bold').fontSize(10).fillColor('#0f172a');
  y = drawWrappedText(doc, st.customer.name, margin, y, contentWidth);
  doc.font('Regular').fontSize(8.5).fillColor('#475569');
  if (st.customer.phone) y = drawWrappedText(doc, `Tel: ${st.customer.phone}`, margin, y, contentWidth);
  if (st.customer.address) y = drawWrappedText(doc, st.customer.address, margin, y, contentWidth);
  if (st.customer.nif) y = drawWrappedText(doc, `NIF: ${st.customer.nif}`, margin, y, contentWidth);
  if (st.customer.rc) y = drawWrappedText(doc, `RC: ${st.customer.rc}`, margin, y, contentWidth);

  y = drawDivider(doc, margin, y + 4, contentWidth, true);
  y = drawKeyValueRow(doc, 'Total Credit', st.creditTotalFormatted, margin, y, contentWidth, false, 9.5);
  y = drawKeyValueRow(doc, 'Total Paid', st.paidTotalFormatted, margin, y, contentWidth, false, 9.5);
  y = drawKeyValueRow(doc, 'Balance Due', st.balanceDueFormatted, margin, y, contentWidth, true, 11);
  y = drawDivider(doc, margin, y + 4, contentWidth, false);

  doc.font('Bold').fontSize(9).fillColor('#0f172a');
  drawText(doc, 'Recent Credit / Invoices', margin, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 4;
  for (const inv of (st.invoices || []).slice(0, 20)) {
    if (y > spec.height - 90) { doc.addPage(); y = margin; }
    y = drawKeyValueRow(doc, `${inv.invoiceNumber} (${inv.date.slice(0, 10)})`, `${inv.totalFormatted} / Cr: ${inv.creditFormatted}`, margin, y, contentWidth, false, 8);
  }

  y = drawDivider(doc, margin, y + 4, contentWidth, false);
  doc.font('Bold').fontSize(9).fillColor('#0f172a');
  drawText(doc, 'Payments Received', margin, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 4;
  for (const pay of (st.payments || []).slice(0, 20)) {
    if (y > spec.height - 60) { doc.addPage(); y = margin; }
    y = drawKeyValueRow(doc, `${pay.date.slice(0, 10)} (${pay.method})`, pay.amountFormatted, margin, y, contentWidth, false, 8);
  }
}

function drawSingleLabel(doc, lbl, store, x, y, boxW, boxH) {
  const pad = 4;
  const innerW = boxW - pad * 2;
  doc.font('Bold').fontSize(6.5).fillColor('#475569');
  drawText(doc, (store.storeName || 'ERP-OTTS').slice(0, 24), x + pad, y + 2, { width: innerW * 0.55, align: 'left' });
  doc.font('Bold').fontSize(8.5).fillColor('#0f172a');
  drawText(doc, lbl.priceFormatted, x + pad + innerW * 0.45, y + 1, { width: innerW * 0.55, align: 'right' });

  doc.font('Regular').fontSize(7).fillColor('#0f172a');
  drawText(doc, (lbl.name || '').slice(0, 28), x + pad, y + 12, { width: innerW });

  const encoded = encodeCode128B(lbl.code);
  const barAreaW = innerW - 4;
  const modW = barAreaW / Math.max(1, encoded.totalModules);
  const barH = Math.max(18, boxH - 42);
  let bx = x + pad + 2;
  const by = y + 24;

  doc.save();
  encoded.widths.forEach((w, idx) => {
    const segW = w * modW;
    if (idx % 2 === 0) {
      doc.rect(bx, by, segW, barH).fill('#0f172a');
    }
    bx += segW;
  });
  doc.restore();

  doc.font('Regular').fontSize(6.5).fillColor('#334155');
  doc.text(encoded.text, x + pad, by + barH + 1, { width: innerW, align: 'center' });
}

function renderLabels(doc, docModel, spec) {
  const labels = docModel.labels || [];
  if (docModel.paperSize === 'label_58x30') {
    labels.forEach((lbl, idx) => {
      if (idx > 0) doc.addPage({ size: [spec.width, spec.height], margin: 0 });
      drawSingleLabel(doc, lbl, docModel.store, 2, 2, spec.width - 4, spec.height - 4);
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
    doc.save().lineWidth(0.3).strokeColor('#cbd5e1').roundedRect(x, y, cellW - 6, cellH - 6, 4).stroke().restore();
    drawSingleLabel(doc, lbl, docModel.store, x + 2, y + 2, cellW - 10, cellH - 10);
  });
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
 * Generates a standalone Chromium-free PDF Buffer for an invoice batch, Z-report, or test page.
 */
function generatePdfBuffer(docModel) {
  return new Promise((resolve, reject) => {
    const baseSpec = PAPER_DIMENSIONS[docModel.paperSize] || PAPER_DIMENSIONS.thermal_80;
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
      margin: baseSpec.label ? 0 : spec.margin,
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
        renderInvoice(doc, { ...inv, docLang: docModel.docLang }, docModel.store, spec);
      });
    } else if (docModel.kind === 'labels') {
      renderLabels(doc, docModel, spec);
    } else if (docModel.kind === 'zreport') {
      renderZReport(doc, docModel, spec);
    } else if (docModel.kind === 'customer_statement') {
      renderCustomerStatement(doc, docModel, spec);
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
