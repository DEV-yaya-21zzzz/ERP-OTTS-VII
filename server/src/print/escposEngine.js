const net = require('net');
const { renderThermalRaster, writeRawToPrinter } = require('./windowsSpooler');

const ESC = 0x1b;
const GS = 0x1d;

const MAX_BAND_HEIGHT = 128;

/**
 * Builds an ESC/POS byte buffer from a 1-bit monochrome raster bitmap
 * using chunked horizontal `GS v 0` bands (max 128 rows per band by default)
 * so printers with small receive buffers (e.g. Xprinter XP-80C, 58mm/80mm)
 * do not drop or truncate receipts, plus optional auto-cut and drawer kick.
 */
function buildEscPosBuffer(raster, options = {}) {
  const { widthBytes, height, data } = raster;
  if (!widthBytes || !height || !Buffer.isBuffer(data) || data.length === 0) {
    throw new Error('Invalid thermal raster buffer');
  }
  const bandHeight = Math.max(1, Math.min(255, Number(options.bandHeight) || MAX_BAND_HEIGHT));

  const chunks = [
    Buffer.from([ESC, 0x40]), // Initialize printer (ESC @)
  ];

  const xL = widthBytes & 0xff;
  const xH = (widthBytes >> 8) & 0xff;

  for (let y = 0; y < height; y += bandHeight) {
    const rows = Math.min(bandHeight, height - y);
    const yL = rows & 0xff;
    const yH = (rows >> 8) & 0xff;
    const start = y * widthBytes;
    const end = start + rows * widthBytes;
    const band = data.subarray(start, Math.min(end, data.length));
    chunks.push(Buffer.from([GS, 0x76, 0x30, 0x00, xL, xH, yL, yH])); // GS v 0 m=0 normal density
    chunks.push(band);
  }

  chunks.push(Buffer.from([ESC, 0x64, 0x04])); // Feed 4 lines (ESC d 4)

  if (options.cutPaper !== false) {
    chunks.push(Buffer.from([GS, 0x56, 0x42, 0x00])); // Partial cut (GS V 66 0)
  }

  if (options.openDrawer) {
    chunks.push(Buffer.from([ESC, 0x70, 0x00, 0x19, 0xfa])); // Cash drawer pin 2 kick
  }

  return Buffer.concat(chunks);
}

function sendOverTcp(host, port, buffer, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    if (!host) {
      return reject(new Error('Network printer IP/hostname is required for escpos_net'));
    }
    const targetPort = Number(port) || 9100;
    const socket = new net.Socket();
    let settled = false;
    const done = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve({ ok: true });
    };

    socket.setNoDelay(true);
    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => done(new Error(`Printer connection timed out (${host}:${targetPort})`)));
    socket.on('error', (err) => done(err));
    socket.connect(targetPort, host, () => {
      socket.write(buffer, (writeErr) => {
        if (writeErr) return done(writeErr);
        socket.end(() => done(null));
      });
    });
  });
}

async function printEscPos(docModel, options = {}) {
  const thermalSize = docModel.paperSize === 'thermal_58' ? 'thermal_58' : 'thermal_80';
  const copies = Math.max(1, Number(options.copies) || 1);
  const raster = await renderThermalRaster({ ...docModel, paperSize: thermalSize });
  const buffer = buildEscPosBuffer(raster, {
    cutPaper: options.cutPaper !== false,
    openDrawer: !!options.openDrawer,
  });

  for (let i = 0; i < copies; i += 1) {
    if (options.mode === 'escpos_net') {
      await sendOverTcp(options.networkHost, options.networkPort || 9100, buffer);
    } else {
      await writeRawToPrinter(options.printerName, buffer);
    }
  }
  return { ok: true, bytes: buffer.length * copies };
}

module.exports = {
  MAX_BAND_HEIGHT,
  buildEscPosBuffer,
  sendOverTcp,
  printEscPos,
};
