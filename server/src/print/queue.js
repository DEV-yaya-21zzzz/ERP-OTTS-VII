const path = require('path');
const { randomUUID } = require('crypto');
const db = require('../db');
const {
  buildInvoicesDocument,
  buildTestDocument,
  buildZReportDocument,
} = require('./documentBuilder');
const { savePdfToFile } = require('./pdfEngine');
const { listPrinters, printViaGdi } = require('./windowsSpooler');
const { printEscPos } = require('./escposEngine');

const PRINTS_DIR = path.join(__dirname, '..', '..', 'data', 'prints');

const VALID_ENGINES = new Set(['pdf', 'windows_gdi', 'escpos_win', 'escpos_net']);
const VALID_PAPERS = new Set(['thermal_80', 'thermal_58', 'a4']);

let processing = false;

function getPrintSettings() {
  let row = db.prepare("SELECT * FROM print_settings WHERE id = 'default'").get();
  if (!row) {
    db.prepare(
      `INSERT INTO print_settings (id, engine, printer_name, network_host, network_port, paper_size, copies, open_drawer, cut_paper)
       VALUES ('default', 'pdf', '', '', 9100, 'thermal_80', 1, 0, 1)`
    ).run();
    row = db.prepare("SELECT * FROM print_settings WHERE id = 'default'").get();
  }
  return {
    ...row,
    open_drawer: !!row.open_drawer,
    cut_paper: !!row.cut_paper,
  };
}

function updatePrintSettings(patch = {}) {
  const cur = getPrintSettings();
  const next = {
    engine: VALID_ENGINES.has(patch.engine) ? patch.engine : cur.engine,
    printer_name: patch.printer_name !== undefined ? String(patch.printer_name || '').trim() : cur.printer_name,
    network_host: patch.network_host !== undefined ? String(patch.network_host || '').trim() : cur.network_host,
    network_port: patch.network_port !== undefined ? Math.max(1, Math.min(65535, Number(patch.network_port) || 9100)) : cur.network_port,
    paper_size: VALID_PAPERS.has(patch.paper_size) ? patch.paper_size : cur.paper_size,
    copies: patch.copies !== undefined ? Math.max(1, Math.min(10, Number(patch.copies) || 1)) : cur.copies,
    open_drawer: patch.open_drawer !== undefined ? (patch.open_drawer ? 1 : 0) : (cur.open_drawer ? 1 : 0),
    cut_paper: patch.cut_paper !== undefined ? (patch.cut_paper ? 1 : 0) : (cur.cut_paper ? 1 : 0),
  };

  db.prepare(
    `UPDATE print_settings
     SET engine = ?, printer_name = ?, network_host = ?, network_port = ?, paper_size = ?,
         copies = ?, open_drawer = ?, cut_paper = ?, updated_at = datetime('now')
     WHERE id = 'default'`
  ).run(
    next.engine,
    next.printer_name,
    next.network_host,
    next.network_port,
    next.paper_size,
    next.copies,
    next.open_drawer,
    next.cut_paper
  );

  return getPrintSettings();
}

function buildDocumentForJob(job, payload) {
  const paperSize = payload.paperSize || job.paper_size || 'thermal_80';
  if (job.job_type === 'invoice' || job.job_type === 'batch_invoices') {
    return buildInvoicesDocument(payload.invoiceIds || [job.target_id], { paperSize });
  }
  if (job.job_type === 'zreport') {
    return buildZReportDocument(payload.date || job.target_id, { paperSize });
  }
  return buildTestDocument({ paperSize });
}

async function executeJob(job) {
  const settings = getPrintSettings();
  const payload = JSON.parse(job.payload_json || '{}');
  const docModel = buildDocumentForJob(job, payload);
  const engine = job.engine || settings.engine;

  if (engine === 'pdf') {
    const filename = `${job.job_type}-${job.target_id || job.id.slice(0, 8)}-${Date.now()}.pdf`;
    const { filePath } = await savePdfToFile(docModel, PRINTS_DIR, filename);
    return { outputPath: filePath };
  }

  if (engine === 'windows_gdi') {
    let printerName = payload.printerName || settings.printer_name;
    if (!printerName) {
      const printers = await listPrinters();
      printerName = printers.find((p) => p.isDefault)?.name || '';
    }
    let outputPath = '';
    if ((printerName || '').toLowerCase().includes('print to pdf')) {
      const filename = `${job.job_type}-${job.target_id || job.id.slice(0, 8)}-${Date.now()}.pdf`;
      const fs = require('fs');
      if (!fs.existsSync(PRINTS_DIR)) fs.mkdirSync(PRINTS_DIR, { recursive: true });
      outputPath = path.join(PRINTS_DIR, filename);
    }
    await printViaGdi(docModel, {
      printerName,
      copies: job.copies,
      outputPath,
    });
    return { outputPath };
  }

  if (engine === 'escpos_win' || engine === 'escpos_net') {
    await printEscPos(docModel, {
      mode: engine,
      printerName: payload.printerName || settings.printer_name,
      networkHost: payload.networkHost || settings.network_host,
      networkPort: payload.networkPort || settings.network_port,
      copies: job.copies,
      openDrawer: !!job.open_drawer,
      cutPaper: settings.cut_paper,
    });
    return { outputPath: '' };
  }

  throw new Error(`Unsupported print engine: ${engine}`);
}

async function processNext() {
  if (processing) return;
  processing = true;
  try {
    while (true) {
      const nextJob = db
        .prepare("SELECT * FROM print_jobs WHERE status = 'pending' ORDER BY created_at ASC LIMIT 1")
        .get();
      if (!nextJob) break;

      db.prepare("UPDATE print_jobs SET status = 'printing', error = '' WHERE id = ?").run(nextJob.id);
      try {
        const result = await executeJob(nextJob);
        db.prepare(
          "UPDATE print_jobs SET status = 'completed', output_path = ?, completed_at = datetime('now') WHERE id = ?"
        ).run(result?.outputPath || '', nextJob.id);
      } catch (err) {
        db.prepare(
          "UPDATE print_jobs SET status = 'failed', error = ?, completed_at = datetime('now') WHERE id = ?"
        ).run(err.message || 'Print job failed', nextJob.id);
      }
    }
  } finally {
    processing = false;
  }
}

async function enqueueAndProcess(input) {
  const settings = getPrintSettings();
  const id = randomUUID();
  const engine = VALID_ENGINES.has(input.engine) ? input.engine : settings.engine;
  const paperSize = VALID_PAPERS.has(input.paperSize) ? input.paperSize : settings.paper_size;
  const copies = Math.max(1, Math.min(10, Number(input.copies) || settings.copies || 1));
  const openDrawer = input.openDrawer !== undefined ? (input.openDrawer ? 1 : 0) : (settings.open_drawer ? 1 : 0);

  let printerTarget = '';
  if (engine === 'escpos_net') {
    const host = input.networkHost || settings.network_host;
    const port = input.networkPort || settings.network_port || 9100;
    printerTarget = host ? `${host}:${port}` : 'unconfigured';
  } else if (engine === 'pdf') {
    printerTarget = 'PDF File';
  } else {
    printerTarget = input.printerName || settings.printer_name || 'Default Windows Printer';
  }

  db.prepare(
    `INSERT INTO print_jobs
       (id, job_type, target_id, title, paper_size, engine, printer_target, copies, open_drawer, status, payload_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    id,
    input.jobType,
    String(input.targetId || ''),
    String(input.title || input.jobType),
    paperSize,
    engine,
    printerTarget,
    copies,
    openDrawer,
    JSON.stringify(input.payload || {})
  );

  await processNext();
  return db.prepare('SELECT * FROM print_jobs WHERE id = ?').get(id);
}

function listJobs(limit = 30) {
  return db
    .prepare('SELECT * FROM print_jobs ORDER BY created_at DESC LIMIT ?')
    .all(Math.max(1, Math.min(200, Number(limit) || 30)));
}

async function retryJob(id) {
  const job = db.prepare('SELECT * FROM print_jobs WHERE id = ?').get(id);
  if (!job) throw new Error('Print job not found');
  db.prepare("UPDATE print_jobs SET status = 'pending', error = '', completed_at = NULL WHERE id = ?").run(id);
  await processNext();
  return db.prepare('SELECT * FROM print_jobs WHERE id = ?').get(id);
}

function clearCompletedJobs() {
  const info = db.prepare("DELETE FROM print_jobs WHERE status = 'completed'").run();
  return { deleted: info.changes };
}

module.exports = {
  PRINTS_DIR,
  getPrintSettings,
  updatePrintSettings,
  enqueueAndProcess,
  listJobs,
  retryJob,
  clearCompletedJobs,
};
