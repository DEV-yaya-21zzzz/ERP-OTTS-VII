const fs = require('fs');
const path = require('path');
const {
  buildInvoicesDocument,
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
  retryJob,
  updatePrintSettings,
} = require('../print/queue');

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
    const paperSize = req.query.paper || getPrintSettings().paper_size || 'thermal_80';
    const ids = req.query.ids
      ? String(req.query.ids).split(',').map((s) => s.trim()).filter(Boolean)
      : [req.params.id];

    const docModel = buildInvoicesDocument(ids, { paperSize });
    const buffer = await generatePdfBuffer(docModel);
    const filename = (
      ids.length === 1
        ? `${docModel.invoices[0].invoiceNumber}.pdf`
        : `invoices-report-${Date.now()}.pdf`
    ).replace(/["\r\n]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${filename}"`
    );
    res.send(buffer);
  } catch (err) {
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
