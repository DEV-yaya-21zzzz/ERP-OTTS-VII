const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const db = require('../db');
const { PRINTS_DIR } = require('../print/queue');

const DEFAULT_APP_SETTINGS = {
  theme: 'light',
  palette: 'royal',
  radius: 'medium',
  fontScale: 'md',
  currency: 'dzd-ar',
  lowStockThreshold: 5,
  invoicePrefix: 'INV',
  taxRate: 0,
  barcodeSound: true,
  maxDiscountPercent: 100,
  quickDirectSale: false,
  sidebarCollapsedDefault: false,
  showStatusIndicator: true,
  lowStockAlerts: true,
  compactCards: false,
};

function sanitizeAppSettings(raw = {}, current = DEFAULT_APP_SETTINGS) {
  const merged = { ...DEFAULT_APP_SETTINGS, ...current, ...raw };
  const palette = ['royal', 'emerald', 'petrol'].includes(merged.palette) ? merged.palette : 'royal';
  const theme = merged.theme === 'dark' ? 'dark' : 'light';
  const radius = ['sharp', 'medium', 'pill'].includes(merged.radius) ? merged.radius : 'medium';
  const fontScale = ['sm', 'md', 'lg'].includes(merged.fontScale) ? merged.fontScale : 'md';
  const currency = merged.currency === 'dzd-code' ? 'dzd-code' : 'dzd-ar';
  const lowStockThreshold = Math.min(10000, Math.max(1, Math.round(Number(merged.lowStockThreshold) || 5)));
  const rawPrefix = String(merged.invoicePrefix || 'INV').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 10);
  const invoicePrefix = rawPrefix || 'INV';
  const rawTax = Number(merged.taxRate);
  const taxRate = Number.isFinite(rawTax) ? Math.min(100, Math.max(0, Math.round(rawTax * 100) / 100)) : 0;
  const rawDiscountCap = Number(merged.maxDiscountPercent);
  const maxDiscountPercent = Number.isFinite(rawDiscountCap)
    ? Math.min(100, Math.max(0, Math.round(rawDiscountCap)))
    : 100;

  return {
    theme,
    palette,
    radius,
    fontScale,
    currency,
    lowStockThreshold,
    invoicePrefix,
    taxRate,
    barcodeSound: !!merged.barcodeSound,
    maxDiscountPercent,
    quickDirectSale: !!merged.quickDirectSale,
    sidebarCollapsedDefault: !!merged.sidebarCollapsedDefault,
    showStatusIndicator: !!merged.showStatusIndicator,
    lowStockAlerts: !!merged.lowStockAlerts,
    compactCards: !!merged.compactCards,
  };
}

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
      printJobs: db.prepare('SELECT COUNT(*) AS c FROM print_jobs').get().c,
    };

    const dbPath = path.join(db.DATA_DIR, 'database.sqlite');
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

exports.restoreBackup = (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ error: 'تنسيق ملف النسخة الاحتياطية غير صالح' });
  }

  const products = Array.isArray(payload.products) ? payload.products : [];
  const invoices = Array.isArray(payload.invoices) ? payload.invoices : [];
  if (products.length > 20000 || invoices.length > 50000) {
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
        INSERT INTO products (id, name, description, image_url, buy_price, sell_price, stock_quantity, min_stock, category, barcode, expiry_date, brand_name, brand_logo, is_frozen, is_bundle, is_service, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description,
          image_url = excluded.image_url,
          buy_price = excluded.buy_price,
          sell_price = excluded.sell_price,
          stock_quantity = excluded.stock_quantity,
          min_stock = excluded.min_stock,
          category = excluded.category,
          barcode = excluded.barcode,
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
          Math.round(Number(p.stock_quantity) || 0),
          Math.round(Number(p.min_stock) || 0),
          String(p.category || ''),
          String(p.barcode || ''),
          String(p.expiry_date || ''),
          String(p.brand_name || ''),
          String(p.brand_logo || ''),
          p.is_frozen ? 1 : 0,
          p.is_bundle ? 1 : 0,
          p.is_service ? 1 : 0,
          p.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
      }

      const upsertInv = db.prepare(`
        INSERT INTO invoices (id, invoice_number, total_sell_amount, total_buy_amount, customer_id, customer_name, customer_phone, shipping_address, delivery_company, tracking_number, delivery_fee, payment_method, discount_amount, tax_rate, tax_amount, amount_received, change_due, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING
      `);
      const insertItem = db.prepare(`
        INSERT OR IGNORE INTO invoice_items (id, invoice_id, product_id, quantity, unit_sell_price, unit_buy_price)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      let restoredInvoices = 0;
      for (const inv of invoices) {
        const resInv = upsertInv.run(
          String(inv.id),
          String(inv.invoice_number),
          Number(inv.total_sell_amount) || 0,
          Number(inv.total_buy_amount) || 0,
          inv.customer_id || null,
          inv.customer_name || null,
          inv.customer_phone || null,
          inv.shipping_address || null,
          inv.delivery_company || null,
          inv.tracking_number || null,
          inv.delivery_fee != null ? Number(inv.delivery_fee) : null,
          String(inv.payment_method || 'cash'),
          Number(inv.discount_amount) || 0,
          Number(inv.tax_rate) || 0,
          Number(inv.tax_amount) || 0,
          inv.amount_received != null ? Number(inv.amount_received) : null,
          inv.change_due != null ? Number(inv.change_due) : null,
          inv.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19)
        );
        if (resInv.changes > 0) {
          restoredInvoices += 1;
          for (const it of inv.items || []) {
            if (!it?.product_id) continue;
            const prodExists = db.prepare('SELECT id FROM products WHERE id = ?').get(String(it.product_id));
            if (prodExists) {
              insertItem.run(
                String(it.id || crypto.randomUUID()),
                String(inv.id),
                String(it.product_id),
                Math.max(1, Math.round(Number(it.quantity) || 1)),
                Number(it.unit_sell_price) || 0,
                Number(it.unit_buy_price) || 0
              );
            }
          }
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

      return {
        restoredProducts: products.length,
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

exports.readAppSettings = readAppSettings;
exports.DEFAULT_APP_SETTINGS = DEFAULT_APP_SETTINGS;
