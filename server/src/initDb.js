const db = require('./db');

const schema = `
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
    created_at       TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS invoice_items (
    id             TEXT PRIMARY KEY,
    invoice_id     TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    product_id     TEXT NOT NULL REFERENCES products(id),
    quantity       INTEGER NOT NULL DEFAULT 1,
    unit_sell_price REAL NOT NULL DEFAULT 0,
    unit_buy_price  REAL NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_relations_parent ON product_relations(parent_product_id);
  CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
  CREATE INDEX IF NOT EXISTS idx_invoice_items_product ON invoice_items(product_id);
  CREATE INDEX IF NOT EXISTS idx_invoices_created ON invoices(created_at);
  CREATE INDEX IF NOT EXISTS idx_products_frozen ON products(is_frozen);
`;

db.exec(schema);

const existing = db
  .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
  .all()
  .map((t) => t.name);

console.log('Database initialized at:', db.name);
console.log('Tables ready:', existing.join(', '));

db.close();