'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');

const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-otts-bkp-data-'));
const tmpExt = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-otts-bkp-ext-'));
process.env.ERP_OTTS_DATA_DIR = tmpData;

const db = require('../src/db');
const { checkExternalBackupFolder, runBackup, verifySqliteBackup } = require('../src/utils/backupService');

test.after(() => {
  try { db.close(); } catch { /* ignore */ }
  fs.rmSync(tmpData, { recursive: true, force: true });
  fs.rmSync(tmpExt, { recursive: true, force: true });
});

test('1. Creates verified local and external SQLite backups and restores data intact', () => {
  db.prepare(
    `INSERT INTO products (id, name, barcode, buy_price, sell_price, stock_quantity)
     VALUES ('prod-bkp-1', 'Backup Test Product', '2999999999991', 100, 250, 12)`
  ).run();

  const res = runBackup(db, { keepCount: 3, externalBackupFolder: tmpExt });
  assert.equal(res.ok, true);
  assert.equal(res.localIntegrity, 'ok');
  assert.equal(res.externalAvailable, true);
  assert.equal(res.externalIntegrity, 'ok');
  assert.equal(res.externalWarning, '');
  assert.ok(fs.existsSync(res.localPath));
  assert.ok(fs.existsSync(res.externalPath));

  // Real restore verification: open external backup and verify row data
  const restored = new Database(res.externalPath, { readonly: true, fileMustExist: true });
  const row = restored.prepare("SELECT name, sell_price, stock_quantity FROM products WHERE id = 'prod-bkp-1'").get();
  restored.close();
  assert.deepStrictEqual(row, {
    name: 'Backup Test Product',
    sell_price: 250,
    stock_quantity: 12,
  });
});

test('2. Unavailable external backup folder returns warning while keeping verified local backup', () => {
  const missingDir = path.join(tmpData, 'does-not-exist-usb');
  const status = checkExternalBackupFolder(missingDir);
  assert.equal(status.configured, true);
  assert.equal(status.available, false);
  assert.ok(status.warning.length > 0);

  const res = runBackup(db, { keepCount: 2, externalBackupFolder: missingDir });
  assert.equal(res.ok, true);
  assert.equal(res.localIntegrity, 'ok');
  assert.equal(res.externalAvailable, false);
  assert.equal(res.externalPath, '');
  assert.ok(res.externalWarning.length > 0);
});

test('3. verifySqliteBackup rejects corrupted files', () => {
  const badFile = path.join(tmpData, 'corrupt.sqlite');
  fs.writeFileSync(badFile, 'NOT A VALID SQLITE FILE');
  const check = verifySqliteBackup(badFile);
  assert.equal(check.ok, false);
  assert.ok(check.error.length > 0);
});
