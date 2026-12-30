const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const db = require('../db');
const {
  buildCustomDocumentModel,
  buildInvoicesDocument,
  buildLabelsDocument,
  buildTestDocument,
  buildZReportDocument,
} = require('./documentBuilder');
const { savePdfToFile } = require('./pdfEngine');
const { listPrinters, printViaGdi } = require('./windowsSpooler');
const { printEscPos } = require('./escposEngine');

const PRINTS_DIR = path.join(db.DATA_DIR, 'prints');

const VALID_ENGINES = new Set(['pdf', 'windows_gdi', 'escpos_win', 'escpos_net']);
const VALID_PAPERS = new Set([
  'a4', 'a5', 'a6', 'letter',
  'thermal_80', 'thermal_58',
  'label_40x30', 'label_50x30', 'label_58x30', 'label_58x40', 'custom',
]);

function normalizePaperSize(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === '80mm') return 'thermal_80';
  if (clean === '58mm') return 'thermal_58';
  if (VALID_PAPERS.has(clean)) return clean;
  return 'thermal_80';
}

function sanitizeMargins(raw) {
  if (!raw || typeof raw !== 'object') return { top: 10, right: 10, bottom: 10, left: 10 };
  const clamp = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(50, Math.round(n * 10) / 10)) : 10;
  };
  return {
    top: clamp(raw.top),
    right: clamp(raw.right),
    bottom: clamp(raw.bottom),
    left: clamp(raw.left),
  };
}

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
  let parsedMargins = { top: 10, right: 10, bottom: 10, left: 10 };
  try {
    parsedMargins = sanitizeMargins(row.margins_json ? JSON.parse(row.margins_json) : {});
  } catch {
    parsedMargins = { top: 10, right: 10, bottom: 10, left: 10 };
  }
  return {
    ...row,
    paper_size: normalizePaperSize(row.paper_size),
    orientation: row.orientation === 'landscape' ? 'landscape' : 'portrait',
    margins_mode: ['default', 'none', 'custom'].includes(row.margins_mode) ? row.margins_mode : 'default',
    margins: parsedMargins,
    scale_mode: ['fit', 'actual', 'custom'].includes(row.scale_mode) ? row.scale_mode : 'fit',
    scale_percent: Math.max(25, Math.min(200, Math.round(Number(row.scale_percent) || 100))),
    open_drawer: !!row.open_drawer,
    cut_paper: !!row.cut_paper,
  };
}

function updatePrintSettings(patch = {}) {
  const cur = getPrintSettings();
  const nextMarginsMode = ['default', 'none', 'custom'].includes(patch.margins_mode) ? patch.margins_mode : cur.margins_mode;
  const nextMargins = patch.margins !== undefined ? sanitizeMargins(patch.margins) : cur.margins;
  const nextScaleMode = ['fit', 'actual', 'custom'].includes(patch.scale_mode) ? patch.scale_mode : cur.scale_mode;
  const nextScalePercent = patch.scale_percent !== undefined
    ? Math.max(25, Math.min(200, Math.round(Number(patch.scale_percent) || 100)))
    : cur.scale_percent;
  const nextOrientation = patch.orientation === 'landscape' || patch.orientation === 'portrait'
    ? patch.orientation
    : cur.orientation;
  const next = {
    engine: VALID_ENGINES.has(patch.engine) ? patch.engine : cur.engine,
    printer_name: patch.printer_name !== undefined ? String(patch.printer_name || '').trim() : cur.printer_name,
    network_host: patch.network_host !== undefined ? String(patch.network_host || '').trim() : cur.network_host,
    network_port: patch.network_port !== undefined ? Math.max(1, Math.min(65535, Number(patch.network_port) || 9100)) : cur.network_port,
    paper_size: patch.paper_size !== undefined ? normalizePaperSize(patch.paper_size) : cur.paper_size,
    copies: patch.copies !== undefined ? Math.max(1, Math.min(10, Number(patch.copies) || 1)) : cur.copies,
    open_drawer: patch.open_drawer !== undefined ? (patch.open_drawer ? 1 : 0) : (cur.open_drawer ? 1 : 0),
    cut_paper: patch.cut_paper !== undefined ? (patch.cut_paper ? 1 : 0) : (cur.cut_paper ? 1 : 0),
    orientation: nextOrientation,
    margins_mode: nextMarginsMode,
    margins_json: JSON.stringify(nextMargins),
    scale_mode: nextScaleMode,
    scale_percent: nextScalePercent,
  };

  db.prepare(
    `UPDATE print_settings
     SET engine = ?, printer_name = ?, network_host = ?, network_port = ?, paper_size = ?,
         copies = ?, open_drawer = ?, cut_paper = ?, orientation = ?, margins_mode = ?,
         margins_json = ?, scale_mode = ?, scale_percent = ?, updated_at = datetime('now')
     WHERE id = 'default'`
  ).run(
    next.engine,
    next.printer_name,
    next.network_host,
    next.network_port,
    next.paper_size,
    next.copies,
    next.open_drawer,
    next.cut_paper,
    next.orientation,
    next.margins_mode,
    next.margins_json,
    next.scale_mode,
    next.scale_percent
  );

  return getPrintSettings();
}

function buildDocumentForJob(job, payload) {
  const paperSize = normalizePaperSize(payload.paperSize || job.paper_size || 'thermal_80');
  if (job.job_type === 'custom_document') {
    return buildCustomDocumentModel(payload.documentId || job.target_id, {
      paperSize,
      lang: payload.lang,
      orientation: payload.orientation,
      margins: payload.margins,
      scale: payload.scale,
      templateId: payload.templateId,
      title: payload.title || job.title,
    });
  }
  if (job.job_type === 'invoice' || job.job_type === 'batch_invoices') {
    return buildInvoicesDocument(payload.invoiceIds || [job.target_id], {
      paperSize,
      lang: payload.lang,
      orientation: payload.orientation,
      margins: payload.margins,
      scale: payload.scale,
      templateId: payload.templateId,
      title: payload.title || job.title,
    });
  }
  if (job.job_type === 'zreport') {
    return buildZReportDocument(payload.date || job.target_id, { paperSize });
  }
  if (job.job_type === 'labels') {
    return buildLabelsDocument(payload.items || [], {
      paperSize: payload.paperSize || job.paper_size || 'label_58x40',
      widthMm: payload.widthMm,
      heightMm: payload.heightMm,
    });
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
    let printerName = payload.printerName || settings.printer_name;
    if (engine === 'escpos_win' && !printerName) {
      const printers = await listPrinters();
      printerName = printers.find((p) => p.isDefault)?.name || '';
      if (!printerName) {
        throw new Error('لم يتم تحديد طابعة حرارية افتراضية في ويندوز — اختر الطابعة من الإعدادات > الطابعة');
      }
    }
    await printEscPos(docModel, {
      mode: engine,
      printerName,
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
  const paperSize = input.paperSize ? normalizePaperSize(input.paperSize) : settings.paper_size;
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
  const rows = db.prepare("SELECT id, output_path FROM print_jobs WHERE status = 'completed'").all();
  const baseDir = path.resolve(PRINTS_DIR);
  for (const r of rows) {
    if (!r.output_path) continue;
    const resolved = path.resolve(r.output_path);
    const rel = path.relative(baseDir, resolved);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        /* ignore cleanup error */
      }
    }
  }
  const info = db.prepare("DELETE FROM print_jobs WHERE status = 'completed'").run();
  return { deleted: info.changes };
}

module.exports = {
  PRINTS_DIR,
  VALID_PAPERS,
  normalizePaperSize,
  getPrintSettings,
  updatePrintSettings,
  enqueueAndProcess,
  listJobs,
  retryJob,
  clearCompletedJobs,
};
