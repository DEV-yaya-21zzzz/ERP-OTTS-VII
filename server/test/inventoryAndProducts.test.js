'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'erp-otts-inv-test-'));
process.env.ERP_OTTS_DATA_DIR = tmpDir;
process.env.PORT = '0';

const db = require('../src/db');
const { isValidEan13, allocateInternalEan13 } = require('../src/utils/ean13');
const {
  buildLabelsDocument,
  buildPromoPosterDocument,
  buildStockReportDocument,
} = require('../src/print/documentBuilder');
const { generatePdfBuffer } = require('../src/print/pdfEngine');
const { app } = require('../src/index');

async function req(baseUrl, method, urlPath, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, data };
}

async function run() {
  const srv = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = srv.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    console.log('1) Auth setup with admin + PIN...');
    const setupRes = await req(baseUrl, 'POST', '/api/auth/setup', {
      body: {
        store_name: 'متجر OTTS التجريبي',
        username: 'admin',
        password: 'password123',
        full_name: 'مدير المتجر',
        pin_code: '2468',
      },
    });
    assert.strictEqual(setupRes.status, 200, JSON.stringify(setupRes.data));
    const token = setupRes.data.token;
    assert.ok(token, 'JWT token returned');

    console.log('2) EAN-13 internal generation (prefix 2, valid check digit, zero duplicates)...');
    const generated = new Set();
    for (let i = 0; i < 50; i += 1) {
      const code = allocateInternalEan13(db);
      assert.strictEqual(code.startsWith('2'), true, `Must start with 2: ${code}`);
      assert.strictEqual(isValidEan13(code), true, `Must be valid EAN-13: ${code}`);
      assert.strictEqual(generated.has(code), false, `Duplicate EAN-13: ${code}`);
      generated.add(code);
    }

    console.log('3) Create product, enforce unique barcode, continuous scan restock & audit...');
    const p1 = await req(baseUrl, 'POST', '/api/products', {
      token,
      body: {
        name: 'زيت المائدة 5 لتر',
        barcode: '6130001112223',
        sell_price: 700,
        buy_price: 600,
        stock_quantity: 10,
        min_stock: 12,
        category: 'مواد غذائية',
        location: 'A-1',
      },
    });
    assert.strictEqual(p1.status, 201);
    assert.strictEqual(p1.data.location, 'A-1');

    const dup = await req(baseUrl, 'POST', '/api/products', {
      token,
      body: { name: 'منتج مكرر', barcode: '6130001112223', sell_price: 100 },
    });
    assert.strictEqual(dup.status, 409, 'Known barcode MUST never create a second product');
    assert.strictEqual(dup.data.code, 'DUPLICATE_BARCODE');

    const restock = await req(baseUrl, 'POST', `/api/products/${p1.data.id}/adjust`, {
      token,
      body: { delta: 5, reason: 'scan_restock', note: 'اختبار مسح متواصل' },
    });
    assert.strictEqual(restock.status, 200);
    assert.strictEqual(restock.data.stock_quantity, 15);

    const mov = await req(baseUrl, 'GET', `/api/products/${p1.data.id}/movements`, { token });
    assert.strictEqual(mov.data.movements[0].user_name, 'مدير المتجر', 'Stock movement must record user');

    const dec = await req(baseUrl, 'POST', `/api/products/${p1.data.id}/decrement`, { token });
    assert.strictEqual(dec.status, 200);
    assert.strictEqual(dec.data.stock_quantity, 14);

    console.log('4) POS Sell & Add (needs_review) + Manager PIN confirmation...');
    const quick = await req(baseUrl, 'POST', '/api/products', {
      token,
      body: {
        name: 'عصير طبيعي جديد',
        barcode: '6139990001114',
        sell_price: 150,
        stock_quantity: 1,
        needs_review: true,
      },
    });
    assert.strictEqual(quick.status, 201);
    assert.strictEqual(quick.data.needs_review, true);

    const badApprove = await req(baseUrl, 'POST', `/api/products/${quick.data.id}/approve`, {
      token,
      body: { pin: '0000' },
    });
    assert.strictEqual(badApprove.status, 403, 'Wrong PIN must be rejected');

    const goodApprove = await req(baseUrl, 'POST', `/api/products/${quick.data.id}/approve`, {
      token,
      body: { pin: '2468' },
    });
    assert.strictEqual(goodApprove.status, 200);
    assert.strictEqual(goodApprove.data.needs_review, false);

    console.log('5) Import preview validation & duplicate detection (no save before confirm)...');
    const previewRes = await req(baseUrl, 'POST', '/api/products/import/preview', {
      token,
      body: {
        items: [
          { name: 'سكر أبيض', barcode: '6130005556667', sell_price: 100, stock_quantity: 20 },
          { name: 'زيت مكرر', barcode: '6130001112223', sell_price: 700, stock_quantity: 5 },
          { name: '', barcode: '123', sell_price: -5, stock_quantity: 1 },
          { name: 'مكرر داخل الملف', barcode: '6130005556667', sell_price: 100, stock_quantity: 2 },
        ],
      },
    });
    assert.strictEqual(previewRes.status, 200);
    assert.strictEqual(previewRes.data.summary.newItems, 1);
    assert.strictEqual(previewRes.data.summary.duplicateDb, 1);
    assert.strictEqual(previewRes.data.summary.duplicateFile, 1);
    assert.strictEqual(previewRes.data.summary.errors, 2);

    console.log('6) Promotions single source of truth (POS == Labels == Posters) + reprint queue...');
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10);
    const promo = await req(baseUrl, 'POST', '/api/inventory/promotions', {
      token,
      body: {
        product_id: p1.data.id,
        title: 'تخفيض خاص',
        promo_price: 560,
        starts_at: today,
        ends_at: tomorrow,
      },
    });
    assert.strictEqual(promo.status, 201);

    const pFetch = await req(baseUrl, 'GET', `/api/products/${p1.data.id}`, { token });
    assert.strictEqual(pFetch.data.effective_sell_price, 560, 'Product effective price must equal promo price');

    // Create POS invoice WITHOUT custom price -> server MUST apply active promo price 560!
    const inv = await req(baseUrl, 'POST', '/api/invoices', {
      token,
      body: {
        items: [{ product_id: p1.data.id, quantity: 2 }],
        payment_method: 'cash',
      },
    });
    assert.strictEqual(inv.status, 201, JSON.stringify(inv.data));
    assert.strictEqual(inv.data.total_sell_amount, 1120, 'POS invoice total MUST equal promo price * qty (560*2=1120)');

    // Labels doc MUST carry the exact same price (560)
    const labelDoc = buildLabelsDocument([{ product_id: p1.data.id, quantity: 1 }], { paperSize: 'label_58x40' });
    assert.strictEqual(labelDoc.labels[0].price, 560, 'Label price MUST equal POS promo price');

    // Reprint queue MUST contain product after price/promo change
    const reprints = await req(baseUrl, 'GET', '/api/inventory/reprints?status=pending', { token });
    assert.ok(reprints.data.some((r) => r.product_id === p1.data.id), 'Reprint queue must flag changed price');

    // Expired promo must NOT apply
    await req(baseUrl, 'DELETE', `/api/inventory/promotions/${promo.data.id}`, { token });
    const pAfter = await req(baseUrl, 'GET', `/api/products/${p1.data.id}`, { token });
    assert.strictEqual(pAfter.data.effective_sell_price, 700, 'Price reverts after promo removed');

    console.log('7) Inventory count (pause/resume + manager PIN confirm)...');
    const cnt = await req(baseUrl, 'POST', '/api/inventory/counts', {
      token,
      body: { scope_type: 'location', scope_value: 'A-1', title: 'جرد الرف A-1' },
    });
    assert.strictEqual(cnt.status, 201);
    const sc = await req(baseUrl, 'POST', `/api/inventory/counts/${cnt.data.id}/scan`, {
      token,
      body: { barcode: '6130001112223', counted_qty: 20, mode: 'set' },
    });
    assert.strictEqual(sc.status, 200);
    assert.strictEqual(sc.data.item.diff_qty, 8); // 20 - (14-2=12)

    assert.strictEqual((await req(baseUrl, 'POST', `/api/inventory/counts/${cnt.data.id}/pause`, { token })).status, 200);
    assert.strictEqual((await req(baseUrl, 'POST', `/api/inventory/counts/${cnt.data.id}/resume`, { token })).status, 200);
    assert.strictEqual((await req(baseUrl, 'POST', `/api/inventory/counts/${cnt.data.id}/apply`, { token, body: { pin: '9999' } })).status, 403);
    const appRes = await req(baseUrl, 'POST', `/api/inventory/counts/${cnt.data.id}/apply`, { token, body: { pin: '2468' } });
    assert.strictEqual(appRes.status, 200);
    assert.strictEqual(appRes.data.adjustedProducts, 1);

    const pAfterCount = await req(baseUrl, 'GET', `/api/products/${p1.data.id}`, { token });
    assert.strictEqual(pAfterCount.data.stock_quantity, 20);

    console.log('8) CSV report UTF-8 BOM check...');
    const csvFetch = await fetch(`${baseUrl}/api/inventory/report.csv?scope=all`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.strictEqual(csvFetch.status, 200);
    const csvBuf = Buffer.from(await csvFetch.arrayBuffer());
    assert.deepStrictEqual(
      [csvBuf[0], csvBuf[1], csvBuf[2]],
      [0xef, 0xbb, 0xbf],
      'CSV bytes must start with UTF-8 BOM (EF BB BF) for Excel Arabic'
    );
    const csvText = csvBuf.toString('utf8');
    assert.ok(csvText.includes('زيت المائدة 5 لتر'), 'CSV must contain Arabic product name');

    console.log('9) Movement analytics (new product NEVER marked stagnant)...');
    db.prepare(
      `INSERT INTO products (id, name, barcode, buy_price, sell_price, stock_quantity, created_at)
       VALUES ('old-stagnant-1', 'منتج قديم راكد', '6137778889990', 250, 400, 10, datetime('now', 'localtime', '-90 days'))`
    ).run();
    const movRes = await req(baseUrl, 'GET', '/api/inventory/movement?days=30&stagnantDays=60', { token });
    assert.strictEqual(movRes.status, 200);
    assert.ok(movRes.data.stagnantProducts.some((p) => p.id === 'old-stagnant-1'), 'Old unsold product MUST be stagnant');
    assert.ok(!movRes.data.stagnantProducts.some((p) => p.id === quick.data.id), 'New product (<60d) MUST NEVER be stagnant');
    const oldItem = movRes.data.stagnantProducts.find((p) => p.id === 'old-stagnant-1');
    assert.strictEqual(oldItem.tied_value_cent, 250000, 'Tied-up value must be exact centimes (10 * 250 * 100)');

    console.log('10) PDF generation check (EAN-13 labels, custom size, A4 sheet, posters, stock report)...');
    const eanCode = allocateInternalEan13(db);
    await req(baseUrl, 'PUT', `/api/products/${quick.data.id}`, { token, body: { barcode: eanCode } });
    for (const [paper, extra] of [
      ['label_40x30', {}],
      ['label_50x30', {}],
      ['label_58x30', {}],
      ['label_58x40', {}],
      ['custom', { widthMm: 65, heightMm: 35 }],
      ['a4', {}],
    ]) {
      const buf = await generatePdfBuffer(buildLabelsDocument([{ product_id: quick.data.id, quantity: 3 }], { paperSize: paper, ...extra }));
      assert.ok(buf.subarray(0, 5).toString() === '%PDF-' && buf.length > 500, `Label PDF failed for ${paper}`);
    }
    const posterA4 = await generatePdfBuffer(buildPromoPosterDocument(p1.data.id, { paperSize: 'a4', template: 'otts', promoPrice: 550, endsAt: tomorrow }));
    const posterA5 = await generatePdfBuffer(buildPromoPosterDocument(p1.data.id, { paperSize: 'a5', template: 'bold', promoPrice: 550, endsAt: tomorrow }));
    const stockPdf = await generatePdfBuffer(buildStockReportDocument('all'));
    assert.ok(posterA4.subarray(0, 5).toString() === '%PDF-' && posterA4.length > 800);
    assert.ok(posterA5.subarray(0, 5).toString() === '%PDF-' && posterA5.length > 800);
    assert.ok(stockPdf.subarray(0, 5).toString() === '%PDF-' && stockPdf.length > 800);

    console.log('11) 10,000-product performance benchmark...');
    const seedStart = Date.now();
    const ins10k = db.prepare(
      `INSERT INTO products (id, name, barcode, category, location, buy_price, sell_price, stock_quantity, min_stock)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    db.transaction(() => {
      for (let i = 0; i < 10000; i += 1) {
        ins10k.run(
          `bench-${i}`,
          `منتج تجريبي رقم ${i} للأداء`,
          `2900000${String(i).padStart(6, '0')}`,
          i % 10 === 0 ? 'مواد غذائية' : i % 5 === 0 ? 'مشروبات' : 'عام',
          `R-${(i % 20) + 1}`,
          100 + (i % 500),
          150 + (i % 700),
          i % 100,
          10
        );
      }
    })();
    const seedMs = Date.now() - seedStart;

    const t0 = performance.now();
    const listRes = await req(baseUrl, 'GET', '/api/products?paginated=1&page=1&pageSize=48', { token });
    const listMs = Math.round((performance.now() - t0) * 10) / 10;
    assert.strictEqual(listRes.data.items.length, 48);
    assert.ok(listRes.data.total >= 10000);

    const t1 = performance.now();
    const bcRes = await req(baseUrl, 'GET', '/api/products/by-barcode/2900000007543', { token });
    const bcMs = Math.round((performance.now() - t1) * 10) / 10;
    assert.strictEqual(bcRes.data.found, true);

    const t2 = performance.now();
    const srchRes = await req(baseUrl, 'GET', '/api/products?paginated=1&page=1&pageSize=48&search=7543', { token });
    const srchMs = Math.round((performance.now() - t2) * 10) / 10;
    assert.ok(srchRes.data.total >= 1);

    const t3 = performance.now();
    const metaRes = await req(baseUrl, 'GET', '/api/products/meta', { token });
    const metaMs = Math.round((performance.now() - t3) * 10) / 10;
    assert.ok(metaRes.data.summary.total >= 10000);

    const planBarcode = db.prepare("EXPLAIN QUERY PLAN SELECT * FROM products WHERE barcode = '2900000007543'").all();
    console.log(
      JSON.stringify({
        PASS: true,
        benchmark_10k: { seedMs, listPage48Ms: listMs, barcodeLookupMs: bcMs, searchMs: srchMs, metaAggregateMs: metaMs, planBarcode },
        pdfSizesBytes: { posterA4: posterA4.length, posterA5: posterA5.length, stockPdf: stockPdf.length },
      }, null, 2)
    );
  } finally {
    srv.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
