'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-otts-ledger-test-'));
process.env.ERP_OTTS_DATA_DIR = tmpDir;

const db = require('../src/db');
const {
  sanitizeAvatarDataUrl,
  nextEntityCode,
  getCustomerBalanceSummary,
  getSupplierBalanceSummary,
  recomputeCustomerAllocations,
  recomputeSupplierAllocations,
  recordCustomerPaymentInTx,
  recordSupplierPaymentInTx,
  voidPaymentInTx,
  editPaymentInTx,
  recordAdjustmentInTx,
  backfillLedgerData,
} = require('../src/utils/ledger');
const { createInvoiceInTx } = require('../src/controllers/invoiceController');
const { createPurchaseInTx } = require('../src/controllers/supplierController');
const {
  buildCustomerStatementDocument,
  buildSupplierStatementDocument,
  buildPaymentReceiptDocument,
} = require('../src/print/documentBuilder');
const { generatePdfBuffer } = require('../src/print/pdfEngine');
const { hashSecret } = require('../src/middleware/auth');

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

async function run() {
  console.log('Running ERP-OTTS profiles & ledger verification in:', tmpDir);

  // 0. Seed admin user with PIN 1234 + product + shift + store profile
  const salt = crypto.randomBytes(16).toString('hex');
  const admin = { id: 'admin-1', username: 'admin', full_name: 'المدير', role: 'admin' };
  db.prepare(
    `INSERT INTO users (id, username, password_hash, salt, full_name, role, pin_hash)
     VALUES (?, ?, ?, ?, ?, 'admin', ?)`
  ).run(admin.id, admin.username, hashSecret('secret123', salt), salt, admin.full_name, hashSecret('1234', salt));

  db.prepare(
    `INSERT OR IGNORE INTO store_profile (id, store_name, currency, is_setup_completed)
     VALUES ('default', 'OTTS Test Store', 'DZD', 1)`
  ).run();

  db.prepare(
    `INSERT INTO products (id, name, buy_price, sell_price, stock_quantity, barcode)
     VALUES ('prod-1', 'منتج تجريبي', 500, 1000, 500, '6130000000018')`
  ).run();

  // Open a cash shift to verify debt settlements NEVER pollute drawer cash
  const shiftCtrl = require('../src/controllers/shiftController');
  const shiftId = 'shift-1';
  db.prepare(
    `INSERT INTO pos_shifts (id, opening_float, status, opened_at)
     VALUES (?, 5000, 'open', datetime('now', 'localtime', '-1 hour'))`
  ).run(shiftId);

  // 1. Avatar XSS validation
  const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.strictEqual(sanitizeAvatarDataUrl(validPng), validPng, 'valid PNG should pass');
  assert.throws(() => sanitizeAvatarDataUrl('data:image/svg+xml;base64,PHN2Zy8+'), /غير مدعوم/, 'SVG must be rejected');
  assert.throws(() => sanitizeAvatarDataUrl('https://evil.example/a.png'), /غير مدعوم/, 'external URL must be rejected');

  // 2. Customer creation via controller
  const custCtrl = require('../src/controllers/customerController');
  const resC = makeRes();
  custCtrl.create({
    user: admin,
    body: {
      name: 'أحمد بن علي',
      phone: '0550112233',
      phone2: '0660445566',
      contact_person: 'أحمد',
      bank_account: '00799999000123456789',
      payment_terms_days: 30,
      credit_limit: 80000,
      avatar_url: validPng,
      avatar_thumb: validPng,
    },
  }, resC);
  assert.strictEqual(resC.statusCode, 201);
  const cust = resC.body;
  assert.strictEqual(cust.code, 'CL-0001', 'first customer code must be CL-0001');
  assert.strictEqual(cust.has_avatar, true);

  // 3. List endpoint must omit heavy avatar_url but include avatar_thumb
  const resList = makeRes();
  custCtrl.list({ query: { paginated: '1', page: '1', limit: '20' } }, resList);
  assert.strictEqual(resList.body.items.length, 1);
  assert.strictEqual(resList.body.items[0].avatar_url, undefined, 'list should omit full avatar_url');
  assert.strictEqual(resList.body.items[0].avatar_thumb, validPng, 'list should include avatar_thumb');

  // 4. Credit sales (40k + 30k) + Cash sale (10k)
  const inv1 = createInvoiceInTx({ items: [{ product_id: 'prod-1', quantity: 40, unit_sell_price: 1000 }], customer_id: cust.id, payment_method: 'credit', credit_amount: 40000 }, admin);
  const inv2 = createInvoiceInTx({ items: [{ product_id: 'prod-1', quantity: 30, unit_sell_price: 1000 }], customer_id: cust.id, payment_method: 'credit', credit_amount: 30000 }, admin);
  const inv3 = createInvoiceInTx({ items: [{ product_id: 'prod-1', quantity: 10, unit_sell_price: 1000 }], customer_id: cust.id, payment_method: 'cash' }, admin);

  let cBal = getCustomerBalanceSummary(db, cust.id);
  assert.strictEqual(cBal.balance_due, 70000);
  assert.strictEqual(cBal.advance_balance, 0);
  assert.strictEqual(cBal.total_spent, 80000);

  // Cash sale must also appear in client_history
  const hCount = db.prepare('SELECT COUNT(*) AS c FROM client_history WHERE customer_id = ?').get(cust.id).c;
  assert.strictEqual(hCount, 3, 'all 3 sales (including cash) must appear in client_history');

  // 5. Settlement 50,000 => FIFO clears INV-1 (40k) + partial INV-2 (10k)
  const p1 = recordCustomerPaymentInTx(db, cust.id, { amount: 50000, payment_method: 'cash', note: 'دفعة أولى' }, admin);
  assert.strictEqual(p1.payment.affects_shift, 0);
  assert.strictEqual(p1.payment.balance_before, 70000);
  assert.strictEqual(p1.payment.balance_after, 20000);
  assert.strictEqual(p1.allocations.length, 2);
  assert.strictEqual(p1.allocations[0].invoice_number, inv1.invoice_number);
  assert.strictEqual(p1.allocations[0].amount, 40000);
  assert.strictEqual(p1.allocations[1].invoice_number, inv2.invoice_number);
  assert.strictEqual(p1.allocations[1].amount, 10000);
  assert.strictEqual(p1.advance_amount, 0);
  assert.strictEqual(db.prepare('SELECT credit_settled_amount FROM invoices WHERE id = ?').get(inv1.id).credit_settled_amount, 40000);
  assert.strictEqual(db.prepare('SELECT credit_settled_amount FROM invoices WHERE id = ?').get(inv2.id).credit_settled_amount, 10000);

  // Shift drawer MUST NOT include p1 (50k) — only opening float (5k) + inv3 cash sale (10k) = 15k!
  const shiftRes = makeRes();
  shiftCtrl.current({}, shiftRes);
  assert.strictEqual(shiftRes.body.shift.summary.debtCash, 0, 'debt settlement must NOT affect cash shift');
  assert.strictEqual(shiftRes.body.shift.summary.expectedDrawer, 15000, 'drawer = 5000 float + 10000 cash sale');

  // 6. Overpayment 35,000 => clears INV-2 (20k) + creates 15k advance!
  const p2 = recordCustomerPaymentInTx(db, cust.id, { amount: 35000, payment_method: 'baridimob', note: 'تسبيق' }, admin);
  assert.strictEqual(p2.advance_amount, 15000);
  cBal = getCustomerBalanceSummary(db, cust.id);
  assert.strictEqual(cBal.net_balance, -15000);
  assert.strictEqual(cBal.balance_due, 0);
  assert.strictEqual(cBal.advance_balance, 15000);

  // 7. New credit sale 25,000 => auto-absorbs 15k advance => net_balance = +10,000!
  const inv4 = createInvoiceInTx({ items: [{ product_id: 'prod-1', quantity: 25, unit_sell_price: 1000 }], customer_id: cust.id, payment_method: 'credit', credit_amount: 25000 }, admin);
  cBal = getCustomerBalanceSummary(db, cust.id);
  assert.strictEqual(cBal.net_balance, 10000);
  assert.strictEqual(db.prepare('SELECT credit_settled_amount FROM invoices WHERE id = ?').get(inv4.id).credit_settled_amount, 15000);

  // 8. PIN enforcement on raising credit_limit & voiding payment
  const denyLimit = makeRes();
  custCtrl.update({ user: admin, params: { id: cust.id }, body: { credit_limit: 200000 } }, denyLimit);
  assert.strictEqual(denyLimit.statusCode, 403, 'raising credit limit without PIN must fail');

  const okLimit = makeRes();
  custCtrl.update({ user: admin, params: { id: cust.id }, body: { credit_limit: 200000, manager_auth: { pin: '1234' } } }, okLimit);
  assert.strictEqual(okLimit.statusCode, 200);
  assert.strictEqual(okLimit.body.credit_limit, 200000);

  const denyVoid = makeRes();
  custCtrl.voidPayment({ user: admin, params: { id: cust.id, paymentId: p2.payment.id }, body: { reason: 'test' } }, denyVoid);
  assert.strictEqual(denyVoid.statusCode, 403, 'voiding payment without PIN must fail');

  voidPaymentInTx(db, 'customer', cust.id, p2.payment.id, 'خطأ إدخال', admin);
  cBal = getCustomerBalanceSummary(db, cust.id);
  assert.strictEqual(cBal.net_balance, 45000, 'voiding 35k payment increases balance 10k -> 45k');

  // 9. Manual adjustment (-5,000 credit)
  recordAdjustmentInTx(db, 'customer', cust.id, { direction: 'credit', amount: 5000, reason: 'خصم تجاري' }, admin);
  cBal = getCustomerBalanceSummary(db, cust.id);
  assert.strictEqual(cBal.net_balance, 40000);

  // 10. Edit payment (p1 50k -> 45k)
  editPaymentInTx(db, 'customer', cust.id, p1.payment.id, { amount: 45000, reason: 'تصحيح' }, admin);
  cBal = getCustomerBalanceSummary(db, cust.id);
  assert.strictEqual(cBal.net_balance, 45000);

  // Verify customers.client_history JSON snapshot column populated
  const snap = JSON.parse(db.prepare('SELECT client_history FROM customers WHERE id = ?').get(cust.id).client_history);
  assert.ok(Array.isArray(snap) && snap.length >= 6, 'customers.client_history JSON column must hold recent events');

  // 11. Supplier two-way ledger & FIFO
  const supCtrl = require('../src/controllers/supplierController');
  const resS = makeRes();
  supCtrl.create({ user: admin, body: { name: 'مورد الجملة', phone: '0770123456', avatar_url: validPng, avatar_thumb: validPng } }, resS);
  assert.strictEqual(resS.statusCode, 201);
  const sup = resS.body;
  assert.strictEqual(sup.code, 'FR-0001');

  const pur1 = createPurchaseInTx({ supplier_id: sup.id, items: [{ product_id: 'prod-1', quantity: 100, unit_cost: 1000 }], paid_amount: 20000, payment_method: 'cash' }, admin);
  const pur2 = createPurchaseInTx({ supplier_id: sup.id, items: [{ product_id: 'prod-1', quantity: 50, unit_cost: 1000 }], paid_amount: 0, payment_method: 'credit' }, admin);
  let sBal = getSupplierBalanceSummary(db, sup.id);
  assert.strictEqual(sBal.debt_balance, 130000);

  const sp1 = recordSupplierPaymentInTx(db, sup.id, { amount: 50000, payment_method: 'cheque' }, admin);
  assert.strictEqual(db.prepare('SELECT paid_amount FROM purchases WHERE id = ?').get(pur1.id).paid_amount, 70000);
  assert.strictEqual(getSupplierBalanceSummary(db, sup.id).debt_balance, 80000);

  const sp2 = recordSupplierPaymentInTx(db, sup.id, { amount: 100000, payment_method: 'baridimob' }, admin);
  assert.strictEqual(sp2.advance_amount, 20000);
  assert.strictEqual(getSupplierBalanceSummary(db, sup.id).advance_balance, 20000);
  assert.strictEqual(db.prepare('SELECT paid_amount FROM purchases WHERE id = ?').get(pur2.id).paid_amount, 50000);

  voidPaymentInTx(db, 'supplier', sup.id, sp2.payment.id, 'خطأ', admin);
  assert.strictEqual(getSupplierBalanceSummary(db, sup.id).debt_balance, 80000);
  assert.strictEqual(db.prepare('SELECT paid_amount FROM purchases WHERE id = ?').get(pur2.id).paid_amount, 0);

  // 12. Real PDF generation checks (Customer Statement, Supplier Statement, Thermal & A4 Receipts)
  const pdfCust = await generatePdfBuffer(buildCustomerStatementDocument(cust.id, { paperSize: 'a4' }));
  assert.ok(pdfCust.slice(0, 5).toString() === '%PDF-' && pdfCust.length > 1000, 'Customer statement PDF valid');
  const pdfSup = await generatePdfBuffer(buildSupplierStatementDocument(sup.id, { paperSize: 'a4' }));
  assert.ok(pdfSup.slice(0, 5).toString() === '%PDF-' && pdfSup.length > 1000, 'Supplier statement PDF valid');
  const pdfRec80 = await generatePdfBuffer(buildPaymentReceiptDocument('customer', p1.payment.id, { paperSize: 'thermal_80' }));
  assert.ok(pdfRec80.slice(0, 5).toString() === '%PDF-' && pdfRec80.length > 1000, 'Receipt 80mm PDF valid');
  const pdfRecA4 = await generatePdfBuffer(buildPaymentReceiptDocument('supplier', sp1.payment.id, { paperSize: 'a4' }));
  assert.ok(pdfRecA4.slice(0, 5).toString() === '%PDF-' && pdfRecA4.length > 1000, 'Receipt A4 PDF valid');

  // 13. Audit logs recorded
  const auditCount = db.prepare('SELECT COUNT(*) AS c FROM audit_logs').get().c;
  assert.ok(auditCount >= 8, `expected >= 8 audit logs, got ${auditCount}`);

  // 14. Idempotent backfill re-run
  backfillLedgerData(db);
  assert.strictEqual(getCustomerBalanceSummary(db, cust.id).net_balance, 45000);
  assert.strictEqual(getSupplierBalanceSummary(db, sup.id).debt_balance, 80000);

  console.log('✅ ALL 14 LEDGER / FIFO / AVATAR / PIN / SHIFT / PDF CHECKS PASSED!');
  console.log(`   PDF sizes: custStmt=${pdfCust.length}B supStmt=${pdfSup.length}B rec80=${pdfRec80.length}B recA4=${pdfRecA4.length}B auditLogs=${auditCount}`);

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  try { db.close(); } catch {}
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  process.exit(1);
});
