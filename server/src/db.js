const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

function resolveDataDir() {
  if (process.versions.electron) {
    try {
      const { app } = require('electron');
      if (app && app.isPackaged) return app.getPath('userData');
    } catch {
      /* not running inside Electron Main — fall through */
    }
  }
  return process.env.ERP_OTTS_DATA_DIR || path.join(__dirname, '..', 'data');
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, 'database.sqlite');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initializeDB() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id             TEXT PRIMARY KEY,
      name           TEXT NOT NULL,
      description    TEXT DEFAULT '',
      image_url      TEXT DEFAULT '',
      buy_price      REAL NOT NULL DEFAULT 0,
      sell_price     REAL NOT NULL DEFAULT 0,
      stock_quantity INTEGER NOT NULL DEFAULT 0,
      min_stock      INTEGER NOT NULL DEFAULT 0,
      category       TEXT NOT NULL DEFAULT '',
      barcode        TEXT NOT NULL DEFAULT '',
      expiry_date    TEXT NOT NULL DEFAULT '',
      brand_name     TEXT NOT NULL DEFAULT '',
      brand_logo     TEXT NOT NULL DEFAULT '',
      is_frozen      INTEGER NOT NULL DEFAULT 0,
      is_bundle      INTEGER NOT NULL DEFAULT 0,
      is_service     INTEGER NOT NULL DEFAULT 0,
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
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
      id               TEXT PRIMARY KEY,
      invoice_number   TEXT NOT NULL UNIQUE,
      total_sell_amount REAL NOT NULL DEFAULT 0,
      total_buy_amount  REAL NOT NULL DEFAULT 0,
      customer_name     TEXT,
      customer_phone    TEXT,
      shipping_address  TEXT,
      delivery_company  TEXT,
      tracking_number   TEXT,
      delivery_fee      REAL,
      payment_method    TEXT NOT NULL DEFAULT 'cash',
      discount_amount   REAL NOT NULL DEFAULT 0,
      tax_rate          REAL NOT NULL DEFAULT 0,
      tax_amount        REAL NOT NULL DEFAULT 0,
      amount_received   REAL,
      change_due        REAL,
      customer_id       TEXT,
      created_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id             TEXT PRIMARY KEY,
      invoice_id     TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      product_id     TEXT NOT NULL REFERENCES products(id),
      quantity       INTEGER NOT NULL DEFAULT 1,
      unit_sell_price REAL NOT NULL DEFAULT 0,
      unit_buy_price  REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS customers (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      phone      TEXT NOT NULL DEFAULT '',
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
}

function migrate() {
  const tables = {
    products: [
      ['min_stock', 'INTEGER NOT NULL DEFAULT 0'],
      ['category', "TEXT NOT NULL DEFAULT ''"],
      ['barcode', "TEXT NOT NULL DEFAULT ''"],
      ['expiry_date', "TEXT NOT NULL DEFAULT ''"],
      ['brand_name', "TEXT NOT NULL DEFAULT ''"],
      ['brand_logo', "TEXT NOT NULL DEFAULT ''"],
      ['is_service', 'INTEGER NOT NULL DEFAULT 0'],
    ],
    invoices: [
      ['customer_name', 'TEXT'],
      ['customer_phone', 'TEXT'],
      ['shipping_address', 'TEXT'],
      ['delivery_company', 'TEXT'],
      ['tracking_number', 'TEXT'],
      ['delivery_fee', 'REAL'],
      ['payment_method', "TEXT NOT NULL DEFAULT 'cash'"],
      ['discount_amount', 'REAL NOT NULL DEFAULT 0'],
      ['tax_rate', 'REAL NOT NULL DEFAULT 0'],
      ['tax_amount', 'REAL NOT NULL DEFAULT 0'],
      ['amount_received', 'REAL'],
      ['change_due', 'REAL'],
      ['customer_id', 'TEXT'],
    ],
    store_profile: [
      ['wilaya', "TEXT DEFAULT ''"],
      ['commune', "TEXT DEFAULT ''"],
      ['rc', "TEXT DEFAULT ''"],
      ['nis', "TEXT DEFAULT ''"],
      ['ai', "TEXT DEFAULT ''"],
      ['email', "TEXT DEFAULT ''"],
      ['website', "TEXT DEFAULT ''"],
      ['receipt_footer', "TEXT DEFAULT ''"],
    ],
    users: [
      ['pin_hash', "TEXT DEFAULT ''"],
    ],
  };

  const applied = [];
  for (const [table, additions] of Object.entries(tables)) {
    const columns = db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((c) => c.name);

    for (const [column, definition] of additions) {
      if (!columns.includes(column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        applied.push(`${table}.${column}`);
      }
    }
  }
  if (applied.length) console.log('Schema migrated — added columns:', applied.join(', '));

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
}

initializeDB();

module.exports = db;
module.exports.DATA_DIR = DATA_DIR;
module.exports.initializeDB = initializeDB;