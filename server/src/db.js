const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

function resolveDataDir() {
  if (process.versions.electron) {
    try {
      const { app } = require('electron');
      if (app && app.isPackaged) {
        const userDataDir = app.getPath('userData');
        const legacyDb = path.join(userDataDir, 'database.sqlite');
        if (!fs.existsSync(legacyDb)) {
          const markerFile = path.join(path.dirname(process.execPath), 'data-location.txt');
          if (fs.existsSync(markerFile)) {
            const customDir = fs.readFileSync(markerFile, 'utf8').trim();
            if (customDir && path.isAbsolute(customDir)) {
              fs.mkdirSync(customDir, { recursive: true });
              return customDir;
            }
          }
        }
        return userDataDir;
      }
    } catch {
      /* not running inside Electron Main — fall through */
    }
  }
  return process.env.ERP_OTTS_DATA_DIR || path.join(__dirname, '..', 'data');
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, 'database.sqlite');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function snapshotBeforeMigration(tag = 'pre-migration') {
  try {
    if (!fs.existsSync(DB_PATH) || fs.statSync(DB_PATH).size === 0) return null;
    if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dst = path.join(BACKUPS_DIR, `${tag}-${ts}.sqlite`).replace(/\\/g, '/');
    db.exec(`VACUUM INTO '${dst}'`);
    return dst;
  } catch (err) {
    console.warn('Pre-migration snapshot skipped:', err.message);
    return null;
  }
}

function initializeDB() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id                   TEXT PRIMARY KEY,
      name                 TEXT NOT NULL,
      description          TEXT DEFAULT '',
      image_url            TEXT DEFAULT '',
      buy_price            REAL NOT NULL DEFAULT 0,
      sell_price           REAL NOT NULL DEFAULT 0,
      half_wholesale_price REAL NOT NULL DEFAULT 0,
      wholesale_price      REAL NOT NULL DEFAULT 0,
      wholesale_min_qty    INTEGER NOT NULL DEFAULT 10,
      stock_quantity       INTEGER NOT NULL DEFAULT 0,
      min_stock            INTEGER NOT NULL DEFAULT 0,
      category             TEXT NOT NULL DEFAULT '',
      barcode              TEXT NOT NULL DEFAULT '',
      sku                  TEXT NOT NULL DEFAULT '',
      unit                 TEXT NOT NULL DEFAULT 'قطعة',
      expiry_date          TEXT NOT NULL DEFAULT '',
      brand_name           TEXT NOT NULL DEFAULT '',
      brand_logo           TEXT NOT NULL DEFAULT '',
      is_frozen            INTEGER NOT NULL DEFAULT 0,
      is_bundle            INTEGER NOT NULL DEFAULT 0,
      is_service           INTEGER NOT NULL DEFAULT 0,
      created_at           TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at           TEXT
    );

    CREATE TABLE IF NOT EXISTS product_relations (
      id               TEXT PRIMARY KEY,
      parent_product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      child_product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity         INTEGER NOT NULL DEFAULT 1,
      relation_type    TEXT NOT NULL DEFAULT 'bundle_item'
                       CHECK (relation_type IN ('bundle_item', 'accessory'))
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id                TEXT PRIMARY KEY,
      invoice_number    TEXT NOT NULL UNIQUE,
      doc_type          TEXT NOT NULL DEFAULT 'sale',
      parent_invoice_id TEXT,
      shift_id          TEXT,
      total_sell_amount REAL NOT NULL DEFAULT 0,
      total_buy_amount  REAL NOT NULL DEFAULT 0,
      customer_name     TEXT,
      customer_phone    TEXT,
      shipping_address  TEXT,
      delivery_company  TEXT,
      tracking_number   TEXT,
      delivery_fee      REAL,
      delivery_status   TEXT NOT NULL DEFAULT 'none',
      cod_settled_at    TEXT,
      payment_method    TEXT NOT NULL DEFAULT 'cash',
      discount_amount   REAL NOT NULL DEFAULT 0,
      tax_rate          REAL NOT NULL DEFAULT 0,
      tax_amount        REAL NOT NULL DEFAULT 0,
      timbre_amount     REAL NOT NULL DEFAULT 0,
      amount_received   REAL,
      change_due        REAL,
      paid_amount       REAL,
      credit_amount         REAL NOT NULL DEFAULT 0,
      credit_settled_amount REAL NOT NULL DEFAULT 0,
      customer_id           TEXT,
      notes                 TEXT DEFAULT '',
      created_at            TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id              TEXT PRIMARY KEY,
      invoice_id      TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      product_id      TEXT NOT NULL,
      product_name    TEXT DEFAULT '',
      unit_barcode    TEXT DEFAULT '',
      quantity        INTEGER NOT NULL DEFAULT 1,
      unit_sell_price REAL NOT NULL DEFAULT 0,
      unit_buy_price  REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS customers (
      id                 TEXT PRIMARY KEY,
      code               TEXT NOT NULL DEFAULT '',
      name               TEXT NOT NULL,
      phone              TEXT NOT NULL DEFAULT '',
      phone2             TEXT NOT NULL DEFAULT '',
      email              TEXT NOT NULL DEFAULT '',
      contact_person     TEXT NOT NULL DEFAULT '',
      wilaya             TEXT NOT NULL DEFAULT '',
      commune            TEXT NOT NULL DEFAULT '',
      address            TEXT NOT NULL DEFAULT '',
      bank_account       TEXT NOT NULL DEFAULT '',
      rc                 TEXT NOT NULL DEFAULT '',
      nif                TEXT NOT NULL DEFAULT '',
      nis                TEXT NOT NULL DEFAULT '',
      ai                 TEXT NOT NULL DEFAULT '',
      price_tier         TEXT NOT NULL DEFAULT 'retail',
      discount_percent   REAL NOT NULL DEFAULT 0,
      credit_limit       REAL NOT NULL DEFAULT 0,
      payment_terms_days INTEGER NOT NULL DEFAULT 0,
      loyalty_points     INTEGER NOT NULL DEFAULT 0,
      avatar_url         TEXT NOT NULL DEFAULT '',
      avatar_thumb       TEXT NOT NULL DEFAULT '',
      client_history     TEXT NOT NULL DEFAULT '[]',
      notes              TEXT NOT NULL DEFAULT '',
      created_at         TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at         TEXT
    );

    CREATE TABLE IF NOT EXISTS customer_payments (
      id               TEXT PRIMARY KEY,
      customer_id      TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      invoice_id       TEXT,
      shift_id         TEXT,
      receipt_number   TEXT NOT NULL DEFAULT '',
      amount           REAL NOT NULL DEFAULT 0,
      payment_method   TEXT NOT NULL DEFAULT 'cash',
      balance_before   REAL NOT NULL DEFAULT 0,
      balance_after    REAL NOT NULL DEFAULT 0,
      allocations_json TEXT NOT NULL DEFAULT '[]',
      status           TEXT NOT NULL DEFAULT 'active',
      void_reason      TEXT NOT NULL DEFAULT '',
      voided_at        TEXT,
      voided_by        TEXT NOT NULL DEFAULT '',
      created_by       TEXT NOT NULL DEFAULT '',
      affects_shift    INTEGER NOT NULL DEFAULT 0,
      note             TEXT NOT NULL DEFAULT '',
      created_at       TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pos_shifts (
      id               TEXT PRIMARY KEY,
      opening_float    REAL NOT NULL DEFAULT 0,
      closing_expected REAL,
      closing_counted  REAL,
      variance         REAL,
      status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
      notes            TEXT NOT NULL DEFAULT '',
      opened_at        TEXT NOT NULL DEFAULT (datetime('now')),
      closed_at        TEXT
    );

    CREATE TABLE IF NOT EXISTS cash_movements (
      id         TEXT PRIMARY KEY,
      shift_id   TEXT NOT NULL REFERENCES pos_shifts(id) ON DELETE CASCADE,
      type       TEXT NOT NULL CHECK (type IN ('in', 'out')),
      amount     REAL NOT NULL DEFAULT 0,
      reason     TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id         TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      delta      INTEGER NOT NULL DEFAULT 0,
      prev_qty   INTEGER NOT NULL DEFAULT 0,
      new_qty    INTEGER NOT NULL DEFAULT 0,
      reason     TEXT NOT NULL DEFAULT 'manual',
      ref_id     TEXT DEFAULT '',
      note       TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS templates (
      id             TEXT PRIMARY KEY,
      name           TEXT NOT NULL,
      note           TEXT NOT NULL DEFAULT '',
      items          TEXT NOT NULL DEFAULT '[]',
      discount_mode  TEXT NOT NULL DEFAULT 'percent',
      discount_value REAL NOT NULL DEFAULT 0,
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      username      TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      salt          TEXT NOT NULL,
      full_name     TEXT DEFAULT '',
      role          TEXT NOT NULL DEFAULT 'admin',
      pin_code      TEXT DEFAULT '',
      pin_hash      TEXT DEFAULT '',
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS store_profile (
      id                 TEXT PRIMARY KEY,
      store_name         TEXT DEFAULT 'ERP-OTTS',
      phone              TEXT DEFAULT '',
      address            TEXT DEFAULT '',
      wilaya             TEXT DEFAULT '',
      commune            TEXT DEFAULT '',
      tax_id             TEXT DEFAULT '',
      rc                 TEXT DEFAULT '',
      nis                TEXT DEFAULT '',
      ai                 TEXT DEFAULT '',
      legal_form         TEXT DEFAULT '',
      capital_social     TEXT DEFAULT '',
      email              TEXT DEFAULT '',
      website            TEXT DEFAULT '',
      receipt_footer     TEXT DEFAULT '',
      currency           TEXT DEFAULT 'DZD',
      store_logo         TEXT DEFAULT '',
      is_setup_completed INTEGER NOT NULL DEFAULT 0,
      updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id          TEXT PRIMARY KEY,
      config_json TEXT NOT NULL DEFAULT '{}',
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS print_settings (
      id           TEXT PRIMARY KEY,
      engine       TEXT NOT NULL DEFAULT 'pdf',
      printer_name TEXT NOT NULL DEFAULT '',
      network_host TEXT NOT NULL DEFAULT '',
      network_port INTEGER NOT NULL DEFAULT 9100,
      paper_size   TEXT NOT NULL DEFAULT 'thermal_80',
      copies       INTEGER NOT NULL DEFAULT 1,
      open_drawer  INTEGER NOT NULL DEFAULT 0,
      cut_paper    INTEGER NOT NULL DEFAULT 1,
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS print_jobs (
      id             TEXT PRIMARY KEY,
      job_type       TEXT NOT NULL,
      target_id      TEXT DEFAULT '',
      title          TEXT NOT NULL DEFAULT '',
      paper_size     TEXT NOT NULL DEFAULT 'thermal_80',
      engine         TEXT NOT NULL DEFAULT 'pdf',
      printer_target TEXT NOT NULL DEFAULT '',
      copies         INTEGER NOT NULL DEFAULT 1,
      open_drawer    INTEGER NOT NULL DEFAULT 0,
      status         TEXT NOT NULL DEFAULT 'pending',
      output_path    TEXT DEFAULT '',
      error          TEXT DEFAULT '',
      payload_json   TEXT NOT NULL DEFAULT '{}',
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at   TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id          TEXT PRIMARY KEY,
      action      TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id   TEXT DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id                 TEXT PRIMARY KEY,
      code               TEXT NOT NULL DEFAULT '',
      name               TEXT NOT NULL,
      phone              TEXT DEFAULT '',
      phone2             TEXT DEFAULT '',
      email              TEXT DEFAULT '',
      contact_person     TEXT DEFAULT '',
      address            TEXT DEFAULT '',
      wilaya             TEXT DEFAULT '',
      commune            TEXT DEFAULT '',
      bank_account       TEXT DEFAULT '',
      rc                 TEXT DEFAULT '',
      nif                TEXT DEFAULT '',
      nis                TEXT DEFAULT '',
      ai                 TEXT DEFAULT '',
      credit_limit       REAL NOT NULL DEFAULT 0,
      payment_terms_days INTEGER NOT NULL DEFAULT 0,
      avatar_url         TEXT NOT NULL DEFAULT '',
      avatar_thumb       TEXT NOT NULL DEFAULT '',
      supplier_history   TEXT NOT NULL DEFAULT '[]',
      notes              TEXT DEFAULT '',
      created_at         TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at         TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id                  TEXT PRIMARY KEY,
      purchase_number     TEXT NOT NULL UNIQUE,
      supplier_id         TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
      supplier_name       TEXT DEFAULT '',
      subtotal            REAL NOT NULL DEFAULT 0,
      tax_amount          REAL NOT NULL DEFAULT 0,
      total_amount        REAL NOT NULL DEFAULT 0,
      initial_paid_amount REAL NOT NULL DEFAULT 0,
      paid_amount         REAL NOT NULL DEFAULT 0,
      payment_method      TEXT NOT NULL DEFAULT 'cash',
      notes               TEXT DEFAULT '',
      created_at          TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS supplier_payments (
      id               TEXT PRIMARY KEY,
      supplier_id      TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      purchase_id      TEXT,
      receipt_number   TEXT NOT NULL DEFAULT '',
      amount           REAL NOT NULL DEFAULT 0,
      payment_method   TEXT NOT NULL DEFAULT 'cash',
      balance_before   REAL NOT NULL DEFAULT 0,
      balance_after    REAL NOT NULL DEFAULT 0,
      allocations_json TEXT NOT NULL DEFAULT '[]',
      status           TEXT NOT NULL DEFAULT 'active',
      void_reason      TEXT NOT NULL DEFAULT '',
      voided_at        TEXT,
      voided_by        TEXT NOT NULL DEFAULT '',
      created_by       TEXT NOT NULL DEFAULT '',
      affects_shift    INTEGER NOT NULL DEFAULT 0,
      note             TEXT NOT NULL DEFAULT '',
      created_at       TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS client_history (
      id             TEXT PRIMARY KEY,
      customer_id    TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      event_type     TEXT NOT NULL,
      ref_type       TEXT NOT NULL DEFAULT '',
      ref_id         TEXT NOT NULL DEFAULT '',
      ref_number     TEXT NOT NULL DEFAULT '',
      amount         REAL NOT NULL DEFAULT 0,
      debit          REAL NOT NULL DEFAULT 0,
      credit         REAL NOT NULL DEFAULT 0,
      balance_before REAL NOT NULL DEFAULT 0,
      balance_after  REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT '',
      note           TEXT NOT NULL DEFAULT '',
      meta_json      TEXT NOT NULL DEFAULT '{}',
      created_by     TEXT NOT NULL DEFAULT '',
      created_at     TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS supplier_history (
      id             TEXT PRIMARY KEY,
      supplier_id    TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      event_type     TEXT NOT NULL,
      ref_type       TEXT NOT NULL DEFAULT '',
      ref_id         TEXT NOT NULL DEFAULT '',
      ref_number     TEXT NOT NULL DEFAULT '',
      amount         REAL NOT NULL DEFAULT 0,
      debit          REAL NOT NULL DEFAULT 0,
      credit         REAL NOT NULL DEFAULT 0,
      balance_before REAL NOT NULL DEFAULT 0,
      balance_after  REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT '',
      note           TEXT NOT NULL DEFAULT '',
      meta_json      TEXT NOT NULL DEFAULT '{}',
      created_by     TEXT NOT NULL DEFAULT '',
      created_at     TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ledger_adjustments (
      id             TEXT PRIMARY KEY,
      entity_type    TEXT NOT NULL CHECK (entity_type IN ('customer', 'supplier')),
      entity_id      TEXT NOT NULL,
      direction      TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
      amount         REAL NOT NULL DEFAULT 0,
      reason         TEXT NOT NULL DEFAULT '',
      note           TEXT NOT NULL DEFAULT '',
      status         TEXT NOT NULL DEFAULT 'active',
      balance_before REAL NOT NULL DEFAULT 0,
      balance_after  REAL NOT NULL DEFAULT 0,
      created_by     TEXT NOT NULL DEFAULT '',
      created_at     TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS purchase_items (
      id           TEXT PRIMARY KEY,
      purchase_id  TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
      product_id   TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL DEFAULT '',
      quantity     REAL NOT NULL,
      unit_cost    REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id             TEXT PRIMARY KEY,
      category       TEXT NOT NULL DEFAULT 'أخرى',
      title          TEXT NOT NULL,
      amount         REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      expense_date   TEXT NOT NULL DEFAULT (date('now', 'localtime')),
      notes          TEXT DEFAULT '',
      created_at     TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS invoice_design_templates (
      id             TEXT PRIMARY KEY,
      base_preset_id TEXT NOT NULL,
      name           TEXT NOT NULL,
      category       TEXT NOT NULL DEFAULT 'modern'
                     CHECK (category IN ('b2b', 'modern', 'devis', 'wholesale', 'thermal')),
      config_json    TEXT NOT NULL DEFAULT '{}',
      is_builtin     INTEGER NOT NULL DEFAULT 0,
      created_at     TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at     TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS custom_documents (
      id                    TEXT PRIMARY KEY,
      doc_number            TEXT NOT NULL UNIQUE,
      doc_kind              TEXT NOT NULL
                            CHECK (doc_kind IN ('devis', 'wholesale_prep', 'wholesale_client')),
      status                TEXT NOT NULL DEFAULT 'draft'
                            CHECK (status IN ('draft', 'approved', 'converted', 'cancelled')),
      template_id           TEXT NOT NULL DEFAULT '',
      doc_lang              TEXT NOT NULL DEFAULT 'ar'
                            CHECK (doc_lang IN ('ar', 'fr', 'bilingual')),
      show_tax_fields       INTEGER NOT NULL DEFAULT 1,
      customer_id           TEXT,
      customer_name         TEXT DEFAULT '',
      customer_phone        TEXT DEFAULT '',
      customer_address      TEXT DEFAULT '',
      supplier_id           TEXT,
      supplier_name         TEXT DEFAULT '',
      wholesale_zone        TEXT DEFAULT '',
      valid_until           TEXT DEFAULT '',
      expected_budget       REAL NOT NULL DEFAULT 0,
      subtotal              REAL NOT NULL DEFAULT 0,
      discount_amount       REAL NOT NULL DEFAULT 0,
      tax_rate              REAL NOT NULL DEFAULT 0,
      tax_amount            REAL NOT NULL DEFAULT 0,
      timbre_amount         REAL NOT NULL DEFAULT 0,
      delivery_fee          REAL NOT NULL DEFAULT 0,
      grand_total           REAL NOT NULL DEFAULT 0,
      payment_method        TEXT NOT NULL DEFAULT 'cash',
      notes                 TEXT DEFAULT '',
      display_name          TEXT DEFAULT '',
      serial_code           TEXT DEFAULT '',
      integrity_code        TEXT DEFAULT '',
      converted_invoice_id  TEXT,
      converted_purchase_id TEXT,
      created_at            TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at            TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS custom_document_items (
      id                TEXT PRIMARY KEY,
      document_id       TEXT NOT NULL REFERENCES custom_documents(id) ON DELETE CASCADE,
      product_id        TEXT,
      is_manual         INTEGER NOT NULL DEFAULT 0,
      item_name         TEXT NOT NULL,
      unit              TEXT NOT NULL DEFAULT 'قطعة',
      barcode_or_sku    TEXT DEFAULT '',
      quantity          REAL NOT NULL DEFAULT 1,
      unit_price        REAL NOT NULL DEFAULT 0,
      catalog_price_ref REAL,
      line_total        REAL NOT NULL DEFAULT 0,
      checked           INTEGER NOT NULL DEFAULT 0,
      note              TEXT DEFAULT '',
      sort_order        INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_relations_parent ON product_relations(parent_product_id);
    CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_invoice_items_product ON invoice_items(product_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_created ON invoices(created_at);
    CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
    CREATE INDEX IF NOT EXISTS idx_products_frozen ON products(is_frozen);
    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_print_jobs_status ON print_jobs(status, created_at);
  `);

  db.prepare(`
    INSERT OR IGNORE INTO print_settings (id, engine, printer_name, network_host, network_port, paper_size, copies, open_drawer, cut_paper)
    VALUES ('default', 'pdf', '', '', 9100, 'thermal_80', 1, 0, 1)
  `).run();

  db.prepare(`
    INSERT OR IGNORE INTO app_settings (id, config_json)
    VALUES ('default', '{}')
  `).run();

  migrate();

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_invoices_parent ON invoices(parent_invoice_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_shift ON invoices(shift_id);
    CREATE INDEX IF NOT EXISTS idx_customer_payments_cust ON customer_payments(customer_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_prod ON stock_movements(product_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_cash_movements_shift ON cash_movements(shift_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON purchase_items(purchase_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
    CREATE INDEX IF NOT EXISTS idx_invoice_design_tpl_cat ON invoice_design_templates(category);
    CREATE INDEX IF NOT EXISTS idx_custom_docs_kind_created ON custom_documents(doc_kind, created_at);
    CREATE INDEX IF NOT EXISTS idx_custom_docs_status ON custom_documents(status);
    CREATE INDEX IF NOT EXISTS idx_custom_doc_items_doc ON custom_document_items(document_id, sort_order);
  `);
}

function migrate() {
  const tables = {
    products: [
      ['min_stock', 'INTEGER NOT NULL DEFAULT 0'],
      ['category', "TEXT NOT NULL DEFAULT ''"],
      ['barcode', "TEXT NOT NULL DEFAULT ''"],
      ['sku', "TEXT NOT NULL DEFAULT ''"],
      ['unit', "TEXT NOT NULL DEFAULT 'قطعة'"],
      ['half_wholesale_price', 'REAL NOT NULL DEFAULT 0'],
      ['wholesale_price', 'REAL NOT NULL DEFAULT 0'],
      ['wholesale_min_qty', 'INTEGER NOT NULL DEFAULT 10'],
      ['expiry_date', "TEXT NOT NULL DEFAULT ''"],
      ['brand_name', "TEXT NOT NULL DEFAULT ''"],
      ['brand_logo', "TEXT NOT NULL DEFAULT ''"],
      ['is_service', 'INTEGER NOT NULL DEFAULT 0'],
      ['location', "TEXT NOT NULL DEFAULT ''"],
      ['supplier_id', 'TEXT'],
      ['needs_review', 'INTEGER NOT NULL DEFAULT 0'],
      ['price_updated_at', 'TEXT'],
      ['last_label_printed_at', 'TEXT'],
      ['updated_at', 'TEXT'],
    ],
    stock_movements: [
      ['user_id', "TEXT DEFAULT ''"],
      ['user_name', "TEXT DEFAULT ''"],
    ],
    invoices: [
      ['doc_type', "TEXT NOT NULL DEFAULT 'sale'"],
      ['parent_invoice_id', 'TEXT'],
      ['shift_id', 'TEXT'],
      ['customer_name', 'TEXT'],
      ['customer_phone', 'TEXT'],
      ['shipping_address', 'TEXT'],
      ['delivery_company', 'TEXT'],
      ['tracking_number', 'TEXT'],
      ['delivery_fee', 'REAL'],
      ['delivery_status', "TEXT NOT NULL DEFAULT 'none'"],
      ['cod_settled_at', 'TEXT'],
      ['payment_method', "TEXT NOT NULL DEFAULT 'cash'"],
      ['discount_amount', 'REAL NOT NULL DEFAULT 0'],
      ['tax_rate', 'REAL NOT NULL DEFAULT 0'],
      ['tax_amount', 'REAL NOT NULL DEFAULT 0'],
      ['timbre_amount', 'REAL NOT NULL DEFAULT 0'],
      ['amount_received', 'REAL'],
      ['change_due', 'REAL'],
      ['paid_amount', 'REAL'],
      ['credit_amount', 'REAL NOT NULL DEFAULT 0'],
      ['customer_id', 'TEXT'],
      ['notes', "TEXT DEFAULT ''"],
    ],
    invoice_items: [
      ['product_name', "TEXT DEFAULT ''"],
      ['unit_barcode', "TEXT DEFAULT ''"],
    ],
    customers: [
      ['email', "TEXT NOT NULL DEFAULT ''"],
      ['wilaya', "TEXT NOT NULL DEFAULT ''"],
      ['commune', "TEXT NOT NULL DEFAULT ''"],
      ['address', "TEXT NOT NULL DEFAULT ''"],
      ['rc', "TEXT NOT NULL DEFAULT ''"],
      ['nif', "TEXT NOT NULL DEFAULT ''"],
      ['nis', "TEXT NOT NULL DEFAULT ''"],
      ['ai', "TEXT NOT NULL DEFAULT ''"],
      ['price_tier', "TEXT NOT NULL DEFAULT 'retail'"],
      ['discount_percent', 'REAL NOT NULL DEFAULT 0'],
      ['credit_limit', 'REAL NOT NULL DEFAULT 0'],
      ['loyalty_points', 'INTEGER NOT NULL DEFAULT 0'],
      ['notes', "TEXT NOT NULL DEFAULT ''"],
      ['updated_at', 'TEXT'],
    ],
    store_profile: [
      ['wilaya', "TEXT DEFAULT ''"],
      ['commune', "TEXT DEFAULT ''"],
      ['rc', "TEXT DEFAULT ''"],
      ['nis', "TEXT DEFAULT ''"],
      ['ai', "TEXT DEFAULT ''"],
      ['legal_form', "TEXT DEFAULT ''"],
      ['capital_social', "TEXT DEFAULT ''"],
      ['email', "TEXT DEFAULT ''"],
      ['website', "TEXT DEFAULT ''"],
      ['receipt_footer', "TEXT DEFAULT ''"],
    ],
    users: [
      ['pin_hash', "TEXT DEFAULT ''"],
    ],
    print_settings: [
      ['orientation', "TEXT NOT NULL DEFAULT 'portrait'"],
      ['margins_mode', "TEXT NOT NULL DEFAULT 'default'"],
      ['margins_json', "TEXT NOT NULL DEFAULT '{}'"],
      ['scale_mode', "TEXT NOT NULL DEFAULT 'fit'"],
      ['scale_percent', 'INTEGER NOT NULL DEFAULT 100'],
    ],
  };

  db.exec(`
    CREATE TABLE IF NOT EXISTS invoice_counters (
      counter_key TEXT PRIMARY KEY,
      last_seq    INTEGER NOT NULL DEFAULT 0,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promotions (
      id                   TEXT PRIMARY KEY,
      product_id           TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      title                TEXT NOT NULL DEFAULT '',
      original_price_cent  INTEGER NOT NULL,
      promo_price_cent     INTEGER NOT NULL,
      discount_percent     REAL NOT NULL DEFAULT 0,
      starts_at            TEXT NOT NULL,
      ends_at              TEXT NOT NULL,
      is_active            INTEGER NOT NULL DEFAULT 1,
      created_by           TEXT DEFAULT '',
      created_at           TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS inventory_counts (
      id                TEXT PRIMARY KEY,
      title             TEXT NOT NULL DEFAULT '',
      scope_type        TEXT NOT NULL DEFAULT 'all' CHECK (scope_type IN ('all', 'category', 'location')),
      scope_value       TEXT NOT NULL DEFAULT '',
      status            TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'paused', 'applied', 'cancelled')),
      total_expected    INTEGER NOT NULL DEFAULT 0,
      total_counted     INTEGER NOT NULL DEFAULT 0,
      diff_value_cent   INTEGER NOT NULL DEFAULT 0,
      notes             TEXT NOT NULL DEFAULT '',
      started_by        TEXT DEFAULT '',
      applied_by        TEXT DEFAULT '',
      created_at        TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      applied_at        TEXT
    );

    CREATE TABLE IF NOT EXISTS inventory_count_items (
      id              TEXT PRIMARY KEY,
      count_id        TEXT NOT NULL REFERENCES inventory_counts(id) ON DELETE CASCADE,
      product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      product_name    TEXT NOT NULL DEFAULT '',
      barcode         TEXT NOT NULL DEFAULT '',
      category        TEXT NOT NULL DEFAULT '',
      location        TEXT NOT NULL DEFAULT '',
      unit            TEXT NOT NULL DEFAULT 'قطعة',
      unit_cost_cent  INTEGER NOT NULL DEFAULT 0,
      expected_qty    INTEGER NOT NULL DEFAULT 0,
      counted_qty     INTEGER,
      diff_qty        INTEGER NOT NULL DEFAULT 0,
      diff_value_cent INTEGER NOT NULL DEFAULT 0,
      counted_at      TEXT,
      UNIQUE(count_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS label_reprint_queue (
      id               TEXT PRIMARY KEY,
      product_id       TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      old_price_cent   INTEGER NOT NULL DEFAULT 0,
      new_price_cent   INTEGER NOT NULL DEFAULT 0,
      reason           TEXT NOT NULL DEFAULT 'price_change',
      changed_by       TEXT DEFAULT '',
      status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'printed', 'dismissed')),
      created_at       TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      printed_at       TEXT
    );
  `);

  const extraAdditions = {
    invoices: [
      ['display_name', "TEXT DEFAULT ''"],
      ['serial_code', "TEXT DEFAULT ''"],
      ['integrity_code', "TEXT DEFAULT ''"],
      ['invoice_type', "TEXT NOT NULL DEFAULT 'quick_pos'"],
      ['credit_settled_amount', 'REAL NOT NULL DEFAULT 0'],
    ],
    customers: [
      ['folder_name', "TEXT DEFAULT ''"],
      ['code', "TEXT NOT NULL DEFAULT ''"],
      ['phone2', "TEXT NOT NULL DEFAULT ''"],
      ['contact_person', "TEXT NOT NULL DEFAULT ''"],
      ['bank_account', "TEXT NOT NULL DEFAULT ''"],
      ['payment_terms_days', 'INTEGER NOT NULL DEFAULT 0'],
      ['avatar_url', "TEXT NOT NULL DEFAULT ''"],
      ['avatar_thumb', "TEXT NOT NULL DEFAULT ''"],
      ['client_history', "TEXT NOT NULL DEFAULT '[]'"],
    ],
    customer_payments: [
      ['receipt_number', "TEXT NOT NULL DEFAULT ''"],
      ['balance_before', 'REAL NOT NULL DEFAULT 0'],
      ['balance_after', 'REAL NOT NULL DEFAULT 0'],
      ['allocations_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['status', "TEXT NOT NULL DEFAULT 'active'"],
      ['void_reason', "TEXT NOT NULL DEFAULT ''"],
      ['voided_at', 'TEXT'],
      ['voided_by', "TEXT NOT NULL DEFAULT ''"],
      ['created_by', "TEXT NOT NULL DEFAULT ''"],
      ['affects_shift', 'INTEGER NOT NULL DEFAULT 0'],
    ],
    suppliers: [
      ['code', "TEXT NOT NULL DEFAULT ''"],
      ['phone2', "TEXT DEFAULT ''"],
      ['contact_person', "TEXT DEFAULT ''"],
      ['commune', "TEXT DEFAULT ''"],
      ['bank_account', "TEXT DEFAULT ''"],
      ['credit_limit', 'REAL NOT NULL DEFAULT 0'],
      ['payment_terms_days', 'INTEGER NOT NULL DEFAULT 0'],
      ['avatar_url', "TEXT NOT NULL DEFAULT ''"],
      ['avatar_thumb', "TEXT NOT NULL DEFAULT ''"],
      ['supplier_history', "TEXT NOT NULL DEFAULT '[]'"],
    ],
    purchases: [
      ['initial_paid_amount', 'REAL NOT NULL DEFAULT 0'],
    ],
  };

  const pending = [];
  for (const [table, additions] of [...Object.entries(tables), ...Object.entries(extraAdditions)]) {
    const columns = db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((c) => c.name);
    for (const [column, definition] of additions) {
      if (!columns.includes(column)) {
        pending.push({ table, column, definition });
      }
    }
  }

  if (pending.length > 0) {
    snapshotBeforeMigration('pre-schema');
    for (const { table, column, definition } of pending) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
    console.log('Schema migrated — added columns:', pending.map((p) => `${p.table}.${p.column}`).join(', '));
  }

  // Enforce unique non-empty barcodes when existing data has no legacy duplicates
  const dupBarcodes = db
    .prepare(
      `SELECT barcode, COUNT(*) AS cnt FROM products
       WHERE barcode IS NOT NULL AND TRIM(barcode) != ''
       GROUP BY TRIM(barcode) HAVING cnt > 1 LIMIT 5`
    )
    .all();
  if (dupBarcodes.length === 0) {
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode_unique
        ON products(barcode)
        WHERE barcode != '';
    `);
  } else {
    console.warn(
      'Skipped idx_products_barcode_unique due to legacy duplicate barcodes:',
      dupBarcodes.map((d) => `${d.barcode} (${d.cnt})`).join(', ')
    );
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_serial_code
      ON invoices(serial_code)
      WHERE serial_code <> '';
    CREATE INDEX IF NOT EXISTS idx_customers_folder_name
      ON customers(folder_name);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_code_unique
      ON customers(code)
      WHERE code <> '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_code_unique
      ON suppliers(code)
      WHERE code <> '';
    CREATE INDEX IF NOT EXISTS idx_customer_payments_status
      ON customer_payments(customer_id, status, created_at);
    CREATE INDEX IF NOT EXISTS idx_supplier_payments_sup
      ON supplier_payments(supplier_id, status, created_at);
    CREATE INDEX IF NOT EXISTS idx_client_history_cust_ts
      ON client_history(customer_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_client_history_event
      ON client_history(customer_id, event_type);
    CREATE INDEX IF NOT EXISTS idx_supplier_history_sup_ts
      ON supplier_history(supplier_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_supplier_history_event
      ON supplier_history(supplier_id, event_type);
    CREATE INDEX IF NOT EXISTS idx_ledger_adj_entity
      ON ledger_adjustments(entity_type, entity_id, status, created_at);
    CREATE INDEX IF NOT EXISTS idx_products_name_nocase
      ON products(name COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS idx_products_location
      ON products(location);
    CREATE INDEX IF NOT EXISTS idx_products_needs_review
      ON products(needs_review);
    CREATE INDEX IF NOT EXISTS idx_products_supplier
      ON products(supplier_id);
    CREATE INDEX IF NOT EXISTS idx_promotions_prod_dates
      ON promotions(product_id, is_active, starts_at, ends_at);
    CREATE INDEX IF NOT EXISTS idx_inv_counts_status
      ON inventory_counts(status, updated_at);
    CREATE INDEX IF NOT EXISTS idx_inv_count_items_count
      ON inventory_count_items(count_id);
    CREATE INDEX IF NOT EXISTS idx_label_reprint_status
      ON label_reprint_queue(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_reason_date
      ON stock_movements(reason, created_at);
    CREATE INDEX IF NOT EXISTS idx_invoice_items_prod_inv
      ON invoice_items(product_id, invoice_id);
  `);

  // Backfill historical invoice_items snapshots so deleted/renamed products never alter past receipts
  const unbackfilled = db
    .prepare("SELECT COUNT(*) AS c FROM invoice_items WHERE product_name IS NULL OR product_name = ''")
    .get().c;
  if (unbackfilled > 0) {
    db.prepare(`
      UPDATE invoice_items
      SET
        product_name = COALESCE((SELECT p.name FROM products p WHERE p.id = invoice_items.product_id), 'عنصر محذوف'),
        unit_barcode = COALESCE((SELECT p.barcode FROM products p WHERE p.id = invoice_items.product_id), '')
      WHERE product_name IS NULL OR product_name = ''
    `).run();
    console.log(`Backfilled product_name snapshot on ${unbackfilled} invoice_item(s).`);
  }

  const legacyPinUsers = db
    .prepare("SELECT id, salt, pin_code FROM users WHERE pin_code != '' AND (pin_hash IS NULL OR pin_hash = '')")
    .all();
  if (legacyPinUsers.length > 0) {
    const updatePin = db.prepare("UPDATE users SET pin_hash = ?, pin_code = '' WHERE id = ?");
    for (const u of legacyPinUsers) {
      const hashed = crypto.scryptSync(String(u.pin_code), String(u.salt), 64).toString('hex');
      updatePin.run(hashed, u.id);
    }
    console.log(`Migrated ${legacyPinUsers.length} user PIN(s) to salted scrypt hash.`);
  }

  const { backfillExistingInvoicesAndCustomers } = require('./utils/invoiceNaming');
  backfillExistingInvoicesAndCustomers(db, DATA_DIR);

  const { backfillLedgerData } = require('./utils/ledger');
  backfillLedgerData(db);
}

initializeDB();

module.exports = db;
module.exports.DATA_DIR = DATA_DIR;
module.exports.BACKUPS_DIR = BACKUPS_DIR;
module.exports.DB_PATH = DB_PATH;
module.exports.initializeDB = initializeDB;
module.exports.snapshotBeforeMigration = snapshotBeforeMigration;
