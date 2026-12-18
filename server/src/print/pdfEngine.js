const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { hasArabic, resolveFontPath, shapeVisualLine, wrapAndShapeLines } = require('./arabicText');

const PAPER_DIMENSIONS = {
  thermal_80: { width: 226.77, margin: 10, thermal: true },
  thermal_58: { width: 164.41, margin: 8, thermal: true },
  a4: { width: 595.28, height: 841.89, margin: 32, thermal: false },
};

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
  if (docModel.kind === 'zreport') return 430;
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
  const { width, margin, thermal } = spec;
  const contentWidth = width - margin * 2;
  let y = margin;

  y = renderStoreHeader(doc, store, margin, y, contentWidth, thermal);

  doc.font('Bold').fontSize(thermal ? 8.5 : 11).fillColor('#0f172a');
  drawText(doc, inv.invoiceNumber, margin, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 2;

  doc.font('Regular').fontSize(thermal ? 7 : 8.5).fillColor('#475569');
  drawText(doc, `${inv.createdAt} · ${inv.typeLabel}`, margin, y, { width: contentWidth, align: 'left' });
  y += doc.currentLineHeight() + 4;

  y = drawDivider(doc, margin, y, contentWidth, true);

  if (inv.isOrder && inv.customer) {
    doc.font('Bold').fontSize(thermal ? 7.5 : 9).fillColor('#0f172a');
    y = drawWrappedText(doc, `Customer: ${inv.customer.name}`, margin, y, contentWidth);
    doc.font('Regular').fontSize(thermal ? 7 : 8.5).fillColor('#334155');
    if (inv.customer.phone) {
      y = drawWrappedText(doc, `Phone: ${inv.customer.phone}`, margin, y, contentWidth);
    }
    if (inv.customer.address) {
      y = drawWrappedText(doc, `To: ${inv.customer.address}`, margin, y, contentWidth);
    }
    if (inv.customer.company) {
      y = drawWrappedText(
        doc,
        `Delivery: ${inv.customer.company}${inv.customer.trackingNumber ? ` (${inv.customer.trackingNumber})` : ''}`,
        margin,
        y,
        contentWidth
      );
    }
    y = drawDivider(doc, margin, y + 2, contentWidth, false);
  }

  const colQty = thermal ? 26 : 44;
  const colTotal = thermal ? 56 : 90;
  const colName = contentWidth - colQty - colTotal - 8;
  const headerSize = thermal ? 7 : 8.5;

  doc.font('Bold').fontSize(headerSize).fillColor('#475569');
  doc.text('Item', margin, y, { width: colName });
  doc.text('Qty', margin + colName + 4, y, { width: colQty, align: 'right' });
  doc.text('Total', margin + colName + colQty + 8, y, { width: colTotal, align: 'right' });
  y += doc.currentLineHeight() + 3;
  y = drawDivider(doc, margin, y, contentWidth, false);

  const rowSize = thermal ? 7.5 : 9;
  for (const item of inv.items) {
    if (!thermal && y > spec.height - 130) {
      doc.addPage();
      y = margin;
    }

    doc.font('Regular').fontSize(rowSize).fillColor('#0f172a');
    const nameLines = wrapAndShapeLines(doc, item.name, colName);
    let lineY = y;
    for (const line of nameLines) {
      doc.text(line, margin, lineY, {
        width: colName,
        align: hasArabic(item.name) ? 'right' : 'left',
      });
      lineY += doc.currentLineHeight() + 1;
    }
    doc.text(String(item.quantity), margin + colName + 4, y, { width: colQty, align: 'right' });
    doc.font('Bold').text(item.lineTotalFormatted, margin + colName + colQty + 8, y, {
      width: colTotal,
      align: 'right',
    });

    y = Math.max(lineY, y + doc.currentLineHeight() + 3) + 2;
  }

  y = drawDivider(doc, margin, y + 2, contentWidth, false);

  const summarySize = thermal ? 8 : 9.5;
  y = drawKeyValueRow(doc, 'Goods total', inv.totals.goodsTotalFormatted, margin, y, contentWidth, false, summarySize);
  if (inv.totals.discount > 0) {
    y = drawKeyValueRow(doc, 'Discount', `-${inv.totals.discountFormatted}`, margin, y, contentWidth, false, summarySize);
  }
  if (inv.totals.taxAmount > 0) {
    y = drawKeyValueRow(doc, `TVA (${inv.totals.taxRate}%)`, inv.totals.taxAmountFormatted, margin, y, contentWidth, false, summarySize);
  }
  if (inv.isOrder && inv.totals.deliveryFee > 0) {
    y = drawKeyValueRow(doc, 'Delivery fee', inv.totals.deliveryFeeFormatted, margin, y, contentWidth, false, summarySize);
  }

  y = drawDivider(doc, margin, y + 1, contentWidth, true);
  y = drawKeyValueRow(
    doc,
    'Grand Total',
    inv.totals.grandTotalFormatted,
    margin,
    y,
    contentWidth,
    true,
    thermal ? 9.5 : 12
  );

  if (inv.totals.amountReceived != null) {
    y = drawKeyValueRow(doc, 'Paid', inv.totals.amountReceivedFormatted, margin, y + 2, contentWidth, false, summarySize);
  }
  if (inv.totals.changeDue != null && inv.totals.changeDue > 0) {
    y = drawKeyValueRow(doc, 'Change', inv.totals.changeDueFormatted, margin, y, contentWidth, false, summarySize);
  }

  y = drawDivider(doc, margin, y + 6, contentWidth, false);
  doc.font('Regular').fontSize(thermal ? 7 : 8.5).fillColor('#64748b');
  const footerText = store.receiptFooter
    ? `${store.receiptFooter} — ${store.storeName || 'ERP-OTTS'}`
    : `Thank you — ${store.storeName || 'ERP-OTTS'}`;
  drawWrappedText(doc, footerText, margin, y, contentWidth);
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
  y = drawKeyValueRow(doc, 'Delivery fees', zr.deliveryFormatted, margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Cost of goods', zr.buyFormatted, margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Gross profit', zr.profitFormatted, margin, y, contentWidth, true, sz);

  y = drawDivider(doc, margin, y + 2, contentWidth, true);
  y = drawKeyValueRow(doc, 'Cash invoices', String(zr.cashInvoices), margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Cash received', zr.cashReceivedFormatted, margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Change given', zr.cashChangeFormatted, margin, y, contentWidth, false, sz);
  y = drawKeyValueRow(doc, 'Cash in drawer', zr.cashDrawerFormatted, margin, y, contentWidth, true, thermal ? 9 : 11);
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
    const height = baseSpec.thermal ? estimateThermalHeight(docModel) : baseSpec.height;
    const spec = { ...baseSpec, height };

    const doc = new PDFDocument({
      size: [spec.width, spec.height],
      margin: spec.margin,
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
        renderInvoice(doc, inv, docModel.store, spec);
      });
    } else if (docModel.kind === 'zreport') {
      renderZReport(doc, docModel, spec);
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
