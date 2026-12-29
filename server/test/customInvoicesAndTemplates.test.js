'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-otts-test-'));
const TMP_INVOICES_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-otts-invoices-'));
const SAMPLE_PDF_DIR = path.join(TMP_DATA_DIR, 'sample-pdfs');
fs.mkdirSync(SAMPLE_PDF_DIR, { recursive: true });

process.env.ERP_OTTS_DATA_DIR = TMP_DATA_DIR;
process.env.JWT_SECRET = 'test-secret-for-automated-suite-only';

const db = require('../src/db');
const { startServer } = require('../src/index');
const {
  BUILTIN_TEMPLATE_PRESETS,
  TEMPLATE_DOC_TYPES,
  resolveTemplateById,
} = require('../src/utils/invoiceTemplates');
const {
  buildInvoicesDocument,
  buildCustomDocumentModel,
} = require('../src/print/documentBuilder');
const { generatePdfBuffer } = require('../src/print/pdfEngine');
const {
  resolveCustomDocumentSaveTarget,
  resolveInvoiceSaveTarget,
} = require('../src/utils/invoiceNaming');

let server;
let baseUrl;
let token;
let prodA;
let prodB;
let lowStockProd;
let customerB2b;
let supplierMain;
let devisId;
let wholesalePrepId;
let wholesaleClientDraftId;
let customerInvoiceId;
let customTemplateId;

async function apiReq(method, route, body) {
  const headers = { 'Content-Type': 'application/json', Connection: 'close' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${route}`, {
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
  return { status: res.status, data: json, headers: res.headers };
}

test.before(async () => {
  server = await startServer({ port: 0, host: '127.0.0.1' });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  // Initial setup
  const setupRes = await apiReq('POST', '/api/auth/setup', {
    store_name: 'مؤسسة الأطلس للتجارة العامة',
    phone: '0550 12 34 56',
    address: 'حي البدر، رقم 14',
    tax_id: '002416012345678',
    currency: 'DZD',
    username: 'admin',
    password: 'password123',
    full_name: 'مدير الاختبار',
    invoices_folder: TMP_INVOICES_DIR,
    invoices_folder_configured: true,
  });
  assert.equal(setupRes.status, 200, `setup failed: ${JSON.stringify(setupRes.data)}`);
  token = setupRes.data.token;

  // Store fiscal metadata
  const storeRes = await apiReq('PUT', '/api/settings/store', {
    store_name: 'مؤسسة الأطلس للتجارة العامة',
    phone: '0550 12 34 56',
    address: 'حي البدر، رقم 14',
    wilaya: 'الجزائر',
    commune: 'القبة',
    tax_id: '002416012345678',
    rc: '16/00-0987654B24',
    nis: '002416010987654',
    ai: '16051234567',
    legal_form: 'SARL',
    capital_social: '1 000 000 DZD',
    receipt_footer: 'شكراً لثقتكم — البضاعة المباعة لا ترد إلا خلال 7 أيام',
  });
  assert.equal(storeRes.status, 200);

  // Settings with TVA 19%, Timbre ON, invoicesFolder pointing to temp dir
  const cfgRes = await apiReq('PUT', '/api/settings', {
    taxRegime: 'reel',
    taxRate: 19,
    enableTimbreFiscal: true,
    invoiceDocLang: 'ar',
    maxDiscountPercent: 25,
    lowStockThreshold: 5,
    invoicesFolder: TMP_INVOICES_DIR,
    invoicesFolderConfigured: true,
  });
  assert.equal(cfgRes.status, 200);

  // Seed products
  const p1 = await apiReq('POST', '/api/products', {
    name: 'حاسوب محمول Dell Latitude 5540',
    buy_price: 95000,
    sell_price: 125000,
    wholesale_price: 112000,
    half_wholesale_price: 118000,
    stock_quantity: 20,
    sku: 'DELL-5540',
    barcode: '6130001000011',
    unit: 'قطعة',
  });
  assert.equal(p1.status, 201);
  prodA = p1.data;

  const p2 = await apiReq('POST', '/api/products', {
    name: 'طابعة حرارية Epson TM-T20III',
    buy_price: 22000,
    sell_price: 32000,
    wholesale_price: 27500,
    half_wholesale_price: 29500,
    stock_quantity: 15,
    sku: 'EPS-TMT20',
    barcode: '6130001000028',
    unit: 'جهاز',
  });
  assert.equal(p2.status, 201);
  prodB = p2.data;

  const p3 = await apiReq('POST', '/api/products', {
    name: 'ورق حراري 80mm (علبة 10 لفات)',
    buy_price: 1100,
    sell_price: 1800,
    wholesale_price: 1450,
    stock_quantity: 2,
    low_stock_threshold: 10,
    sku: 'PAP-80MM',
    barcode: '6130001000035',
    unit: 'علبة',
  });
  assert.equal(p3.status, 201);
  lowStockProd = p3.data;

  // Seed B2B Customer
  const cRes = await apiReq('POST', '/api/customers', {
    name: 'شركة النخبة للتوزيع',
    phone: '0661 88 99 00',
    address: 'المنطقة الصناعية وادي السمار',
    wilaya: 'الجزائر',
    commune: 'وادي السمار',
    price_tier: 'wholesale',
    rc: '16/00-1122334B20',
    nif: '002016001122334',
    nis: '002016000011223',
    ai: '16021122334',
  });
  assert.equal(cRes.status, 201);
  customerB2b = cRes.data;

  // Seed Supplier
  const sRes = await apiReq('POST', '/api/suppliers', {
    name: 'مستورد الحميز للإعلام الآلي',
    phone: '0551 77 66 55',
    address: 'الحميز، الدار البيضاء',
  });
  assert.equal(sRes.status, 201);
  supplierMain = sRes.data;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  try {
    db.close();
  } catch {
    /* ignore */
  }
  fs.rmSync(TMP_DATA_DIR, { recursive: true, force: true });
  fs.rmSync(TMP_INVOICES_DIR, { recursive: true, force: true });
});

test('1. Built-in 24+ templates list & PDF generation across sizes/languages', async () => {
  assert.ok(BUILTIN_TEMPLATE_PRESETS.length >= 24, `expected >= 24 presets, got ${BUILTIN_TEMPLATE_PRESETS.length}`);

  const listRes = await apiReq('GET', '/api/invoice-templates');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.presets.length, BUILTIN_TEMPLATE_PRESETS.length);
  assert.equal(listRes.data.docTypes.length, 6);

  // Create a sample invoice for PDF rendering
  const invRes = await apiReq('POST', '/api/invoices', {
    items: [
      { product_id: prodA.id, quantity: 1, unit_sell_price: prodA.sell_price },
      { product_id: prodB.id, quantity: 2, unit_sell_price: prodB.sell_price },
    ],
    customer_id: customerB2b.id,
    payment_method: 'cash',
    invoice_type: 'customer_invoice',
  });
  assert.equal(invRes.status, 201);
  const sampleInvId = invRes.data.id;

  // Every single preset renders a non-empty valid PDF buffer
  for (const preset of BUILTIN_TEMPLATE_PRESETS) {
    const paper = preset.category === 'thermal' ? 'thermal_80' : 'a4';
    const lang = preset.id.includes('fr') ? 'fr' : preset.id.includes('bilingual') ? 'bilingual' : 'ar';
    const docModel = buildInvoicesDocument([sampleInvId], {
      paperSize: paper,
      lang,
      templateId: preset.id,
    });
    const pdfBuf = await generatePdfBuffer(docModel);
    assert.ok(pdfBuf.length > 1000, `preset ${preset.id} produced tiny PDF (${pdfBuf.length})`);
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
  }

  // Test paper sizes and languages explicitly (including A5, thermal_58)
  for (const paperSize of ['a4', 'a5', 'thermal_80', 'thermal_58']) {
    for (const lang of ['ar', 'fr', 'bilingual']) {
      const model = buildInvoicesDocument([sampleInvId], {
        paperSize,
        lang,
        templateId: paperSize.startsWith('thermal') ? 'thermal-classic-80' : 'dz-dgi-classic-blue',
      });
      const buf = await generatePdfBuffer(model);
      assert.ok(buf.length > 1000, `${paperSize}/${lang} PDF failed`);
    }
  }

  // Clean up test invoice so subsequent accounting isolation assertions start fresh
  db.prepare('DELETE FROM invoice_items WHERE invoice_id = ?').run(sampleInvId);
  db.prepare('DELETE FROM invoices WHERE id = ?').run(sampleInvId);
  db.prepare('UPDATE products SET stock_quantity = 20 WHERE id = ?').run(prodA.id);
  db.prepare('UPDATE products SET stock_quantity = 15 WHERE id = ?').run(prodB.id);
  db.prepare('DELETE FROM stock_movements').run();
});

test('2. Custom template CRUD, built-in protection (403), defaults & delete reset', async () => {
  const builtinId = BUILTIN_TEMPLATE_PRESETS[0].id;
  const editBuiltin = await apiReq('PUT', `/api/invoice-templates/${builtinId}`, { name: 'Hack' });
  assert.equal(editBuiltin.status, 403);
  const delBuiltin = await apiReq('DELETE', `/api/invoice-templates/${builtinId}`);
  assert.equal(delBuiltin.status, 403);

  const created = await apiReq('POST', '/api/invoice-templates', {
    base_preset_id: 'dz-dgi-classic-blue',
    name: 'قالب النخبة المخصص',
    category: 'b2b',
    config: {
      primaryColor: '#0f766e',
      accentColor: '#f0fdfa',
      watermarkText: 'معتمد',
      customHeaderNote: 'وثيقة تجارية رسمية',
      showSignatureBox: true,
      showStampBox: true,
    },
  });
  assert.equal(created.status, 201);
  customTemplateId = created.data.id;
  assert.equal(created.data.config.primaryColor, '#0f766e');

  const updated = await apiReq('PUT', `/api/invoice-templates/${customTemplateId}`, {
    name: 'قالب النخبة المخصص v2',
    config: { ...created.data.config, primaryColor: '#1d4ed8' },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.name, 'قالب النخبة المخصص v2');

  // Set default for all 6 doc types
  const defaultsMap = {};
  for (const dt of TEMPLATE_DOC_TYPES) {
    defaultsMap[dt] = customTemplateId;
  }
  const defRes = await apiReq('PUT', '/api/invoice-templates/defaults', defaultsMap);
  assert.equal(defRes.status, 200);
  for (const dt of TEMPLATE_DOC_TYPES) {
    assert.equal(defRes.data.defaults[dt], customTemplateId);
  }

  // Verify resolveTemplateById picks up custom template
  const resolved = resolveTemplateById(db, '', 'devis');
  assert.equal(resolved.id, customTemplateId);

  // Deleting custom template cascades defaults back to built-in presets
  const tempTpl = await apiReq('POST', '/api/invoice-templates', {
    base_preset_id: 'devis-minimal-clean',
    name: 'قالب مؤقت للحذف',
    category: 'devis',
    config: { primaryColor: '#7c3aed' },
  });
  assert.equal(tempTpl.status, 201);
  await apiReq('PUT', '/api/invoice-templates/defaults', { devis: tempTpl.data.id });
  const delRes = await apiReq('DELETE', `/api/invoice-templates/${tempTpl.data.id}`);
  assert.equal(delRes.status, 200);
  const afterList = await apiReq('GET', '/api/invoice-templates');
  assert.notEqual(afterList.data.defaults.devis, tempTpl.data.id);
});

test('3. Devis accounting & stock isolation', async () => {
  const beforeDash = (await apiReq('GET', '/api/dashboard/stats')).data;
  const beforeAcc = (await apiReq('GET', '/api/invoices/accountant-summary')).data;
  const stockABefore = (await apiReq('GET', `/api/products/${prodA.id}`)).data.stock_quantity;

  const devisRes = await apiReq('POST', '/api/custom-documents', {
    doc_kind: 'devis',
    template_id: customTemplateId,
    doc_lang: 'bilingual',
    show_tax_fields: true,
    customer_id: customerB2b.id,
    valid_until: '2026-12-31',
    tax_rate: 19,
    discount_amount: 5000,
    notes: 'الأسعار صالحة لمدة 15 يوماً',
    items: [
      { product_id: prodA.id, quantity: 2, unit_price: 120000 },
      { is_manual: true, item_name: 'تركيب وتهيئة الشبكة المحلية', unit: 'خدمة', quantity: 1, unit_price: 15000 },
    ],
  });
  assert.equal(devisRes.status, 201, JSON.stringify(devisRes.data));
  devisId = devisRes.data.id;
  assert.equal(devisRes.data.subtotal, 255000);
  assert.equal(devisRes.data.items.length, 2);

  // Confirm ZERO impact on stock, dashboard, and accountant summary
  const stockAAfter = (await apiReq('GET', `/api/products/${prodA.id}`)).data.stock_quantity;
  const afterDash = (await apiReq('GET', '/api/dashboard/stats')).data;
  const afterAcc = (await apiReq('GET', '/api/invoices/accountant-summary')).data;

  assert.equal(stockAAfter, stockABefore);
  assert.equal(afterDash.totalInvoices, beforeDash.totalInvoices);
  assert.equal(afterDash.totalRevenue, beforeDash.totalRevenue);
  assert.equal(afterAcc.invoiceCount, beforeAcc.invoiceCount);
  assert.equal(afterAcc.netSalesHt, beforeAcc.netSalesHt);
});

test('4. Devis conversion: HAS_MANUAL_ITEMS guard, skipManual, stock deduction, double-convert 409', async () => {
  const stockBefore = (await apiReq('GET', `/api/products/${prodA.id}`)).data.stock_quantity;

  // Without skipManual -> 400 HAS_MANUAL_ITEMS
  const guardRes = await apiReq('POST', `/api/custom-documents/${devisId}/convert-to-invoice`, {});
  assert.equal(guardRes.status, 400);
  assert.equal(guardRes.data.code, 'HAS_MANUAL_ITEMS');

  // With skipManual -> 201, stock decremented by 2, stock_movements logged
  const convRes = await apiReq('POST', `/api/custom-documents/${devisId}/convert-to-invoice`, {
    skipManual: true,
    payment_method: 'cash',
  });
  assert.equal(convRes.status, 201, JSON.stringify(convRes.data));
  assert.equal(convRes.data.document.status, 'converted');
  assert.equal(convRes.data.invoice.invoice_type, 'customer_invoice');

  const stockAfter = (await apiReq('GET', `/api/products/${prodA.id}`)).data.stock_quantity;
  assert.equal(stockAfter, stockBefore - 2);

  const mov = db
    .prepare('SELECT * FROM stock_movements WHERE product_id = ? AND ref_id = ?')
    .get(prodA.id, convRes.data.invoice.invoice_number);
  assert.ok(mov, 'stock_movement should be recorded');
  assert.equal(mov.delta, -2);

  // Double convert -> 409 Conflict
  const twice = await apiReq('POST', `/api/custom-documents/${devisId}/convert-to-invoice`, { skipManual: true });
  assert.equal(twice.status, 409);

  // Editing converted doc -> 409 Conflict
  const editConverted = await apiReq('PUT', `/api/custom-documents/${devisId}`, { notes: 'tamper' });
  assert.equal(editConverted.status, 409);
});

test('5. Wholesale prep workflow: low-stock, budget, checklist, convert-to-purchase (onlyChecked + createMissingProducts)', async () => {
  const lowRes = await apiReq('GET', '/api/custom-documents/low-stock-suggestions');
  assert.equal(lowRes.status, 200);
  assert.ok(lowRes.data.some((p) => p.id === lowStockProd.id));

  const prepRes = await apiReq('POST', '/api/custom-documents', {
    doc_kind: 'wholesale_prep',
    doc_lang: 'ar',
    show_tax_fields: false,
    supplier_id: supplierMain.id,
    wholesale_zone: 'الحميز — شارع الإعلام الآلي',
    expected_budget: 25000,
    items: [
      { product_id: lowStockProd.id, quantity: 10, unit_price: 1050 },
      { is_manual: true, item_name: 'كابل HDMI 4K 3m جديد', unit: 'قطعة', quantity: 5, unit_price: 600 },
    ],
  });
  assert.equal(prepRes.status, 201, JSON.stringify(prepRes.data));
  wholesalePrepId = prepRes.data.id;
  assert.equal(prepRes.data.grand_total, 13500);
  assert.equal(prepRes.data.tax_amount, 0);

  // Toggle check on first item
  const firstItem = prepRes.data.items[0];
  const chkRes = await apiReq(
    'PATCH',
    `/api/custom-documents/${wholesalePrepId}/items/${firstItem.id}/check`,
    { checked: true }
  );
  assert.equal(chkRes.status, 200);
  assert.equal(chkRes.data.checked, true);

  // Without createMissingProducts or skipManual (when converting all) -> 400 HAS_MANUAL_ITEMS
  const guardRes = await apiReq('POST', `/api/custom-documents/${wholesalePrepId}/convert-to-purchase`, {});
  assert.equal(guardRes.status, 400);
  assert.equal(guardRes.data.code, 'HAS_MANUAL_ITEMS');

  // Test PDF rendering of wholesale_prep with budget & checklist
  const prepModel = buildCustomDocumentModel(wholesalePrepId, { paperSize: 'a4' });
  const prepPdf = await generatePdfBuffer(prepModel);
  assert.ok(prepPdf.length > 1000);

  const lowStockBefore = (await apiReq('GET', `/api/products/${lowStockProd.id}`)).data.stock_quantity;
  const prodCountBefore = (await apiReq('GET', '/api/products')).data.length;

  // Convert all with createMissingProducts: true
  const convRes = await apiReq('POST', `/api/custom-documents/${wholesalePrepId}/convert-to-purchase`, {
    createMissingProducts: true,
    payment_method: 'cash',
  });
  assert.equal(convRes.status, 201, JSON.stringify(convRes.data));
  assert.equal(convRes.data.document.status, 'converted');
  assert.ok(convRes.data.purchase.purchase_number);

  const lowStockAfter = (await apiReq('GET', `/api/products/${lowStockProd.id}`)).data;
  assert.equal(lowStockAfter.stock_quantity, lowStockBefore + 10);
  assert.equal(lowStockAfter.buy_price, 1050);

  const prodCountAfter = (await apiReq('GET', '/api/products')).data.length;
  assert.equal(prodCountAfter, prodCountBefore + 1);

  // Double convert -> 409
  const twice = await apiReq('POST', `/api/custom-documents/${wholesalePrepId}/convert-to-purchase`, {
    skipManual: true,
  });
  assert.equal(twice.status, 409);

  // Also test onlyChecked mode on a second prep document
  const prep2 = await apiReq('POST', '/api/custom-documents', {
    doc_kind: 'wholesale_prep',
    supplier_id: supplierMain.id,
    wholesale_zone: 'العلمة',
    items: [
      { product_id: prodB.id, quantity: 3, unit_price: 21500 },
      { is_manual: true, item_name: 'صنف غير محدد', unit: 'قطعة', quantity: 2, unit_price: 500 },
    ],
  });
  assert.equal(prep2.status, 201);
  await apiReq('PATCH', `/api/custom-documents/${prep2.data.id}/items/${prep2.data.items[0].id}/check`, {
    checked: true,
  });
  const prodBBefore = (await apiReq('GET', `/api/products/${prodB.id}`)).data.stock_quantity;
  const convOnly = await apiReq('POST', `/api/custom-documents/${prep2.data.id}/convert-to-purchase`, {
    onlyChecked: true,
  });
  assert.equal(convOnly.status, 201);
  const prodBAfter = (await apiReq('GET', `/api/products/${prodB.id}`)).data.stock_quantity;
  assert.equal(prodBAfter, prodBBefore + 3);
});

test('6. Wholesale client brokerage/draft vs real sale (stock + WHL- prefix)', async () => {
  const stockBefore = (await apiReq('GET', `/api/products/${prodB.id}`)).data.stock_quantity;

  // Mode A: brokerage/draft inside custom_documents (no stock deduction)
  const draftRes = await apiReq('POST', '/api/custom-documents', {
    doc_kind: 'wholesale_client',
    customer_id: customerB2b.id,
    show_tax_fields: true,
    items: [
      { product_id: prodB.id, quantity: 4, unit_price: prodB.wholesale_price },
      { is_manual: true, item_name: 'شاشة عرض مخصصة خارج المخزون', unit: 'وحدة', quantity: 2, unit_price: 45000 },
    ],
  });
  assert.equal(draftRes.status, 201);
  wholesaleClientDraftId = draftRes.data.id;
  assert.equal((await apiReq('GET', `/api/products/${prodB.id}`)).data.stock_quantity, stockBefore);

  // Mode B: real wholesale sale inside invoices (deducts stock, WHL- prefix)
  const realRes = await apiReq('POST', '/api/invoices', {
    invoice_type: 'wholesale_invoice',
    customer_id: customerB2b.id,
    payment_method: 'cheque',
    items: [{ product_id: prodB.id, quantity: 2, unit_sell_price: prodB.wholesale_price }],
  });
  assert.equal(realRes.status, 201, JSON.stringify(realRes.data));
  assert.ok(realRes.data.invoice_number.startsWith('WHL-'), `expected WHL- prefix, got ${realRes.data.invoice_number}`);
  assert.equal((await apiReq('GET', `/api/products/${prodB.id}`)).data.stock_quantity, stockBefore - 2);
});

test('7. Customer invoice: rejects manual items, enforces discount cap, applies TVA/Timbre & credit debt', async () => {
  // Reject non-catalog/manual item
  const badManual = await apiReq('POST', '/api/invoices', {
    invoice_type: 'customer_invoice',
    items: [{ product_id: '', quantity: 1, unit_sell_price: 5000 }],
  });
  assert.equal(badManual.status, 400);

  // Reject discount exceeding maxDiscountPercent (25%)
  const badDisc = await apiReq('POST', '/api/invoices', {
    invoice_type: 'customer_invoice',
    items: [{ product_id: prodA.id, quantity: 1, unit_sell_price: prodA.sell_price }],
    discount: prodA.sell_price * 0.5,
  });
  assert.equal(badDisc.status, 400);

  // Valid customer invoice with TVA (19%), Timbre (cash), and credit portion
  const stockBefore = (await apiReq('GET', `/api/products/${prodA.id}`)).data.stock_quantity;
  const custBefore = (await apiReq('GET', `/api/customers/${customerB2b.id}`)).data.customer;

  const cashInv = await apiReq('POST', '/api/invoices', {
    invoice_type: 'customer_invoice',
    customer_id: customerB2b.id,
    payment_method: 'cash',
    tax_rate: 19,
    discount: 5000,
    items: [{ product_id: prodA.id, quantity: 1, unit_sell_price: prodA.sell_price }],
  });
  assert.equal(cashInv.status, 201, JSON.stringify(cashInv.data));
  customerInvoiceId = cashInv.data.id;
  assert.equal(cashInv.data.total_sell_amount, 120000);
  assert.equal(cashInv.data.tax_amount, 22800);
  assert.ok(cashInv.data.timbre_amount > 0, 'cash invoice should calculate timbre fiscal');

  // Also test credit debt tracking
  const creditInv = await apiReq('POST', '/api/invoices', {
    invoice_type: 'customer_invoice',
    customer_id: customerB2b.id,
    payment_method: 'credit',
    credit_amount: 10000,
    items: [{ product_id: prodA.id, quantity: 1, unit_sell_price: prodA.sell_price }],
  });
  assert.equal(creditInv.status, 201);
  const custAfter = (await apiReq('GET', `/api/customers/${customerB2b.id}`)).data.customer;
  assert.equal(custAfter.balance_due, custBefore.balance_due + 10000);
  assert.equal((await apiReq('GET', `/api/products/${prodA.id}`)).data.stock_quantity, stockBefore - 2);

  // Verify GET /api/invoices/:id returns customer fiscal IDs
  const gotInv = await apiReq('GET', `/api/invoices/${customerInvoiceId}`);
  assert.equal(gotInv.status, 200);
  assert.equal(gotInv.data.customer_rc, customerB2b.rc);
  assert.equal(gotInv.data.customer_nif, customerB2b.nif);
});

test('8. Archive folder routing (Devis/, Wholesale/, Customers/<name>/) & FILE_EXISTS 409', async () => {
  const devisRow = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(devisId);
  const prepRow = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(wholesalePrepId);
  const draftRow = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(wholesaleClientDraftId);
  const invRow = db.prepare('SELECT * FROM invoices WHERE id = ?').get(customerInvoiceId);

  const devisTarget = resolveCustomDocumentSaveTarget(db, devisRow, '.pdf', TMP_INVOICES_DIR);
  assert.ok(devisTarget.filePath.includes(`${path.sep}Devis${path.sep}`), `unexpected devis path: ${devisTarget.filePath}`);

  const prepTarget = resolveCustomDocumentSaveTarget(db, prepRow, '.pdf', TMP_INVOICES_DIR);
  assert.ok(prepTarget.filePath.includes(`${path.sep}Wholesale${path.sep}`), `unexpected prep path: ${prepTarget.filePath}`);

  const draftTarget = resolveCustomDocumentSaveTarget(db, draftRow, '.pdf', TMP_INVOICES_DIR);
  assert.ok(draftTarget.filePath.includes(`${path.sep}Wholesale${path.sep}`), `unexpected wholesale client path: ${draftTarget.filePath}`);

  const custTarget = resolveInvoiceSaveTarget(db, invRow, '.pdf', TMP_INVOICES_DIR);
  assert.ok(custTarget.filePath.includes(`${path.sep}Customers${path.sep}`), `unexpected customer path: ${custTarget.filePath}`);

  // Real HTTP export-custom creates file, second call returns 409 FILE_EXISTS
  const exp1 = await apiReq('POST', '/api/print/export-custom', {
    documentId: wholesaleClientDraftId,
    format: 'pdf',
    paperSize: 'a4',
    lang: 'bilingual',
    folderOverride: TMP_INVOICES_DIR,
  });
  assert.equal(exp1.status, 200, JSON.stringify(exp1.data));
  assert.ok(fs.existsSync(exp1.data.filePath));

  const exp2 = await apiReq('POST', '/api/print/export-custom', {
    documentId: wholesaleClientDraftId,
    format: 'pdf',
    paperSize: 'a4',
    lang: 'bilingual',
    folderOverride: TMP_INVOICES_DIR,
  });
  assert.equal(exp2.status, 409);
  assert.equal(exp2.data.code, 'FILE_EXISTS');
});

test('9. Backup v5 export/restore round-trip & v4/v3 backward compatibility', async () => {
  const backupRes = await apiReq('GET', '/api/settings/backup');
  assert.equal(backupRes.status, 200);
  assert.equal(backupRes.data.schemaVersion, 5);
  assert.ok(Array.isArray(backupRes.data.invoiceDesignTemplates));
  assert.ok(backupRes.data.invoiceDesignTemplates.length >= 1);
  assert.ok(Array.isArray(backupRes.data.customDocuments));
  assert.ok(backupRes.data.customDocuments.length >= 3);
  assert.ok(Array.isArray(backupRes.data.customDocumentItems));
  assert.ok(backupRes.data.customDocumentItems.length >= 4);

  const savedV5 = backupRes.data;

  // Wipe new tables and verify restore brings everything back
  db.prepare('DELETE FROM custom_document_items').run();
  db.prepare('DELETE FROM custom_documents').run();
  db.prepare('DELETE FROM invoice_design_templates').run();

  const restV5 = await apiReq('POST', '/api/settings/restore', savedV5);
  assert.equal(restV5.status, 200, JSON.stringify(restV5.data));
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM invoice_design_templates').get().c, savedV5.invoiceDesignTemplates.length);
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM custom_documents').get().c, savedV5.customDocuments.length);
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM custom_document_items').get().c, savedV5.customDocumentItems.length);

  // Restore a v4 payload cleanly
  const v4Payload = { ...savedV5, schemaVersion: 4 };
  const restV4 = await apiReq('POST', '/api/settings/restore', v4Payload);
  assert.equal(restV4.status, 200, JSON.stringify(restV4.data));

  // Restore a v3 payload (lacking the newer keys) cleanly without error
  const v3Payload = { ...savedV5, schemaVersion: 3 };
  delete v3Payload.invoiceDesignTemplates;
  delete v3Payload.customDocuments;
  delete v3Payload.customDocumentItems;

  const restV3 = await apiReq('POST', '/api/settings/restore', v3Payload);
  assert.equal(restV3.status, 200, JSON.stringify(restV3.data));
});
