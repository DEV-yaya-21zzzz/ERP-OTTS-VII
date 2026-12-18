const fs = require('fs');
const path = require('path');
const db = require('../db');
const {
  buildCustomerStatementDocument,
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
  previewInvoiceSaveTarget,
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

exports.invoicePdf = async (req, res) => {
  try {
    const paperSize = normalizePaperSize(req.query.paper || getPrintSettings().paper_size || 'thermal_80');
    const ids = req.query.ids
      ? String(req.query.ids).split(',').map((s) => s.trim()).filter(Boolean)
      : [req.params.id];

    let margins = null;
    if (req.query.margins) {
      try {
        margins = JSON.parse(String(req.query.margins));
      } catch {
        margins = null;
      }
    }
    let scale = null;
    if (req.query.scale) {
      try {
        scale = JSON.parse(String(req.query.scale));
      } catch {
        scale = null;
      }
    }

    const docModel = buildInvoicesDocument(ids, {
      paperSize,
      lang: req.query.lang,
      orientation: req.query.orientation,
      margins,
      scale,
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

exports.customerStatementPdf = async (req, res) => {
  try {
    const paperSize = req.query.paper || 'a4';
    const docModel = buildCustomerStatementDocument(req.params.id, { paperSize });
    const buffer = await generatePdfBuffer(docModel);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="customer-statement-${req.params.id}.pdf"`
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
    const paperSize = req.query.paper === 'a4' ? 'a4' : 'label_58x30';
    const docModel = buildLabelsDocument(rawItems, { paperSize });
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
        title: orderedInvoices.length === 1
          ? (orderedInvoices[0].display_name || orderedInvoices[0].invoice_number)
          : (reportLabel || `Report (${orderedInvoices.length})`),
      });
      outputBuffer = await generatePdfBuffer(docModel);
    } else {
      const cleanB64 = String(pngBase64 || '').replace(/^data:image\/png;base64,/, '').trim();
      if (!cleanB64) {
        return res.status(400).json({ error: 'PNG image payload is missing' });
      }
      outputBuffer = Buffer.from(cleanB64, 'base64');
      if (
        outputBuffer.length < 8 ||
        outputBuffer[0] !== 0x89 ||
        outputBuffer[1] !== 0x50 ||
        outputBuffer[2] !== 0x4e ||
        outputBuffer[3] !== 0x47
      ) {
        return res.status(400).json({ error: 'Invalid PNG image payload' });
      }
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
