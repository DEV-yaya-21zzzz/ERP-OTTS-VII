const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const db = require('../db');
const { PRINTS_DIR } = require('../print/queue');
const { DEFAULT_APP_SETTINGS, sanitizeAppSettings } = require('../utils/fiscal');

function readAppSettings() {
  const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
  let parsed = {};
  try {
    parsed = row ? JSON.parse(row.config_json || '{}') : {};
  } catch {
    parsed = {};
  }
  return sanitizeAppSettings(parsed);
}

function readStoreProfile() {
  const row = db.prepare('SELECT * FROM store_profile LIMIT 1').get();
  if (!row) return null;
  return {
    ...row,
    is_setup_completed: !!row.is_setup_completed,
  };
}

exports.get = (req, res) => {
  try {
    res.json({
      settings: readAppSettings(),
      store: readStoreProfile(),
    });
  } catch (err) {
    console.error('Read settings error:', err);
    res.status(500).json({ error: 'تعذر قراءة الإعدادات' });
  }
};

exports.update = (req, res) => {
  try {
    const current = readAppSettings();
    const next = sanitizeAppSettings(req.body || {}, current);
    db.prepare(
      `INSERT INTO app_settings (id, config_json, updated_at)
       VALUES ('default', ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`
    ).run(JSON.stringify(next));

    res.json({
      settings: next,
      store: readStoreProfile(),
    });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(400).json({ error: 'تعذر حفظ الإعدادات' });
  }
};

exports.updateStore = (req, res) => {
  const store = readStoreProfile();
  if (!store) {
    return res.status(404).json({ error: 'ملف المتجر غير مهيأ' });
  }

  const {
    store_name,
    phone = store.phone || '',
    address = store.address || '',
    wilaya = store.wilaya || '',
    commune = store.commune || '',
    tax_id = store.tax_id || '',
    rc = store.rc || '',
    nis = store.nis || '',
    ai = store.ai || '',
    legal_form = store.legal_form || '',
    capital_social = store.capital_social || '',
    email = store.email || '',
    website = store.website || '',
    receipt_footer = store.receipt_footer || '',
    currency = store.currency || 'DZD',
    store_logo = store.store_logo || '',
  } = req.body || {};

  if (!store_name || !String(store_name).trim()) {
    return res.status(400).json({ error: 'اسم المتجر مطلوب' });
  }
  const logoStr = String(store_logo || '');
  if (logoStr.length > 3 * 1024 * 1024) {
    return res.status(400).json({ error: 'حجم الشعار كبير جداً (الحد الأقصى 2 ميغابايت)' });
  }

  try {
    db.prepare(
      `UPDATE store_profile SET
         store_name = ?,
         phone = ?,
         address = ?,
         wilaya = ?,
         commune = ?,
         tax_id = ?,
         rc = ?,
         nis = ?,
         ai = ?,
         legal_form = ?,
         capital_social = ?,
         email = ?,
         website = ?,
         receipt_footer = ?,
         currency = ?,
         store_logo = ?,
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      String(store_name).trim(),
      String(phone || '').trim(),
      String(address || '').trim(),
      String(wilaya || '').trim(),
      String(commune || '').trim(),
      String(tax_id || '').trim(),
      String(rc || '').trim(),
      String(nis || '').trim(),
      String(ai || '').trim(),
      String(legal_form || '').trim(),
      String(capital_social || '').trim(),
      String(email || '').trim(),
      String(website || '').trim(),
      String(receipt_footer || '').trim(),
      String(currency || 'DZD').trim(),
      logoStr,
      store.id
    );

    res.json({ store: readStoreProfile() });
  } catch (err) {
    console.error('Update store profile error:', err);
    res.status(500).json({ error: 'تعذر تحديث ملف المتجر' });
  }
};

exports.diagnostics = (req, res) => {
  try {
    const port = process.env.PORT || 5050;
    const interfaces = os.networkInterfaces();
    const lanIps = [];
    for (const entries of Object.values(interfaces)) {
      for (const info of entries || []) {
        if (info.family === 'IPv4' && !info.internal) {
          lanIps.push(info.address);
        }
      }
    }

    const counts = {
      products: db.prepare('SELECT COUNT(*) AS c FROM products').get().c,
      invoices: db.prepare('SELECT COUNT(*) AS c FROM invoices').get().c,
      customers: db.prepare('SELECT COUNT(*) AS c FROM customers').get().c,
      templates: db.prepare('SELECT COUNT(*) AS c FROM templates').get().c,
      invoiceDesignTemplates: db.prepare('SELECT COUNT(*) AS c FROM invoice_design_templates').get().c,
      customDocuments: db.prepare('SELECT COUNT(*) AS c FROM custom_documents').get().c,
      printJobs: db.prepare('SELECT COUNT(*) AS c FROM print_jobs').get().c,
      shifts: db.prepare('SELECT COUNT(*) AS c FROM pos_shifts').get().c,
    };

    const dbPath = db.DB_PATH || path.join(db.DATA_DIR, 'database.sqlite');
    const dbBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;

    let pdfCount = 0;
    let pdfBytes = 0;
    if (fs.existsSync(PRINTS_DIR)) {
      for (const name of fs.readdirSync(PRINTS_DIR)) {
        if (name.endsWith('.pdf')) {
          const st = fs.statSync(path.join(PRINTS_DIR, name));
          if (st.isFile()) {
            pdfCount += 1;
            pdfBytes += st.size;
          }
        }
      }
    }

    res.json({
      port: Number(port),
      lanUrls: lanIps.map((ip) => `http://${ip}:${port}`),
      counts,
      storage: {
        dbBytes,
        pdfCount,
        pdfBytes,
      },
      runtime: process.versions.electron ? 'electron' : 'node',
    });
  } catch (err) {
    console.error('Diagnostics error:', err);
    res.status(500).json({ error: 'تعذر جلب معلومات النظام' });
  }
};

exports.clearPrintsCache = (req, res) => {
  try {
    let deletedFiles = 0;
    let freedBytes = 0;
    if (fs.existsSync(PRINTS_DIR)) {
      for (const name of fs.readdirSync(PRINTS_DIR)) {
        if (!name.endsWith('.pdf')) continue;
        const full = path.join(PRINTS_DIR, name);
        const st = fs.statSync(full);
        if (st.isFile()) {
          fs.unlinkSync(full);
          deletedFiles += 1;
          freedBytes += st.size;
        }
      }
    }
    db.prepare("UPDATE print_jobs SET output_path = '' WHERE output_path != ''").run();
    res.json({ deletedFiles, freedBytes });
  } catch (err) {
    console.error('Clear prints cache error:', err);
    res.status(500).json({ error: 'تعذر مسح ملفات الطباعة المؤقتة' });
  }
};

exports.exportBackup = (req, res) => {
  try {
    const products = db.prepare('SELECT * FROM products').all();
    const productRelations = db.prepare('SELECT * FROM product_relations').all();
    const customers = db.prepare('SELECT * FROM customers').all();
    const customerPayments = db.prepare('SELECT * FROM customer_payments').all();
    const templates = db.prepare('SELECT * FROM templates').all().map((t) => ({
      ...t,
      items: JSON.parse(t.items || '[]'),
    }));
    const invoicesRaw = db.prepare('SELECT * FROM invoices ORDER BY created_at ASC').all();
    const allItems = db.prepare('SELECT * FROM invoice_items').all();
    const itemsByInv = new Map();
    for (const it of allItems) {
      const list = itemsByInv.get(it.invoice_id) || [];
      list.push(it);
      itemsByInv.set(it.invoice_id, list);
    }
    const invoices = invoicesRaw.map((inv) => ({
      ...inv,
      items: itemsByInv.get(inv.id) || [],
    }));
    const posShifts = db.prepare('SELECT * FROM pos_shifts').all();
    const cashMovements = db.prepare('SELECT * FROM cash_movements').all();
    const stockMovements = db.prepare('SELECT * FROM stock_movements').all();
    const suppliers = db.prepare('SELECT * FROM suppliers').all();
    const purchases = db.prepare('SELECT * FROM purchases').all();
    const purchaseItems = db.prepare('SELECT * FROM purchase_items').all();
    const supplierPayments = db.prepare('SELECT * FROM supplier_payments').all();
    const clientHistory = db.prepare('SELECT * FROM client_history').all();
    const supplierHistory = db.prepare('SELECT * FROM supplier_history').all();
    const ledgerAdjustments = db.prepare('SELECT * FROM ledger_adjustments').all();
    const expenses = db.prepare('SELECT * FROM expenses').all();
    const invoiceDesignTemplates = db.prepare('SELECT * FROM invoice_design_templates').all();
    const customDocuments = db.prepare('SELECT * FROM custom_documents').all();
    const customDocumentItems = db.prepare('SELECT * FROM custom_document_items').all();
    const printSettings = db.prepare("SELECT * FROM print_settings WHERE id = 'default'").get();

    res.json({
      schemaVersion: 5,
      exportedAt: new Date().toISOString(),
      settings: readAppSettings(),
      store: readStoreProfile(),
      printSettings,
      products,
      productRelations,
      customers,
      customerPayments,
      clientHistory,
      suppliers,
      purchases,
      purchaseItems,
      supplierPayments,
      supplierHistory,
      ledgerAdjustments,
      expenses,
      templates,
      invoiceDesignTemplates,
      customDocuments,
      customDocumentItems,
      invoices,
      posShifts,
      cashMovements,
      stockMovements,
    });
  } catch (err) {
    console.error('Export backup error:', err);
    res.status(500).json({ error: 'تعذر إنشاء النسخة الاحتياطية الكاملة' });
  }
};

exports.downloadSqliteBackup = (req, res) => {
  const tempFile = path.join(os.tmpdir(), `erp-otts-db-${crypto.randomUUID()}.sqlite`);
  try {
    const cleanTarget = tempFile.replace(/\\/g, '/').replace(/'/g, "''");
    db.exec(`VACUUM INTO '${cleanTarget}'`);
    const dateSlug = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="erp-otts-database-${dateSlug}.sqlite"`);
    const stream = fs.createReadStream(tempFile);
    stream.on('close', () => {
      try {
        if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
      } catch {
        /* ignore cleanup error */
      }
    });
    stream.pipe(res);
  } catch (err) {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch {
      /* ignore cleanup */
    }
    console.error('SQLite backup download error:', err);
    res.status(500).json({ error: 'تعذر إنشاء نسخة قاعدة البيانات SQLite' });
  }
};

exports.restoreBackup = (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ error: 'تنسيق ملف النسخة الاحتياطية غير صالح' });
  }

  const products = Array.isArray(payload.products) ? payload.products : [];
  const productRelations = Array.isArray(payload.productRelations) ? payload.productRelations : [];
  const customers = Array.isArray(payload.customers) ? payload.customers : [];
  const customerPayments = Array.isArray(payload.customerPayments) ? payload.customerPayments : [];
  const clientHistory = Array.isArray(payload.clientHistory) ? payload.clientHistory : [];
  const templates = Array.isArray(payload.templates) ? payload.templates : [];
  const invoices = Array.isArray(payload.invoices) ? payload.invoices : [];
  const posShifts = Array.isArray(payload.posShifts) ? payload.posShifts : [];
  const cashMovements = Array.isArray(payload.cashMovements) ? payload.cashMovements : [];
  const stockMovements = Array.isArray(payload.stockMovements) ? payload.stockMovements : [];
  const suppliers = Array.isArray(payload.suppliers) ? payload.suppliers : [];
  const purchases = Array.isArray(payload.purchases) ? payload.purchases : [];
  const purchaseItems = Array.isArray(payload.purchaseItems) ? payload.purchaseItems : [];
  const supplierPayments = Array.isArray(payload.supplierPayments) ? payload.supplierPayments : [];
  const supplierHistory = Array.isArray(payload.supplierHistory) ? payload.supplierHistory : [];
  const ledgerAdjustments = Array.isArray(payload.ledgerAdjustments) ? payload.ledgerAdjustments : [];
  const expenses = Array.isArray(payload.expenses) ? payload.expenses : [];
  const invoiceDesignTemplates = Array.isArray(payload.invoiceDesignTemplates) ? payload.invoiceDesignTemplates : [];
  const customDocuments = Array.isArray(payload.customDocuments) ? payload.customDocuments : [];
  const customDocumentItems = Array.isArray(payload.customDocumentItems) ? payload.customDocumentItems : [];

  if (products.length > 25000 || invoices.length > 100000) {
    return res.status(400).json({ error: 'حجم البيانات يتجاوز الحد المسموح للاستيراد' });
  }

  for (const p of products) {
    if (!p || !p.id || !String(p.name || '').trim()) {
      return res.status(400).json({ error: 'بيانات أحد المنتجات غير صالحة في الملف' });
    }
    const nums = [p.buy_price ?? 0, p.sell_price ?? 0, p.stock_quantity ?? 0, p.min_stock ?? 0].map(Number);
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      return res.status(400).json({ error: `قيم الأسعار أو المخزون غير صالحة للمنتج "${p.name}"` });
    }
  }

  for (const inv of invoices) {
    if (!inv || !inv.id || !inv.invoice_number) {
      return res.status(400).json({ error: 'بيانات إحدى الفواتير غير مكتملة في الملف' });
    }
  }

  try {
    const runRestore = db.transaction(() => {
      const upsertProd = db.prepare(`
        INSERT INTO products (
          id, name, description, image_url, buy_price, sell_price,
          half_wholesale_price, wholesale_price, wholesale_min_qty,
          stock_quantity, min_stock, category, barcode, sku, unit,
          expiry_date, brand_name, brand_logo, is_frozen, is_bundle, is_service, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description,
          image_url = excluded.image_url,
          buy_price = excluded.buy_price,
          sell_price = excluded.sell_price,
          half_wholesale_price = excluded.half_wholesale_price,
          wholesale_price = excluded.wholesale_price,
          wholesale_min_qty = excluded.wholesale_min_qty,
          stock_quantity = excluded.stock_quantity,
          min_stock = excluded.min_stock,
          category = excluded.category,
          barcode = excluded.barcode,
          sku = excluded.sku,
          unit = excluded.unit,
          expiry_date = excluded.expiry_date,
          brand_name = excluded.brand_name,
          brand_logo = excluded.brand_logo,
          is_frozen = excluded.is_frozen,
          is_bundle = excluded.is_bundle,
          is_service = excluded.is_service
      `);

      for (const p of products) {
        upsertProd.run(
          String(p.id),
          String(p.name).trim(),
          String(p.description || ''),
          String(p.image_url || ''),
          Number(p.buy_price) || 0,
          Number(p.sell_price) || 0,
          Number(p.half_wholesale_price) || 0,
          Number(p.wholesale_price) || 0,
          Math.max(1, Math.round(Number(p.wholesale_min_qty) || 10)),
          Math.round(Number(p.stock_quantity) || 0),
          Math.round(Number(p.min_stock) || 0),
          String(p.category || ''),
          String(p.barcode || ''),
          String(p.sku || ''),
          String(p.unit || 'قطعة'),
          String(p.expiry_date || ''),
          String(p.brand_name || ''),
          String(p.brand_logo || ''),
          p.is_frozen ? 1 : 0,
          p.is_bundle ? 1 : 0,
          p.is_service ? 1 : 0,
          p.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const upsertRel = db.prepare(`
        INSERT OR IGNORE INTO product_relations (id, parent_product_id, child_product_id, quantity, relation_type)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const r of productRelations) {
        if (!r?.id || !r.parent_product_id || !r.child_product_id) continue;
        upsertRel.run(
          String(r.id),
          String(r.parent_product_id),
          String(r.child_product_id),
          Math.max(1, Number(r.quantity) || 1),
          r.relation_type === 'accessory' ? 'accessory' : 'bundle_item'
        );
      }

      const upsertCust = db.prepare(`
        INSERT INTO customers (
          id, code, name, phone, phone2, email, contact_person, wilaya, commune, address,
          bank_account, rc, nif, nis, ai, price_tier, discount_percent, credit_limit,
          payment_terms_days, loyalty_points, avatar_url, avatar_thumb, client_history, notes, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          code = COALESCE(NULLIF(excluded.code, ''), customers.code),
          name = excluded.name,
          phone = excluded.phone,
          phone2 = excluded.phone2,
          email = excluded.email,
          contact_person = excluded.contact_person,
          wilaya = excluded.wilaya,
          commune = excluded.commune,
          address = excluded.address,
          bank_account = excluded.bank_account,
          rc = excluded.rc,
          nif = excluded.nif,
          nis = excluded.nis,
          ai = excluded.ai,
          price_tier = excluded.price_tier,
          discount_percent = excluded.discount_percent,
          credit_limit = excluded.credit_limit,
          payment_terms_days = excluded.payment_terms_days,
          loyalty_points = excluded.loyalty_points,
          avatar_url = excluded.avatar_url,
          avatar_thumb = excluded.avatar_thumb,
          client_history = excluded.client_history,
          notes = excluded.notes
      `);
      for (const c of customers) {
        if (!c?.id || !String(c.name || '').trim()) continue;
        upsertCust.run(
          String(c.id),
          String(c.code || ''),
          String(c.name).trim(),
          String(c.phone || ''),
          String(c.phone2 || ''),
          String(c.email || ''),
          String(c.contact_person || ''),
          String(c.wilaya || ''),
          String(c.commune || ''),
          String(c.address || ''),
          String(c.bank_account || ''),
          String(c.rc || ''),
          String(c.nif || ''),
          String(c.nis || ''),
          String(c.ai || ''),
          String(c.price_tier || 'retail'),
          Number(c.discount_percent) || 0,
          Number(c.credit_limit) || 0,
          Math.max(0, Math.round(Number(c.payment_terms_days) || 0)),
          Math.max(0, Math.round(Number(c.loyalty_points) || 0)),
          String(c.avatar_url || ''),
          String(c.avatar_thumb || ''),
          typeof c.client_history === 'string' ? c.client_history : JSON.stringify(c.client_history || []),
          String(c.notes || ''),
          c.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insertPay = db.prepare(`
        INSERT OR IGNORE INTO customer_payments (
          id, customer_id, invoice_id, shift_id, receipt_number, amount, payment_method,
          balance_before, balance_after, allocations_json, status, void_reason, voided_at,
          voided_by, created_by, affects_shift, note, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const cp of customerPayments) {
        if (!cp?.id || !cp.customer_id) continue;
        insertPay.run(
          String(cp.id),
          String(cp.customer_id),
          cp.invoice_id || null,
          cp.shift_id || null,
          String(cp.receipt_number || ''),
          Number(cp.amount) || 0,
          String(cp.payment_method || 'cash'),
          Number(cp.balance_before) || 0,
          Number(cp.balance_after) || 0,
          typeof cp.allocations_json === 'string' ? cp.allocations_json : JSON.stringify(cp.allocations || []),
          cp.status === 'voided' ? 'voided' : 'active',
          String(cp.void_reason || ''),
          cp.voided_at || null,
          String(cp.voided_by || ''),
          String(cp.created_by || ''),
          cp.affects_shift ? 1 : 0,
          String(cp.note || ''),
          cp.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insertTpl = db.prepare(`
        INSERT OR IGNORE INTO templates (id, name, note, items, discount_mode, discount_value, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const t of templates) {
        if (!t?.id || !t.name) continue;
        insertTpl.run(
          String(t.id),
          String(t.name),
          String(t.note || ''),
          typeof t.items === 'string' ? t.items : JSON.stringify(t.items || []),
          t.discount_mode === 'amount' ? 'amount' : 'percent',
          Number(t.discount_value) || 0,
          t.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insertShift = db.prepare(`
        INSERT OR IGNORE INTO pos_shifts (id, opening_float, closing_expected, closing_counted, variance, status, notes, opened_at, closed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const s of posShifts) {
        if (!s?.id) continue;
        insertShift.run(
          String(s.id),
          Number(s.opening_float) || 0,
          s.closing_expected != null ? Number(s.closing_expected) : null,
          s.closing_counted != null ? Number(s.closing_counted) : null,
          s.variance != null ? Number(s.variance) : null,
          s.status === 'closed' ? 'closed' : 'open',
          String(s.notes || ''),
          s.opened_at || new Date().toISOString().replace('T', ' ').slice(0, 19),
          s.closed_at || null
        );
      }

      const insertCashMov = db.prepare(`
        INSERT OR IGNORE INTO cash_movements (id, shift_id, type, amount, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const m of cashMovements) {
        if (!m?.id || !m.shift_id) continue;
        insertCashMov.run(
          String(m.id),
          String(m.shift_id),
          m.type === 'out' ? 'out' : 'in',
          Number(m.amount) || 0,
          String(m.reason || ''),
          m.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insertStockMov = db.prepare(`
        INSERT OR IGNORE INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const sm of stockMovements) {
        if (!sm?.id || !sm.product_id) continue;
        insertStockMov.run(
          String(sm.id),
          String(sm.product_id),
          Number(sm.delta) || 0,
          Number(sm.prev_qty) || 0,
          Number(sm.new_qty) || 0,
          String(sm.reason || 'manual'),
          String(sm.ref_id || ''),
          String(sm.note || ''),
          sm.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const upsertInv = db.prepare(`
        INSERT INTO invoices (
          id, invoice_number, doc_type, parent_invoice_id, shift_id,
          total_sell_amount, total_buy_amount, customer_id, customer_name, customer_phone,
          shipping_address, delivery_company, tracking_number, delivery_fee, delivery_status,
          cod_settled_at, payment_method, discount_amount, tax_rate, tax_amount, timbre_amount,
          amount_received, change_due, paid_amount, credit_amount, notes, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING
      `);
      const insertItem = db.prepare(`
        INSERT OR IGNORE INTO invoice_items (id, invoice_id, product_id, product_name, unit_barcode, quantity, unit_sell_price, unit_buy_price)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      let restoredInvoices = 0;
      for (const inv of invoices) {
        const resInv = upsertInv.run(
          String(inv.id),
          String(inv.invoice_number),
          String(inv.doc_type || 'sale'),
          inv.parent_invoice_id || null,
          inv.shift_id || null,
          Number(inv.total_sell_amount) || 0,
          Number(inv.total_buy_amount) || 0,
          inv.customer_id || null,
          inv.customer_name || null,
          inv.customer_phone || null,
          inv.shipping_address || null,
          inv.delivery_company || null,
          inv.tracking_number || null,
          inv.delivery_fee != null ? Number(inv.delivery_fee) : null,
          String(inv.delivery_status || 'none'),
          inv.cod_settled_at || null,
          String(inv.payment_method || 'cash'),
          Number(inv.discount_amount) || 0,
          Number(inv.tax_rate) || 0,
          Number(inv.tax_amount) || 0,
          Number(inv.timbre_amount) || 0,
          inv.amount_received != null ? Number(inv.amount_received) : null,
          inv.change_due != null ? Number(inv.change_due) : null,
          inv.paid_amount != null ? Number(inv.paid_amount) : null,
          Number(inv.credit_amount) || 0,
          String(inv.notes || ''),
          inv.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
        if (resInv.changes > 0) {
          restoredInvoices += 1;
          for (const it of inv.items || []) {
            if (!it?.product_id) continue;
            insertItem.run(
              String(it.id || crypto.randomUUID()),
              String(inv.id),
              String(it.product_id),
              String(it.product_name || 'عنصر مستورد'),
              String(it.unit_barcode || ''),
              Math.round(Number(it.quantity) || 1),
              Number(it.unit_sell_price) || 0,
              Number(it.unit_buy_price) || 0
            );
          }
        }
      }

      const insertExpense = db.prepare(`
        INSERT OR IGNORE INTO expenses (id, category, title, amount, payment_method, expense_date, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const ex of expenses) {
        if (!ex?.id || !ex.title) continue;
        insertExpense.run(
          String(ex.id),
          String(ex.category || 'أخرى'),
          String(ex.title),
          Number(ex.amount) || 0,
          String(ex.payment_method || 'cash'),
          String(ex.expense_date || new Date().toISOString().slice(0, 10)),
          String(ex.notes || ''),
          ex.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const upsertSup = db.prepare(`
        INSERT INTO suppliers (
          id, code, name, phone, phone2, email, contact_person, address, wilaya, commune,
          bank_account, rc, nif, nis, ai, credit_limit, payment_terms_days,
          avatar_url, avatar_thumb, supplier_history, notes, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          code = COALESCE(NULLIF(excluded.code, ''), suppliers.code),
          name = excluded.name,
          phone = excluded.phone,
          phone2 = excluded.phone2,
          email = excluded.email,
          contact_person = excluded.contact_person,
          address = excluded.address,
          wilaya = excluded.wilaya,
          commune = excluded.commune,
          bank_account = excluded.bank_account,
          rc = excluded.rc,
          nif = excluded.nif,
          nis = excluded.nis,
          ai = excluded.ai,
          credit_limit = excluded.credit_limit,
          payment_terms_days = excluded.payment_terms_days,
          avatar_url = excluded.avatar_url,
          avatar_thumb = excluded.avatar_thumb,
          supplier_history = excluded.supplier_history,
          notes = excluded.notes
      `);
      for (const sup of suppliers) {
        if (!sup?.id || !sup.name) continue;
        upsertSup.run(
          String(sup.id),
          String(sup.code || ''),
          String(sup.name),
          String(sup.phone || ''),
          String(sup.phone2 || ''),
          String(sup.email || ''),
          String(sup.contact_person || ''),
          String(sup.address || ''),
          String(sup.wilaya || ''),
          String(sup.commune || ''),
          String(sup.bank_account || ''),
          String(sup.rc || ''),
          String(sup.nif || ''),
          String(sup.nis || ''),
          String(sup.ai || ''),
          Number(sup.credit_limit) || 0,
          Math.max(0, Math.round(Number(sup.payment_terms_days) || 0)),
          String(sup.avatar_url || ''),
          String(sup.avatar_thumb || ''),
          typeof sup.supplier_history === 'string' ? sup.supplier_history : JSON.stringify(sup.supplier_history || []),
          String(sup.notes || ''),
          sup.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insPur = db.prepare(`
        INSERT OR IGNORE INTO purchases (
          id, purchase_number, supplier_id, supplier_name, subtotal, tax_amount,
          total_amount, initial_paid_amount, paid_amount, payment_method, notes, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const pu of purchases) {
        if (!pu?.id || !pu.purchase_number) continue;
        const paid = Number(pu.paid_amount) || 0;
        const initPaid = pu.initial_paid_amount != null ? Number(pu.initial_paid_amount) : paid;
        insPur.run(
          String(pu.id),
          String(pu.purchase_number),
          pu.supplier_id || null,
          String(pu.supplier_name || ''),
          Number(pu.subtotal) || 0,
          Number(pu.tax_amount) || 0,
          Number(pu.total_amount) || 0,
          Number.isFinite(initPaid) ? initPaid : paid,
          paid,
          String(pu.payment_method || 'cash'),
          String(pu.notes || ''),
          pu.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insSupPay = db.prepare(`
        INSERT OR IGNORE INTO supplier_payments (
          id, supplier_id, purchase_id, receipt_number, amount, payment_method,
          balance_before, balance_after, allocations_json, status, void_reason,
          voided_at, voided_by, created_by, affects_shift, note, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const sp of supplierPayments) {
        if (!sp?.id || !sp.supplier_id) continue;
        insSupPay.run(
          String(sp.id),
          String(sp.supplier_id),
          sp.purchase_id || null,
          String(sp.receipt_number || ''),
          Number(sp.amount) || 0,
          String(sp.payment_method || 'cash'),
          Number(sp.balance_before) || 0,
          Number(sp.balance_after) || 0,
          typeof sp.allocations_json === 'string' ? sp.allocations_json : JSON.stringify(sp.allocations || []),
          sp.status === 'voided' ? 'voided' : 'active',
          String(sp.void_reason || ''),
          sp.voided_at || null,
          String(sp.voided_by || ''),
          String(sp.created_by || ''),
          sp.affects_shift ? 1 : 0,
          String(sp.note || ''),
          sp.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insClientHist = db.prepare(`
        INSERT OR IGNORE INTO client_history (
          id, customer_id, event_type, ref_type, ref_id, ref_number, amount, debit, credit,
          balance_before, balance_after, payment_method, note, meta_json, created_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const ch of clientHistory) {
        if (!ch?.id || !ch.customer_id || !ch.event_type) continue;
        insClientHist.run(
          String(ch.id),
          String(ch.customer_id),
          String(ch.event_type),
          String(ch.ref_type || ''),
          String(ch.ref_id || ''),
          String(ch.ref_number || ''),
          Number(ch.amount) || 0,
          Number(ch.debit) || 0,
          Number(ch.credit) || 0,
          Number(ch.balance_before) || 0,
          Number(ch.balance_after) || 0,
          String(ch.payment_method || ''),
          String(ch.note || ''),
          typeof ch.meta_json === 'string' ? ch.meta_json : JSON.stringify(ch.meta || {}),
          String(ch.created_by || ''),
          ch.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insSupHist = db.prepare(`
        INSERT OR IGNORE INTO supplier_history (
          id, supplier_id, event_type, ref_type, ref_id, ref_number, amount, debit, credit,
          balance_before, balance_after, payment_method, note, meta_json, created_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const sh of supplierHistory) {
        if (!sh?.id || !sh.supplier_id || !sh.event_type) continue;
        insSupHist.run(
          String(sh.id),
          String(sh.supplier_id),
          String(sh.event_type),
          String(sh.ref_type || ''),
          String(sh.ref_id || ''),
          String(sh.ref_number || ''),
          Number(sh.amount) || 0,
          Number(sh.debit) || 0,
          Number(sh.credit) || 0,
          Number(sh.balance_before) || 0,
          Number(sh.balance_after) || 0,
          String(sh.payment_method || ''),
          String(sh.note || ''),
          typeof sh.meta_json === 'string' ? sh.meta_json : JSON.stringify(sh.meta || {}),
          String(sh.created_by || ''),
          sh.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insAdj = db.prepare(`
        INSERT OR IGNORE INTO ledger_adjustments (
          id, entity_type, entity_id, direction, amount, reason, note, status,
          balance_before, balance_after, created_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const ad of ledgerAdjustments) {
        if (!ad?.id || !ad.entity_id || !['customer', 'supplier'].includes(ad.entity_type)) continue;
        insAdj.run(
          String(ad.id),
          String(ad.entity_type),
          String(ad.entity_id),
          ad.direction === 'credit' ? 'credit' : 'debit',
          Number(ad.amount) || 0,
          String(ad.reason || ''),
          String(ad.note || ''),
          ad.status === 'voided' ? 'voided' : 'active',
          Number(ad.balance_before) || 0,
          Number(ad.balance_after) || 0,
          String(ad.created_by || ''),
          ad.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insPurItem = db.prepare(`
        INSERT OR IGNORE INTO purchase_items (id, purchase_id, product_id, product_name, quantity, unit_cost)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const pi of purchaseItems) {
        if (!pi?.id || !pi.purchase_id) continue;
        insPurItem.run(
          String(pi.id),
          String(pi.purchase_id),
          pi.product_id || null,
          String(pi.product_name || ''),
          Number(pi.quantity) || 0,
          Number(pi.unit_cost) || 0
        );
      }

      const insDesignTpl = db.prepare(`
        INSERT OR IGNORE INTO invoice_design_templates (
          id, base_preset_id, name, category, config_json, is_builtin, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, 0, ?, ?)
      `);
      for (const tpl of invoiceDesignTemplates) {
        if (!tpl?.id || !tpl.name || !tpl.base_preset_id) continue;
        const cat = ['b2b', 'modern', 'devis', 'wholesale', 'thermal'].includes(tpl.category)
          ? tpl.category
          : 'modern';
        insDesignTpl.run(
          String(tpl.id),
          String(tpl.base_preset_id),
          String(tpl.name).slice(0, 80),
          cat,
          typeof tpl.config_json === 'string' ? tpl.config_json : JSON.stringify(tpl.config_json || {}),
          tpl.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19),
          tpl.updated_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insCustomDoc = db.prepare(`
        INSERT OR IGNORE INTO custom_documents (
          id, doc_number, doc_kind, status, template_id, doc_lang, show_tax_fields,
          customer_id, customer_name, customer_phone, customer_address,
          supplier_id, supplier_name, wholesale_zone, valid_until, expected_budget,
          subtotal, discount_amount, tax_rate, tax_amount, timbre_amount, delivery_fee, grand_total,
          payment_method, notes, display_name, serial_code, integrity_code,
          converted_invoice_id, converted_purchase_id, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const cd of customDocuments) {
        if (!cd?.id || !cd.doc_number) continue;
        if (!['devis', 'wholesale_prep', 'wholesale_client'].includes(cd.doc_kind)) continue;
        const status = ['draft', 'approved', 'converted', 'cancelled'].includes(cd.status) ? cd.status : 'draft';
        const docLang = ['ar', 'fr', 'bilingual'].includes(cd.doc_lang) ? cd.doc_lang : 'ar';
        insCustomDoc.run(
          String(cd.id),
          String(cd.doc_number),
          cd.doc_kind,
          status,
          String(cd.template_id || ''),
          docLang,
          cd.show_tax_fields === 0 || cd.show_tax_fields === false ? 0 : 1,
          cd.customer_id || null,
          String(cd.customer_name || ''),
          String(cd.customer_phone || ''),
          String(cd.customer_address || ''),
          cd.supplier_id || null,
          String(cd.supplier_name || ''),
          String(cd.wholesale_zone || ''),
          String(cd.valid_until || ''),
          Number(cd.expected_budget) || 0,
          Number(cd.subtotal) || 0,
          Number(cd.discount_amount) || 0,
          Number(cd.tax_rate) || 0,
          Number(cd.tax_amount) || 0,
          Number(cd.timbre_amount) || 0,
          Number(cd.delivery_fee) || 0,
          Number(cd.grand_total) || 0,
          String(cd.payment_method || 'cash'),
          String(cd.notes || ''),
          String(cd.display_name || ''),
          String(cd.serial_code || ''),
          String(cd.integrity_code || ''),
          cd.converted_invoice_id || null,
          cd.converted_purchase_id || null,
          cd.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19),
          cd.updated_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const insCustomItem = db.prepare(`
        INSERT OR IGNORE INTO custom_document_items (
          id, document_id, product_id, is_manual, item_name, unit, barcode_or_sku,
          quantity, unit_price, catalog_price_ref, line_total, checked, note, sort_order
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const cdi of customDocumentItems) {
        if (!cdi?.id || !cdi.document_id || !cdi.item_name) continue;
        insCustomItem.run(
          String(cdi.id),
          String(cdi.document_id),
          cdi.product_id || null,
          cdi.is_manual ? 1 : 0,
          String(cdi.item_name),
          String(cdi.unit || 'قطعة'),
          String(cdi.barcode_or_sku || ''),
          Number(cdi.quantity) || 1,
          Number(cdi.unit_price) || 0,
          cdi.catalog_price_ref != null ? Number(cdi.catalog_price_ref) : null,
          Number(cdi.line_total) || 0,
          cdi.checked ? 1 : 0,
          String(cdi.note || ''),
          Number(cdi.sort_order) || 0
        );
      }

      if (payload.store && typeof payload.store === 'object') {
        const currentStore = readStoreProfile();
        if (currentStore && payload.store.store_name) {
          db.prepare(
            `UPDATE store_profile SET
               store_name = ?, phone = ?, address = ?, wilaya = ?, commune = ?,
               tax_id = ?, rc = ?, nis = ?, ai = ?, legal_form = ?, capital_social = ?,
               email = ?, website = ?, receipt_footer = ?, store_logo = ?, updated_at = datetime('now')
             WHERE id = ?`
          ).run(
            String(payload.store.store_name || currentStore.store_name),
            String(payload.store.phone || ''),
            String(payload.store.address || ''),
            String(payload.store.wilaya || ''),
            String(payload.store.commune || ''),
            String(payload.store.tax_id || ''),
            String(payload.store.rc || ''),
            String(payload.store.nis || ''),
            String(payload.store.ai || ''),
            String(payload.store.legal_form || ''),
            String(payload.store.capital_social || ''),
            String(payload.store.email || ''),
            String(payload.store.website || ''),
            String(payload.store.receipt_footer || ''),
            String(payload.store.store_logo || ''),
            currentStore.id
          );
        }
      }

      let nextSettings = readAppSettings();
      if (payload.settings && typeof payload.settings === 'object') {
        nextSettings = sanitizeAppSettings(payload.settings, nextSettings);
        db.prepare(
          `INSERT INTO app_settings (id, config_json, updated_at)
           VALUES ('default', ?, datetime('now'))
           ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`
        ).run(JSON.stringify(nextSettings));
      }

      const { backfillLedgerData } = require('../utils/ledger');
      backfillLedgerData(db);

      return {
        restoredProducts: products.length,
        restoredCustomers: customers.length,
        restoredSuppliers: suppliers.length,
        restoredInvoices,
        settings: nextSettings,
      };
    });

    const summary = runRestore();
    res.json({ success: true, ...summary, store: readStoreProfile() });
  } catch (err) {
    console.error('Restore backup error:', err);
    res.status(400).json({ error: 'فشل استرجاع النسخة الاحتياطية: تأكد من سلامة بيانات الملف' });
  }
};

exports.backupNow = (req, res) => {
  try {
    const cfg = readAppSettings();
    const { runBackup } = require('../utils/backupService');
    const result = runBackup(db, {
      keepCount: cfg.autoBackupCount ?? 7,
      externalBackupFolder: req.body?.externalBackupFolder !== undefined
        ? String(req.body.externalBackupFolder || '').trim()
        : (cfg.externalBackupFolder || ''),
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'تعذر تنفيذ النسخ الاحتياطي' });
  }
};

exports.externalBackupStatus = (req, res) => {
  try {
    const cfg = readAppSettings();
    const { checkExternalBackupFolder } = require('../utils/backupService');
    res.json(checkExternalBackupFolder(cfg.externalBackupFolder || ''));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.readAppSettings = readAppSettings;
exports.DEFAULT_APP_SETTINGS = DEFAULT_APP_SETTINGS;
