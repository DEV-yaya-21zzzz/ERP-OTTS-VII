'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-otts-rbac-test-'));
process.env.ERP_OTTS_DATA_DIR = tmpDir;
process.env.PORT = '0';

const db = require('../src/db');
const { startServer } = require('../src/index');

let server;
let baseUrl;
let adminToken;
let cashierToken;
let cashierId;
let productId;
let invoiceId;

async function api(method, urlPath, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

test.before(async () => {
  server = await startServer({ port: 0, host: '127.0.0.1' });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}/api`;

  const setup = await api('POST', '/auth/setup', {
    body: {
      store_name: 'RBAC Test Store',
      username: 'admin',
      password: 'admin-password',
      pin_code: '9988',
    },
  });
  assert.equal(setup.status, 200);
  adminToken = setup.json.token;

  const prod = await api('POST', '/products', {
    token: adminToken,
    body: {
      name: 'Test Item',
      barcode: '2000000000017',
      buy_price: 500,
      sell_price: 1000,
      stock_quantity: 50,
    },
  });
  assert.equal(prod.status, 201);
  productId = prod.json.id;

  // Set strict discount limit of 10% for test
  const setCfg = await api('PUT', '/settings', {
    token: adminToken,
    body: { maxDiscountPercent: 10 },
  });
  assert.equal(setCfg.status, 200);
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  try { db.close(); } catch { /* ignore */ }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('1. Admin creates cashier user, enforces uniqueness, hides secrets, blocks self/last-admin deletion', async () => {
  const created = await api('POST', '/auth/users', {
    token: adminToken,
    body: {
      username: 'cashier1',
      full_name: 'Cashier One',
      password: 'cash-password',
      pin_code: '1234',
      role: 'cashier',
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.role, 'cashier');
  assert.equal(created.json.has_pin, true);
  assert.equal(created.json.password_hash, undefined);
  assert.equal(created.json.pin_hash, undefined);
  assert.equal(created.json.salt, undefined);
  cashierId = created.json.id;

  // Duplicate username rejected
  const dupUser = await api('POST', '/auth/users', {
    token: adminToken,
    body: { username: 'cashier1', password: 'pw1234', role: 'cashier' },
  });
  assert.equal(dupUser.status, 409);

  // Duplicate PIN rejected
  const dupPin = await api('POST', '/auth/users', {
    token: adminToken,
    body: { username: 'cashier2', password: 'pw1234', pin_code: '1234', role: 'cashier' },
  });
  assert.equal(dupPin.status, 400);

  // Cashier logs in
  const login = await api('POST', '/auth/login', {
    body: { username: 'cashier1', password: 'cash-password' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.json.user.role, 'cashier');
  cashierToken = login.json.token;

  // Cannot demote last admin
  const me = await api('GET', '/auth/me', { token: adminToken });
  const demote = await api('PUT', `/auth/users/${me.json.user.id}`, {
    token: adminToken,
    body: { role: 'cashier' },
  });
  assert.equal(demote.status, 400);

  // Cannot delete self
  const delSelf = await api('DELETE', `/auth/users/${me.json.user.id}`, { token: adminToken });
  assert.equal(delSelf.status, 400);
});

test('2. Cashier is blocked (403) from admin-only endpoints', async () => {
  const checks = [
    ['GET', '/auth/users'],
    ['POST', '/auth/users', { username: 'evil', password: 'password', role: 'admin' }],
    ['DELETE', `/auth/users/${cashierId}`],
    ['POST', '/products', { name: 'Hack', sell_price: 1 }],
    ['PUT', `/products/${productId}`, { sell_price: 1 }],
    ['POST', `/products/${productId}/adjust`, { delta: 100 }],
    ['POST', `/products/${productId}/freeze`],
    ['POST', `/products/${productId}/decrement`, { amount: 1 }],
    ['POST', '/inventory/counts', { name: 'Count' }],
    ['PUT', '/settings', { maxDiscountPercent: 100 }],
    ['POST', '/suppliers', { name: 'Supp' }],
    ['POST', '/invoice-templates', { name: 'Tpl', config: {} }],
  ];
  for (const [method, p, body] of checks) {
    const r = await api(method, p, { token: cashierToken, body });
    assert.equal(r.status, 403, `Expected 403 for cashier on ${method} ${p}, got ${r.status}`);
  }
});

test('3. Cashier cannot override price, needs manager PIN for discount > maxDiscountPercent and for returns', async () => {
  // Attempt price override from 1000 down to 100 -> server enforces catalog price 1000
  const sale = await api('POST', '/invoices', {
    token: cashierToken,
    body: {
      items: [{ product_id: productId, quantity: 2, unit_sell_price: 100 }],
      payment_method: 'cash',
      amount_received: 2000,
    },
  });
  assert.equal(sale.status, 201, `Sale failed: ${JSON.stringify(sale.json)}`);
  assert.equal(sale.json.total_sell_amount, 2000, 'Cashier must not override product sell price');
  invoiceId = sale.json.id;

  // Discount > 10% (500 out of 1000) without manager PIN -> rejected
  const badDisc = await api('POST', '/invoices', {
    token: cashierToken,
    body: {
      items: [{ product_id: productId, quantity: 1 }],
      payment_method: 'cash',
      discount: 500,
      amount_received: 500,
    },
  });
  assert.equal(badDisc.status, 400);

  // Discount > 10% WITH valid manager PIN -> allowed
  const okDisc = await api('POST', '/invoices', {
    token: cashierToken,
    body: {
      items: [{ product_id: productId, quantity: 1 }],
      payment_method: 'cash',
      discount: 500,
      amount_received: 500,
      manager_pin: '9988',
    },
  });
  assert.equal(okDisc.status, 201, `Discount with manager PIN failed: ${JSON.stringify(okDisc.json)}`);
  assert.equal(okDisc.json.discount_amount, 500);

  // Return without manager PIN -> 403 MANAGER_PIN_REQUIRED
  const badRet = await api('POST', `/invoices/${invoiceId}/return`, {
    token: cashierToken,
    body: { items: [{ product_id: productId, quantity: 1 }] },
  });
  assert.equal(badRet.status, 403);
  assert.equal(badRet.json.code, 'MANAGER_PIN_REQUIRED');

  // Return WITH valid manager PIN -> succeeds
  const okRet = await api('POST', `/invoices/${invoiceId}/return`, {
    token: cashierToken,
    body: { items: [{ product_id: productId, quantity: 1 }], manager_pin: '9988' },
  });
  assert.equal(okRet.status, 201, `Return with manager PIN failed: ${JSON.stringify(okRet.json)}`);
});
