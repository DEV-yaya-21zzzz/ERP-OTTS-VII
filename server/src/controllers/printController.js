const fs = require('fs');
const path = require('path');
const db = require('../db');
const {
  buildCustomDocumentModel,
  buildCustomerStatementDocument,
  buildSupplierStatementDocument,
  buildPaymentReceiptDocument,
  buildInvoicesDocument,
  buildLabelsDocument,
  buildTestDocument,
  buildZReportDocument,
} = require('../print/documentBuilder');
const { generatePdfBuffer } = require('../print/pdfEngine');
const { listPrinters } = require('../print/windowsSpooler');
const {
  PRINTS_DIR,
  clearCompletedJobs,
  enqueueAndProcess,
  getPrintSettings,
  listJobs,
  normalizePaperSize,
  retryJob,
  updatePrintSettings,
} = require('../print/queue');
const {
  buildSafeFilename,
  previewCustomDocumentSaveTarget,
  previewInvoiceSaveTarget,
  resolveCustomDocumentSaveTarget,
  resolveInvoiceSaveTarget,
  writeBufferSafelyExclusive,
} = require('../utils/invoiceNaming');

exports.getPrinters = async (req, res) => {
  try {
    const printers = await listPrinters();
    res.json({ printers, platform: process.platform });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getSettings = (req, res) => {
  try {
    res.json(getPrintSettings());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.saveSettings = (req, res) => {
  try {
    const saved = updatePrintSettings(req.body || {});
    res.json(saved);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.getJobs = (req, res) => {
  try {
    res.json(listJobs(req.query.limit));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.retryJob = async (req, res) => {
  try {
    const job = await retryJob(req.params.id);
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.clearJobs = (req, res) => {
  try {
    res.json(clearCompletedJobs());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.downloadJobFile = (req, res) => {
  try {
    const jobs = listJobs(200);
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job || !job.output_path) {
      return res.status(404).json({ error: 'PDF output not found for this job' });
    }
    const resolved = path.resolve(job.output_path);
    const baseDir = path.resolve(PRINTS_DIR);
    const rel = path.relative(baseDir, resolved);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: 'PDF file no longer exists' });
    }
    const safeName = path.basename(resolved).replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    fs.createReadStream(resolved).pipe(res);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.printInvoice = async (req, res) => {
  try {
    const {
      invoiceIds,
      paperSize,
      engine,
      printerName,
      networkHost,
      networkPort,
      copies,
      openDrawer,
      orientation,
      margins,
      scale,
      lang,
      templateId,
      title,
    } = req.body || {};

    if (!Array.isArray(invoiceIds) || invoiceIds.length === 0) {
      return res.status(400).json({ error: 'invoiceIds array is required' });
    }

    const job = await enqueueAndProcess({
      jobType: invoiceIds.length > 1 ? 'batch_invoices' : 'invoice',
      targetId: invoiceIds[0],
      title: title || (invoiceIds.length > 1 ? `Batch (${invoiceIds.length} invoices)` : `Invoice ${invoiceIds[0]}`),
      paperSize,
      engine,
      printerName,
      networkHost,
      networkPort,
      copies,
      openDrawer,
      payload: {
        invoiceIds,
        paperSize,
        printerName,
        networkHost,
        networkPort,
        orientation,
        margins,
        scale,
        lang,
        templateId,
        title,
      },
    });

    if (job.status === 'failed') {
      return res.status(500).json({ error: job.error || 'Print job failed', job });
    }
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.printCustomDocument = async (req, res) => {
  try {
    const {
      documentId,
      paperSize,
      engine,
      printerName,
      networkHost,
      networkPort,
      copies,
      openDrawer,
      orientation,
      margins,
      scale,
      lang,
      templateId,
      title,
    } = req.body || {};

    if (!documentId) {
      return res.status(400).json({ error: 'documentId is required' });
    }
    const row = db.prepare('SELECT id, doc_number, display_name FROM custom_documents WHERE id = ?').get(String(documentId));
    if (!row) return res.status(404).json({ error: 'الوثيقة غير موجودة' });

    const job = await enqueueAndProcess({
      jobType: 'custom_document',
      targetId: row.id,
      title: title || row.display_name || row.doc_number,
      paperSize: paperSize || 'a4',
      engine,
      printerName,
      networkHost,
      networkPort,
      copies,
      openDrawer: openDrawer ?? false,
      payload: {
        documentId: row.id,
        paperSize: paperSize || 'a4',
        printerName,
        networkHost,
        networkPort,
        orientation,
        margins,
        scale,
        lang,
        templateId,
        title: title || row.display_name || row.doc_number,
      },
    });

    if (job.status === 'failed') {
      return res.status(500).json({ error: job.error || 'Print job failed', job });
    }
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.printZReport = async (req, res) => {
  try {
    const {
      date,
      paperSize,
      engine,
      printerName,
      networkHost,
      networkPort,
      copies,
    } = req.body || {};

    const targetDate = date || new Date().toISOString().slice(0, 10);
    const job = await enqueueAndProcess({
      jobType: 'zreport',
      targetId: targetDate,
      title: `Z-Report ${targetDate}`,
      paperSize,
      engine,
      printerName,
      networkHost,
      networkPort,
      copies,
      openDrawer: false,
      payload: {
        date: targetDate,
        paperSize,
        printerName,
        networkHost,
        networkPort,
      },
    });

    if (job.status === 'failed') {
      return res.status(500).json({ error: job.error || 'Z-Report print failed', job });
    }
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.printLabels = async (req, res) => {
  try {
    const {
      items,
      paperSize,
      widthMm,
      heightMm,
      engine,
      printerName,
      networkHost,
      networkPort,
      copies,
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items array is required' });
    }

    const settings = getPrintSettings();
    const targetPaper = paperSize || 'label_58x40';
    const effectiveEngine =
      engine ||
      (settings.engine === 'pdf'
        ? (targetPaper === 'a4' ? 'windows_gdi' : 'escpos_win')
        : settings.engine);

    const totalCount = items.reduce((s, it) => s + Math.max(1, Math.min(200, Math.round(Number(it.quantity) || 1))), 0);
    const job = await enqueueAndProcess({
      jobType: 'labels',
      targetId: `labels-${totalCount}`,
      title: `Barcode Labels (${totalCount})`,
      paperSize: targetPaper,
      engine: effectiveEngine,
      printerName,
      networkHost,
      networkPort,
      copies: copies || 1,
      openDrawer: false,
      payload: {
        items,
        paperSize: targetPaper,
        widthMm,
        heightMm,
        printerName,
        networkHost,
        networkPort,
      },
    });

    if (job.status === 'failed') {
      return res.status(500).json({ error: job.error || 'Label print failed', job });
    }
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.printTest = async (req, res) => {
  try {
    const { paperSize, engine, printerName, networkHost, networkPort, openDrawer } = req.body || {};
    const job = await enqueueAndProcess({
      jobType: 'test',
      targetId: 'test',
      title: 'Test Print',
      paperSize,
      engine,
      printerName,
      networkHost,
      networkPort,
      copies: 1,
      openDrawer,
      payload: {
        paperSize,
        printerName,
        networkHost,
        networkPort,
      },
    });

    if (job.status === 'failed') {
      return res.status(500).json({ error: job.error || 'Test print failed', job });
    }
    res.json(job);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

function parseJsonQueryParam(val) {
  if (!val) return null;
  try {
    return JSON.parse(String(val));
  } catch {
    return null;
  }
}

exports.invoicePdf = async (req, res) => {
  try {
    const paperSize = normalizePaperSize(req.query.paper || getPrintSettings().paper_size || 'thermal_80');
    const ids = req.query.ids
      ? String(req.query.ids).split(',').map((s) => s.trim()).filter(Boolean)
      : [req.params.id];

    const docModel = buildInvoicesDocument(ids, {
      paperSize,
      lang: req.query.lang,
      orientation: req.query.orientation,
      margins: parseJsonQueryParam(req.query.margins),
      scale: parseJsonQueryParam(req.query.scale),
      templateId: req.query.templateId,
    });
    const buffer = await generatePdfBuffer(docModel);
    const stem = ids.length === 1
      ? (docModel.invoices[0].displayName || docModel.invoices[0].invoiceNumber)
      : (req.query.reportLabel || `Report ${new Date().toISOString().slice(0, 10)}`);
    const filename = buildSafeFilename(stem, '.pdf');
    const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.customDocPdf = async (req, res) => {
  try {
    const docModel = buildCustomDocumentModel(req.params.id, {
      paperSize: req.query.paper ? normalizePaperSize(req.query.paper) : undefined,
      lang: req.query.lang,
      orientation: req.query.orientation,
      margins: parseJsonQueryParam(req.query.margins),
      scale: parseJsonQueryParam(req.query.scale),
      templateId: req.query.templateId,
    });
    const buffer = await generatePdfBuffer(docModel);
    const stem = docModel.invoices[0].displayName || docModel.invoices[0].invoiceNumber;
    const filename = buildSafeFilename(stem, '.pdf');
    const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.customerStatementPdf = async (req, res) => {
  try {
    const paperSize = req.query.paper || 'a4';
    const docModel = buildCustomerStatementDocument(req.params.id, {
      paperSize,
      from: String(req.query.from || '').trim(),
      to: String(req.query.to || '').trim(),
    });
    const buffer = await generatePdfBuffer(docModel);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="customer-statement-${buildSafeFilename(req.params.id, '.pdf')}"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.supplierStatementPdf = async (req, res) => {
  try {
    const paperSize = req.query.paper || 'a4';
    const docModel = buildSupplierStatementDocument(req.params.id, {
      paperSize,
      from: String(req.query.from || '').trim(),
      to: String(req.query.to || '').trim(),
    });
    const buffer = await generatePdfBuffer(docModel);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="supplier-statement-${buildSafeFilename(req.params.id, '.pdf')}"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.paymentReceiptPdf = async (req, res) => {
  try {
    const entityType = req.params.entityType === 'supplier' ? 'supplier' : req.params.entityType === 'customer' ? 'customer' : null;
    if (!entityType) return res.status(400).json({ error: 'نوع الوصل غير صالح' });
    const paperSize = req.query.paper === 'a4' ? 'a4' : 'thermal_80';
    const docModel = buildPaymentReceiptDocument(entityType, req.params.paymentId, { paperSize });
    const buffer = await generatePdfBuffer(docModel);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${buildSafeFilename(docModel.receipt.receiptNumber || req.params.paymentId, '.pdf')}"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.labelsPdf = async (req, res) => {
  try {
    const rawItems = String(req.query.items || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((pair) => {
        const [product_id, qtyStr] = pair.split(':');
        return { product_id, quantity: Number(qtyStr) || 1 };
      });
    const allowedPapers = ['label_40x30', 'label_50x30', 'label_58x30', 'label_58x40', 'custom', 'a4'];
    const paperSize = allowedPapers.includes(req.query.paper) ? req.query.paper : 'label_58x30';
    const docModel = buildLabelsDocument(rawItems, {
      paperSize,
      widthMm: Number(req.query.w) || undefined,
      heightMm: Number(req.query.h) || undefined,
    });
    const buffer = await generatePdfBuffer(docModel);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="barcode-labels-${paperSize}.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.promoPosterPdf = async (req, res) => {
  try {
    const { buildPromoPosterDocument } = require('../print/documentBuilder');
    const productId = String(req.query.productId || '').trim();
    if (!productId) return res.status(400).json({ error: 'productId is required' });
    const paperSize = req.query.paper === 'a5' ? 'a5' : 'a4';
    const template = ['otts', 'bold', 'minimal'].includes(req.query.template) ? req.query.template : 'otts';
    const docModel = buildPromoPosterDocument(productId, {
      paperSize,
      template,
      headline: req.query.headline,
      promoPrice: req.query.promoPrice ? Number(req.query.promoPrice) : undefined,
      oldPrice: req.query.oldPrice ? Number(req.query.oldPrice) : undefined,
      endsAt: req.query.endsAt,
    });
    const buffer = await generatePdfBuffer(docModel);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="promo-poster-${paperSize}.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.stockReportPdf = async (req, res) => {
  try {
    const { buildStockReportDocument } = require('../print/documentBuilder');
    const scope = ['all', 'low', 'out'].includes(req.query.scope) ? req.query.scope : 'all';
    const docModel = buildStockReportDocument(scope);
    const buffer = await generatePdfBuffer(docModel);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="stock-report-${scope}.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.previewSavePath = (req, res) => {
  try {
    const ids = String(req.query.ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const ext = req.query.ext === '.png' || req.query.format === 'png' ? '.png' : '.pdf';
    const reportLabel = String(req.query.reportLabel || '').trim();
    const folderOverride = req.query.folder !== undefined ? String(req.query.folder) : null;

    let invoices = [];
    if (ids.length > 0) {
      const ph = ids.map(() => '?').join(',');
      const rows = db.prepare(`SELECT * FROM invoices WHERE id IN (${ph})`).all(...ids);
      const map = new Map(rows.map((r) => [r.id, r]));
      invoices = ids.map((id) => map.get(id)).filter(Boolean);
    }

    const preview = previewInvoiceSaveTarget(db, invoices, { ext, reportLabel, folderOverride });
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.previewCustomSavePath = (req, res) => {
  try {
    const id = String(req.query.id || '').trim();
    const ext = req.query.ext === '.png' || req.query.format === 'png' ? '.png' : '.pdf';
    const folderOverride = req.query.folder !== undefined ? String(req.query.folder) : null;
    const row = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'الوثيقة غير موجودة' });
    res.json(previewCustomDocumentSaveTarget(db, row, { ext, folderOverride }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

function decodePngPayload(pngBase64) {
  const cleanB64 = String(pngBase64 || '').replace(/^data:image\/png;base64,/, '').trim();
  if (!cleanB64) {
    throw new Error('PNG image payload is missing');
  }
  const buf = Buffer.from(cleanB64, 'base64');
  if (
    buf.length < 8 ||
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47
  ) {
    throw new Error('Invalid PNG image payload');
  }
  return buf;
}

exports.exportDocument = async (req, res) => {
  try {
    const {
      invoiceIds = [],
      format = 'pdf',
      pngBase64 = '',
      paperSize,
      lang,
      orientation,
      margins,
      scale,
      templateId,
      reportLabel = '',
      folderOverride = null,
    } = req.body || {};

    if (!Array.isArray(invoiceIds) || invoiceIds.length === 0) {
      return res.status(400).json({ error: 'invoiceIds array is required' });
    }
    const cleanFormat = format === 'png' ? 'png' : 'pdf';
    const ext = cleanFormat === 'png' ? '.png' : '.pdf';

    const ph = invoiceIds.map(() => '?').join(',');
    const rows = db.prepare(`SELECT * FROM invoices WHERE id IN (${ph})`).all(...invoiceIds);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const orderedInvoices = invoiceIds.map((id) => byId.get(id)).filter(Boolean);
    if (orderedInvoices.length === 0) {
      return res.status(404).json({ error: 'Invoices not found' });
    }

    const target = resolveInvoiceSaveTarget(db, orderedInvoices, {
      ext,
      reportLabel,
      folderOverride,
    });

    if (target.exists) {
      return res.status(409).json({
        ok: false,
        code: 'FILE_EXISTS',
        error: `الملف "${target.fileName}" موجود مسبقاً في المجلد، ولن يتم الكتابة فوقه.`,
        fileName: target.fileName,
        filePath: target.filePath,
        folderPath: target.targetDir,
      });
    }

    let outputBuffer;
    if (cleanFormat === 'pdf') {
      const normalizedPaper = normalizePaperSize(paperSize || getPrintSettings().paper_size || 'thermal_80');
      const docModel = buildInvoicesDocument(invoiceIds, {
        paperSize: normalizedPaper,
        lang,
        orientation,
        margins,
        scale,
        templateId,
        title: orderedInvoices.length === 1
          ? (orderedInvoices[0].display_name || orderedInvoices[0].invoice_number)
          : (reportLabel || `Report (${orderedInvoices.length})`),
      });
      outputBuffer = await generatePdfBuffer(docModel);
    } else {
      outputBuffer = decodePngPayload(pngBase64);
    }

    writeBufferSafelyExclusive(target.filePath, outputBuffer);

    res.json({
      ok: true,
      format: cleanFormat,
      fileName: target.fileName,
      filePath: target.filePath,
      folderPath: target.targetDir,
      rootPath: target.rootPath,
      defaultPath: target.defaultPath,
      usedFallback: target.usedFallback,
      fallbackReason: target.fallbackReason,
    });
  } catch (err) {
    if (err?.code === 'FILE_EXISTS') {
      return res.status(409).json({
        ok: false,
        code: 'FILE_EXISTS',
        error: err.message,
      });
    }
    res.status(400).json({ error: err.message });
  }
};

exports.exportCustomDocument = async (req, res) => {
  try {
    const {
      documentId,
      format = 'pdf',
      pngBase64 = '',
      paperSize,
      lang,
      orientation,
      margins,
      scale,
      templateId,
      folderOverride = null,
    } = req.body || {};

    if (!documentId) return res.status(400).json({ error: 'documentId is required' });
    const docRow = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(String(documentId));
    if (!docRow) return res.status(404).json({ error: 'الوثيقة غير موجودة' });

    const cleanFormat = format === 'png' ? 'png' : 'pdf';
    const ext = cleanFormat === 'png' ? '.png' : '.pdf';
    const target = resolveCustomDocumentSaveTarget(db, docRow, { ext, folderOverride });

    if (target.exists) {
      return res.status(409).json({
        ok: false,
        code: 'FILE_EXISTS',
        error: `الملف "${target.fileName}" موجود مسبقاً في المجلد، ولن يتم الكتابة فوقه.`,
        fileName: target.fileName,
        filePath: target.filePath,
        folderPath: target.targetDir,
      });
    }

    let outputBuffer;
    if (cleanFormat === 'pdf') {
      const docModel = buildCustomDocumentModel(docRow.id, {
        paperSize: paperSize ? normalizePaperSize(paperSize) : undefined,
        lang,
        orientation,
        margins,
        scale,
        templateId,
      });
      outputBuffer = await generatePdfBuffer(docModel);
    } else {
      outputBuffer = decodePngPayload(pngBase64);
    }

    writeBufferSafelyExclusive(target.filePath, outputBuffer);

    res.json({
      ok: true,
      format: cleanFormat,
      fileName: target.fileName,
      filePath: target.filePath,
      folderPath: target.targetDir,
      rootPath: target.rootPath,
      defaultPath: target.defaultPath,
      usedFallback: target.usedFallback,
      fallbackReason: target.fallbackReason,
    });
  } catch (err) {
    if (err?.code === 'FILE_EXISTS') {
      return res.status(409).json({ ok: false, code: 'FILE_EXISTS', error: err.message });
    }
    res.status(400).json({ error: err.message });
  }
};

exports.zreportPdf = async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const paperSize = req.query.paper || getPrintSettings().paper_size || 'thermal_80';
    const docModel = buildZReportDocument(date, { paperSize });
    const buffer = await generatePdfBuffer(docModel);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="zreport-${date}.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};
