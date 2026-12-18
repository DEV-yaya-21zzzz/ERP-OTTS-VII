const db = require('../db');
const { randomUUID } = require('crypto');

function serialize(product) {
  return {
    ...product,
    is_frozen: !!product.is_frozen,
    is_bundle: !!product.is_bundle,
    is_service: !!product.is_service,
  };
}

function getRelationsFor(productId) {
  return db
    .prepare(
      `SELECT pr.*, p.name AS child_name, p.sell_price AS child_sell_price, p.buy_price AS child_buy_price
       FROM product_relations pr
       JOIN products p ON p.id = pr.child_product_id
       WHERE pr.parent_product_id = ?
       ORDER BY pr.relation_type, p.name`
    )
    .all(productId);
}

function attachBundleRelations(products) {
  const bundleIds = products.filter((p) => p.is_bundle).map((p) => p.id);
  if (bundleIds.length === 0) return products;

  const rows = db
    .prepare(
      `SELECT pr.*, p.name AS child_name, p.sell_price AS child_sell_price, p.buy_price AS child_buy_price
       FROM product_relations pr
       JOIN products p ON p.id = pr.child_product_id
       WHERE pr.parent_product_id IN (${bundleIds.map(() => '?').join(',')})
       ORDER BY pr.relation_type, p.name`
    )
    .all(...bundleIds);

  const grouped = new Map();
  for (const r of rows) {
    const arr = grouped.get(r.parent_product_id) || [];
    arr.push(r);
    grouped.set(r.parent_product_id, arr);
  }
  return products.map((p) => (p.is_bundle ? { ...p, relations: grouped.get(p.id) || [] } : p));
}

exports.list = (req, res) => {
  const includeFrozen = req.query.includeFrozen === '1';
  const search = (req.query.search || '').trim();

  let sql = `SELECT * FROM products`;
  const where = [];
  const params = [];

  if (!includeFrozen) where.push('is_frozen = 0');
  if (search) {
    where.push('(name LIKE ? OR description LIKE ? OR barcode LIKE ? OR category LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += ` ORDER BY created_at DESC`;

  const rows = db.prepare(sql).all(...params).map(serialize);
  res.json(attachBundleRelations(rows));
};

exports.get = (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const result = serialize(product);
  if (result.is_bundle) result.relations = getRelationsFor(product.id);
  res.json(result);
};

exports.create = (req, res) => {
  const {
    name,
    description = '',
    image_url = '',
    buy_price = 0,
    sell_price = 0,
    stock_quantity = 0,
    min_stock = 0,
    category = '',
    barcode = '',
    expiry_date = '',
    brand_name = '',
    brand_logo = '',
    is_bundle = false,
    is_service = false,
    relations = [],
  } = req.body;

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'اسم المنتج مطلوب' });
  }
  const numericFields = [buy_price, sell_price, stock_quantity, min_stock].map(Number);
  if (numericFields.some((n) => !Number.isFinite(n) || n < 0)) {
    return res.status(400).json({ error: 'الأسعار وكمية المخزون يجب أن تكون أرقاماً غير سالبة' });
  }

  const id = randomUUID();
  const insert = db.transaction(() => {
    db.prepare(
      `INSERT INTO products (id, name, description, image_url, buy_price, sell_price, stock_quantity, min_stock, category, barcode, expiry_date, brand_name, brand_logo, is_frozen, is_bundle, is_service)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      id,
      String(name).trim(),
      description,
      image_url,
      Number(buy_price),
      Number(sell_price),
      Number(stock_quantity),
      Number(min_stock),
      String(category).trim(),
      String(barcode).trim(),
      expiry_date,
      String(brand_name).trim(),
      brand_logo,
      is_bundle ? 1 : 0,
      is_service ? 1 : 0
    );

    if (is_bundle) {
      const insertRelation = db.prepare(
        `INSERT INTO product_relations (id, parent_product_id, child_product_id, quantity, relation_type)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const r of relations || []) {
        if (!r.child_product_id || Number(r.quantity) < 1) continue;
        insertRelation.run(
          randomUUID(),
          id,
          r.child_product_id,
          Number(r.quantity),
          r.relation_type === 'accessory' ? 'accessory' : 'bundle_item'
        );
      }
    }
  });

  insert();

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  const result = serialize(created);
  if (result.is_bundle) result.relations = getRelationsFor(id);
  res.status(201).json(result);
};

exports.update = (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  const {
    name,
    description,
    image_url,
    buy_price,
    sell_price,
    stock_quantity,
    min_stock,
    category,
    barcode,
    expiry_date,
    brand_name,
    brand_logo,
    is_bundle,
    is_service,
    relations,
  } = req.body;

  const numericChecks = [buy_price, sell_price, stock_quantity, min_stock]
    .filter((v) => v !== undefined)
    .map(Number);
  if (numericChecks.some((n) => !Number.isFinite(n) || n < 0)) {
    return res.status(400).json({ error: 'الأسعار وكمية المخزون يجب أن تكون أرقاماً غير سالبة' });
  }

  const update = db.transaction(() => {
    db.prepare(
      `UPDATE products SET
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         image_url = COALESCE(?, image_url),
         buy_price = COALESCE(?, buy_price),
         sell_price = COALESCE(?, sell_price),
         stock_quantity = COALESCE(?, stock_quantity),
         min_stock = COALESCE(?, min_stock),
         category = COALESCE(?, category),
         barcode = COALESCE(?, barcode),
         expiry_date = COALESCE(?, expiry_date),
         brand_name = COALESCE(?, brand_name),
         brand_logo = COALESCE(?, brand_logo),
         is_bundle = COALESCE(?, is_bundle),
         is_service = COALESCE(?, is_service)
       WHERE id = ?`
    ).run(
      name !== undefined ? String(name).trim() : null,
      description !== undefined ? description : null,
      image_url !== undefined ? image_url : null,
      buy_price !== undefined ? Number(buy_price) : null,
      sell_price !== undefined ? Number(sell_price) : null,
      stock_quantity !== undefined ? Number(stock_quantity) : null,
      min_stock !== undefined ? Number(min_stock) : null,
      category !== undefined ? String(category).trim() : null,
      barcode !== undefined ? String(barcode).trim() : null,
      expiry_date !== undefined ? expiry_date : null,
      brand_name !== undefined ? String(brand_name).trim() : null,
      brand_logo !== undefined ? brand_logo : null,
      is_bundle !== undefined ? (is_bundle ? 1 : 0) : null,
      is_service !== undefined ? (is_service ? 1 : 0) : null,
      existing.id
    );

    if (Array.isArray(relations)) {
      db.prepare('DELETE FROM product_relations WHERE parent_product_id = ?').run(existing.id);
      const insertRelation = db.prepare(
        `INSERT INTO product_relations (id, parent_product_id, child_product_id, quantity, relation_type)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const r of relations) {
        if (!r.child_product_id || Number(r.quantity) < 1) continue;
        insertRelation.run(
          randomUUID(),
          existing.id,
          r.child_product_id,
          Number(r.quantity),
          r.relation_type === 'accessory' ? 'accessory' : 'bundle_item'
        );
      }
    }
  });

  update();

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id);
  const result = serialize(updated);
  if (result.is_bundle) result.relations = getRelationsFor(existing.id);
  res.json(result);
};

exports.decrement = (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  if (product.stock_quantity < 1) {
    return res.status(400).json({ error: 'Product is already out of stock' });
  }

  db.prepare('UPDATE products SET stock_quantity = stock_quantity - 1 WHERE id = ?').run(product.id);
  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(product.id);
  res.json(serialize(updated));
};

exports.freeze = (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  db.prepare('UPDATE products SET is_frozen = 1 WHERE id = ?').run(product.id);
  res.json(serialize({ ...product, is_frozen: 1 }));
};

exports.unfreeze = (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  db.prepare('UPDATE products SET is_frozen = 0 WHERE id = ?').run(product.id);
  res.json(serialize({ ...product, is_frozen: 0 }));
};

exports.remove = (req, res) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT id, name FROM products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'المنتج غير موجود' });

  db.pragma('foreign_keys = OFF');
  try {
    const del = db.transaction(() => {
      db.prepare(
        'DELETE FROM product_relations WHERE parent_product_id = ? OR child_product_id = ?'
      ).run(id, id);
      return db.prepare('DELETE FROM products WHERE id = ?').run(id);
    });
    const result = del();
    if (result.changes === 0) return res.status(404).json({ error: 'المنتج غير موجود' });
    res.json({ success: true });
  } finally {
    db.pragma('foreign_keys = ON');
  }
};