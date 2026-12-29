const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { randomUUID } = require('crypto');

function resolvePsScript() {
  const raw = path.join(__dirname, 'winprint.ps1');
  const asarToken = `app.asar${path.sep}`;
  if (raw.includes(asarToken)) {
    const unpacked = raw.replace(asarToken, `app.asar.unpacked${path.sep}`);
    if (fs.existsSync(unpacked)) return unpacked;
  }
  return raw;
}

const PS_SCRIPT = resolvePsScript();

function runPowerShell(args) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(PS_SCRIPT)) {
      return reject(new Error(`تعذّر العثور على ملف الطباعة winprint.ps1 (${PS_SCRIPT})`));
    }
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS_SCRIPT, ...args],
      { windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          const msg = (stderr || stdout || err.message || 'Windows print error').trim();
          return reject(new Error(msg));
        }
        resolve((stdout || '').trim());
      }
    );
  });
}

function makeTempFile(ext) {
  return path.join(os.tmpdir(), `erp-otts-${randomUUID()}.${ext}`);
}

function removeQuietly(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    /* ignore cleanup failure */
  }
}

async function listPrinters() {
  if (process.platform !== 'win32') return [];
  const raw = await runPowerShell(['-Action', 'list']);
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [parsed];
}

async function printViaGdi(docModel, options = {}) {
  if (process.platform !== 'win32') {
    throw new Error('Windows GDI spooler is only available on Windows');
  }
  const payloadFile = makeTempFile('json');
  fs.writeFileSync(payloadFile, JSON.stringify(docModel), 'utf8');
  try {
    const args = ['-Action', 'gdi', '-PayloadPath', payloadFile];
    if (options.printerName) args.push('-PrinterName', options.printerName);
    if (options.outputPath) args.push('-OutputPath', options.outputPath);
    if (options.copies) args.push('-Copies', String(options.copies));
    await runPowerShell(args);
    return { ok: true };
  } finally {
    removeQuietly(payloadFile);
  }
}

async function renderThermalRaster(docModel) {
  if (process.platform !== 'win32') {
    throw new Error('Windows thermal raster renderer is only available on Windows');
  }
  const payloadFile = makeTempFile('json');
  const rasterFile = makeTempFile('raster');
  fs.writeFileSync(payloadFile, JSON.stringify(docModel), 'utf8');
  try {
    await runPowerShell([
      '-Action',
      'raster',
      '-PayloadPath',
      payloadFile,
      '-OutputPath',
      rasterFile,
    ]);
    const buf = fs.readFileSync(rasterFile);
    const widthBytes = buf.readUInt16LE(0);
    const height = buf.readUInt32LE(2);
    const data = buf.subarray(6);
    return { widthBytes, height, data };
  } finally {
    removeQuietly(payloadFile);
    removeQuietly(rasterFile);
  }
}

async function writeRawToPrinter(printerName, buffer) {
  if (process.platform !== 'win32') {
    throw new Error('Windows RAW spooler is only available on Windows');
  }
  if (!printerName) {
    throw new Error('A Windows printer name is required for ESC/POS RAW printing');
  }
  const rawFile = makeTempFile('bin');
  fs.writeFileSync(rawFile, buffer);
  try {
    await runPowerShell([
      '-Action',
      'raw',
      '-PrinterName',
      printerName,
      '-InputPath',
      rawFile,
    ]);
    return { ok: true };
  } finally {
    removeQuietly(rawFile);
  }
}

module.exports = {
  listPrinters,
  printViaGdi,
  renderThermalRaster,
  writeRawToPrinter,
};
