'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-otts-net-test-'));
process.env.ERP_OTTS_DATA_DIR = tmpDir;
delete process.env.HOST;
delete process.env.ENABLE_LAN_ACCESS;

const db = require('../src/db');
const { DEFAULT_APP_SETTINGS, sanitizeAppSettings } = require('../src/utils/fiscal');
const { isAllowedOrigin, isLanAccessEnabled, startServer } = require('../src/index');

let server;

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  try { db.close(); } catch { /* ignore */ }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('1. Default settings bind to 127.0.0.1 with enableLanAccess = false', async () => {
  assert.equal(DEFAULT_APP_SETTINGS.enableLanAccess, false);
  assert.equal(sanitizeAppSettings({}).enableLanAccess, false);
  assert.equal(isLanAccessEnabled(), false);

  server = await startServer({ port: 0 });
  const addr = server.address();
  assert.equal(addr.address, '127.0.0.1', 'Server must bind to loopback 127.0.0.1 by default');

  // Localhost & Customer Display origin always allowed
  assert.equal(isAllowedOrigin('http://127.0.0.1:5050'), true);
  assert.equal(isAllowedOrigin('http://localhost:5050'), true);
  // LAN origin blocked by default
  assert.equal(isAllowedOrigin('http://192.168.1.50:5050'), false);
  assert.equal(isAllowedOrigin('http://10.0.0.12:5050'), false);
  // External origin always blocked
  assert.equal(isAllowedOrigin('https://evil.example'), false);
});

test('2. Enabling enableLanAccess explicitly allows private LAN CORS while blocking external origins', () => {
  const cfg = sanitizeAppSettings({ enableLanAccess: true });
  db.prepare(
    `INSERT INTO app_settings (id, config_json, updated_at)
     VALUES ('default', ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`
  ).run(JSON.stringify(cfg));

  assert.equal(isLanAccessEnabled(), true);
  assert.equal(isAllowedOrigin('http://192.168.1.50:5050'), true);
  assert.equal(isAllowedOrigin('http://10.0.0.12:5050'), true);
  assert.equal(isAllowedOrigin('https://evil.example'), false);
});

test('3. electron/main.js defaults HOST to 127.0.0.1', () => {
  const mainSrc = fs.readFileSync(path.join(__dirname, '../../electron/main.js'), 'utf8');
  assert.ok(mainSrc.includes("process.env.HOST || '127.0.0.1'"), 'electron/main.js must default HOST to 127.0.0.1');
  assert.ok(!mainSrc.includes("process.env.HOST || '0.0.0.0'"), 'electron/main.js must not default HOST to 0.0.0.0');
});
