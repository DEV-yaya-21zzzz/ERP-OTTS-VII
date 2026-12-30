const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { MAX_BAND_HEIGHT, buildEscPosBuffer } = require('../src/print/escposEngine');

function parseBands(buf) {
  // Expect ESC @ at start
  assert.strictEqual(buf[0], 0x1b, 'First byte must be ESC');
  assert.strictEqual(buf[1], 0x40, 'Second byte must be @ (ESC @ init)');

  const bands = [];
  let offset = 2;
  while (offset + 8 <= buf.length && buf[offset] === 0x1d && buf[offset + 1] === 0x76 && buf[offset + 2] === 0x30) {
    assert.strictEqual(buf[offset + 3], 0x00, 'm byte must be 0');
    const widthBytes = buf[offset + 4] | (buf[offset + 5] << 8);
    const height = buf[offset + 6] | (buf[offset + 7] << 8);
    offset += 8;
    const len = widthBytes * height;
    const payload = buf.subarray(offset, offset + len);
    assert.strictEqual(payload.length, len, 'Band payload truncated');
    bands.push({ widthBytes, height, payload });
    offset += len;
  }
  return { bands, tail: buf.subarray(offset) };
}

// 1. Tall 80mm receipt (576px => 72 widthBytes, height 350) must split into 128 + 128 + 94
{
  const widthBytes = 72;
  const height = 350;
  const data = Buffer.alloc(widthBytes * height);
  for (let y = 0; y < height; y += 1) {
    data.fill(y & 0xff, y * widthBytes, (y + 1) * widthBytes);
  }

  const buf = buildEscPosBuffer({ widthBytes, height, data }, { cutPaper: true, openDrawer: true });
  const { bands, tail } = parseBands(buf);

  assert.strictEqual(MAX_BAND_HEIGHT, 128);
  assert.deepStrictEqual(
    bands.map((b) => b.height),
    [128, 128, 94],
    '350-row raster must be split into 128 + 128 + 94 bands'
  );
  assert.ok(bands.every((b) => b.widthBytes === widthBytes));
  assert.ok(Buffer.concat(bands.map((b) => b.payload)).equals(data), 'Concatenated band pixels must match source');
  assert.deepStrictEqual(
    tail,
    Buffer.from([0x1b, 0x64, 0x04, 0x1d, 0x56, 0x42, 0x00, 0x1b, 0x70, 0x00, 0x19, 0xfa]),
    'Tail must contain feed + partial cut + drawer kick'
  );
}

// 2. Disable cut & drawer
{
  const buf = buildEscPosBuffer(
    { widthBytes: 48, height: 100, data: Buffer.alloc(48 * 100, 0xaa) },
    { cutPaper: false, openDrawer: false }
  );
  const { bands, tail } = parseBands(buf);
  assert.strictEqual(bands.length, 1);
  assert.strictEqual(bands[0].height, 100);
  assert.deepStrictEqual(tail, Buffer.from([0x1b, 0x64, 0x04]));
}

// 3. Reject invalid raster
{
  assert.throws(() => buildEscPosBuffer({ widthBytes: 0, height: 10, data: Buffer.alloc(10) }));
  assert.throws(() => buildEscPosBuffer({ widthBytes: 48, height: 0, data: Buffer.alloc(10) }));
  assert.throws(() => buildEscPosBuffer({ widthBytes: 48, height: 10, data: Buffer.alloc(0) }));
}

// 4. Static sanity checks on winprint.ps1 and queue.js
{
  const ps = fs.readFileSync(path.join(__dirname, '../src/print/winprint.ps1'), 'utf8');
  assert.ok(ps.includes('ThermalRasterHelper'), 'winprint.ps1 must use C# ThermalRasterHelper');
  assert.ok(ps.includes('LockBits'), 'winprint.ps1 must use LockBits instead of slow GetPixel loop');
  assert.ok(!ps.includes('GetPixel'), 'winprint.ps1 must no longer call slow GetPixel');
  assert.ok(ps.includes('chunkSize = 4096'), 'winprint.ps1 must chunk WritePrinter writes');
  assert.ok(ps.includes('1804'), 'winprint.ps1 must include hint for Win32 error 1804 (V4 driver RAW)');

  const queueSrc = fs.readFileSync(path.join(__dirname, '../src/print/queue.js'), 'utf8');
  assert.ok(
    queueSrc.includes("engine === 'escpos_win' && !printerName"),
    'queue.js must resolve default Windows printer for escpos_win when printerName is empty'
  );
}

console.log('escposEngine.test.js: ALL TESTS PASSED');
