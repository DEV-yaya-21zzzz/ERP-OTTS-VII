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
    half_wholesale_price = 0,
    wholesale_price = 0,
    wholesale_min_qty = 10,
    stock_quantity = 0,
    min_stock = 0,
    category = '',
    barcode = '',
    sku = '',
    unit = 'قطعة',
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
  const numericFields = [buy_price, sell_price, half_wholesale_price, wholesale_price, stock_quantity, min_stock].map(Number);
  if (numericFields.some((n) => !Number.isFinite(n) || n < 0)) {
    return res.status(400).json({ error: 'الأسعار وكمية المخزون يجب أن تكون أرقاماً غير سالبة' });
  }

  const id = randomUUID();
  const qty = Number(stock_quantity) || 0;
  const insert = db.transaction(() => {
    db.prepare(
      `INSERT INTO products (
         id, name, description, image_url, buy_price, sell_price,
         half_wholesale_price, wholesale_price, wholesale_min_qty,
         stock_quantity, min_stock, category, barcode, sku, unit,
         expiry_date, brand_name, brand_logo, is_frozen, is_bundle, is_service, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now', 'localtime'))`
    ).run(
      id,
      String(name).trim(),
      description,
      image_url,
      Number(buy_price),
      Number(sell_price),
      Number(half_wholesale_price) || 0,
      Number(wholesale_price) || 0,
      Math.max(1, Math.round(Number(wholesale_min_qty) || 10)),
      qty,
      Number(min_stock),
      String(category).trim(),
      String(barcode).trim(),
      String(sku || '').trim(),
      String(unit || 'قطعة').trim() || 'قطعة',
      expiry_date,
      String(brand_name).trim(),
      brand_logo,
      is_bundle ? 1 : 0,
      is_service ? 1 : 0
    );

    if (!is_service && !is_bundle && qty > 0) {
      db.prepare(
        `INSERT INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, created_at)
         VALUES (?, ?, ?, 0, ?, 'initial', ?, 'رصيد افتتاحي عند الإنشاء', datetime('now', 'localtime'))`
      ).run(randomUUID(), id, qty, qty, id);
    }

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
    half_wholesale_price,
    wholesale_price,
    wholesale_min_qty,
    stock_quantity,
    min_stock,
    category,
    barcode,
    sku,
    unit,
    expiry_date,
    brand_name,
    brand_logo,
    is_bundle,
    is_service,
    relations,
  } = req.body;

  const numericChecks = [buy_price, sell_price, half_wholesale_price, wholesale_price, stock_quantity, min_stock]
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
         half_wholesale_price = COALESCE(?, half_wholesale_price),
         wholesale_price = COALESCE(?, wholesale_price),
         wholesale_min_qty = COALESCE(?, wholesale_min_qty),
         stock_quantity = COALESCE(?, stock_quantity),
         min_stock = COALESCE(?, min_stock),
         category = COALESCE(?, category),
         barcode = COALESCE(?, barcode),
         sku = COALESCE(?, sku),
         unit = COALESCE(?, unit),
         expiry_date = COALESCE(?, expiry_date),
         brand_name = COALESCE(?, brand_name),
         brand_logo = COALESCE(?, brand_logo),
         is_bundle = COALESCE(?, is_bundle),
         is_service = COALESCE(?, is_service),
         updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      name !== undefined ? String(name).trim() : null,
      description !== undefined ? description : null,
      image_url !== undefined ? image_url : null,
      buy_price !== undefined ? Number(buy_price) : null,
      sell_price !== undefined ? Number(sell_price) : null,
      half_wholesale_price !== undefined ? Number(half_wholesale_price) : null,
      wholesale_price !== undefined ? Number(wholesale_price) : null,
      wholesale_min_qty !== undefined ? Math.max(1, Math.round(Number(wholesale_min_qty) || 10)) : null,
      stock_quantity !== undefined ? Number(stock_quantity) : null,
      min_stock !== undefined ? Number(min_stock) : null,
      category !== undefined ? String(category).trim() : null,
      barcode !== undefined ? String(barcode).trim() : null,
      sku !== undefined ? String(sku).trim() : null,
      unit !== undefined ? (String(unit).trim() || 'قطعة') : null,
      expiry_date !== undefined ? expiry_date : null,
      brand_name !== undefined ? String(brand_name).trim() : null,
      brand_logo !== undefined ? brand_logo : null,
      is_bundle !== undefined ? (is_bundle ? 1 : 0) : null,
      is_service !== undefined ? (is_service ? 1 : 0) : null,
      existing.id
    );

    if (stock_quantity !== undefined && Number(stock_quantity) !== Number(existing.stock_quantity) && !existing.is_service) {
      const nextQ = Number(stock_quantity);
      const prevQ = Number(existing.stock_quantity) || 0;
      db.prepare(
        `INSERT INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, created_at)
         VALUES (?, ?, ?, ?, ?, 'manual', ?, 'تعديل مباشر من بطاقة المنتج', datetime('now', 'localtime'))`
      ).run(randomUUID(), existing.id, nextQ - prevQ, prevQ, nextQ, existing.id);
    }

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
  const existing = db.prepare('SELECT id, name, barcode FROM products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'المنتج غير موجود' });

  db.pragma('foreign_keys = OFF');
  try {
    const del = db.transaction(() => {
      db.prepare(
        `UPDATE invoice_items
         SET product_name = CASE WHEN product_name IS NULL OR product_name = '' THEN ? ELSE product_name END,
             unit_barcode = CASE WHEN unit_barcode IS NULL OR unit_barcode = '' THEN ? ELSE unit_barcode END
         WHERE product_id = ?`
      ).run(existing.name, existing.barcode || '', id);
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

exports.movements = (req, res) => {
  const existing = db.prepare('SELECT id, name, stock_quantity, unit FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المنتج غير موجود' });

  const movements = db
    .prepare(
      `SELECT * FROM stock_movements
       WHERE product_id = ?
       ORDER BY created_at DESC
       LIMIT 150`
    )
    .all(existing.id);

  res.json({ product: existing, movements });
};

exports.adjust = (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المنتج غير موجود' });
  if (existing.is_service) {
    return res.status(400).json({ error: 'لا يمكن تعديل مخزون الخدمات' });
  }

  const { delta, new_qty, reason = 'adjustment', note = '' } = req.body || {};
  const allowedReasons = ['adjustment', 'damage', 'inventory_count', 'loss', 'restock'];
  const safeReason = allowedReasons.includes(reason) ? reason : 'adjustment';
  const prevQty = Number(existing.stock_quantity) || 0;

  let nextQty;
  if (new_qty !== undefined && new_qty !== null && new_qty !== '') {
    nextQty = Math.round(Number(new_qty));
  } else if (delta !== undefined && delta !== null && delta !== '') {
    nextQty = Math.round(prevQty + Number(delta));
  } else {
    return res.status(400).json({ error: 'حدد التغيير (delta) أو الكمية الجديدة (new_qty)' });
  }

  if (!Number.isFinite(nextQty)) {
    return res.status(400).json({ error: 'قيمة الكمية غير صالحة' });
  }

  const diff = nextQty - prevQty;
  const run = db.transaction(() => {
    db.prepare(
      "UPDATE products SET stock_quantity = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
    ).run(nextQty, existing.id);

    db.prepare(
      `INSERT INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`
    ).run(randomUUID(), existing.id, diff, prevQty, nextQty, safeReason, existing.id, String(note || '').trim());

    return db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id);
  });

  res.json(serialize(run()));
};

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

exports.exportCsv = (req, res) => {
  const rows = db.prepare('SELECT * FROM products ORDER BY name').all();
  const headers = [
    'name',
    'barcode',
    'sku',
    'category',
    'unit',
    'buy_price',
    'sell_price',
    'half_wholesale_price',
    'wholesale_price',
    'wholesale_min_qty',
    'stock_quantity',
    'min_stock',
    'expiry_date',
    'is_service',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h])).join(','));
  }

  const csvWithBom = '\uFEFF' + lines.join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="erp-otts-products.csv"');
  res.send(csvWithBom);
};

exports.importBulk = (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) {
    return res.status(400).json({ error: 'لا توجد صفوف صالحة للاستيراد' });
  }

  let inserted = 0;
  let updated = 0;

  const findByBarcode = db.prepare("SELECT * FROM products WHERE barcode = ? AND barcode != '' LIMIT 1");
  const findBySku = db.prepare("SELECT * FROM products WHERE sku = ? AND sku != '' LIMIT 1");
  const findByName = db.prepare('SELECT * FROM products WHERE LOWER(name) = LOWER(?) LIMIT 1');

  const run = db.transaction(() => {
    const ins = db.prepare(
      `INSERT INTO products (
         id, name, description, image_url, buy_price, sell_price, half_wholesale_price, wholesale_price, wholesale_min_qty,
         stock_quantity, min_stock, category, barcode, sku, unit, expiry_date, brand_name, brand_logo, is_bundle, is_service, updated_at
       )
       VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 0, ?, datetime('now', 'localtime'))`
    );
    const upd = db.prepare(
      `UPDATE products SET
         name = ?, buy_price = ?, sell_price = ?, half_wholesale_price = ?, wholesale_price = ?, wholesale_min_qty = ?,
         stock_quantity = ?, min_stock = ?, category = ?, barcode = ?, sku = ?, unit = ?, expiry_date = ?, is_service = ?,
         updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    );
    const insMov = db.prepare(
      `INSERT INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, created_at)
       VALUES (?, ?, ?, ?, ?, 'import', ?, ?, datetime('now', 'localtime'))`
    );

    for (const raw of items) {
      const name = String(raw.name || '').trim();
      if (!name) continue;
      const barcode = String(raw.barcode || '').trim();
      const sku = String(raw.sku || '').trim();
      const buyPrice = Math.max(0, Number(raw.buy_price) || 0);
      const sellPrice = Math.max(0, Number(raw.sell_price) || 0);
      const halfWholesale = Math.max(0, Number(raw.half_wholesale_price) || 0);
      const wholesale = Math.max(0, Number(raw.wholesale_price) || 0);
      const wholesaleMin = Math.max(1, Math.round(Number(raw.wholesale_min_qty) || 10));
      const stockQty = Math.round(Number(raw.stock_quantity) || 0);
      const minStock = Math.max(0, Math.round(Number(raw.min_stock) || 0));
      const category = String(raw.category || '').trim();
      const unit = String(raw.unit || 'قطعة').trim() || 'قطعة';
      const expiryDate = String(raw.expiry_date || '').trim();
      const isService = raw.is_service === true || raw.is_service === 1 || String(raw.is_service) === '1' ? 1 : 0;

      const existing =
        (barcode && findByBarcode.get(barcode)) ||
        (sku && findBySku.get(sku)) ||
        findByName.get(name) ||
        null;

      if (existing) {
        const nextBuy =
          raw.buy_price !== undefined && raw.buy_price !== '' ? Math.max(0, Number(raw.buy_price) || 0) : existing.buy_price;
        const nextSell =
          raw.sell_price !== undefined && raw.sell_price !== '' ? Math.max(0, Number(raw.sell_price) || 0) : existing.sell_price;
        const nextHalf =
          raw.half_wholesale_price !== undefined && raw.half_wholesale_price !== ''
            ? Math.max(0, Number(raw.half_wholesale_price) || 0)
            : existing.half_wholesale_price;
        const nextWholesale =
          raw.wholesale_price !== undefined && raw.wholesale_price !== ''
            ? Math.max(0, Number(raw.wholesale_price) || 0)
            : existing.wholesale_price;
        const nextWholesaleMin =
          raw.wholesale_min_qty !== undefined && raw.wholesale_min_qty !== ''
            ? Math.max(1, Math.round(Number(raw.wholesale_min_qty) || 10))
            : existing.wholesale_min_qty;
        const nextMinStock =
          raw.min_stock !== undefined && raw.min_stock !== '' ? Math.max(0, Math.round(Number(raw.min_stock) || 0)) : existing.min_stock;
        const nextCategory = raw.category !== undefined ? String(raw.category).trim() : existing.category;
        const nextUnit = raw.unit !== undefined && String(raw.unit).trim() ? String(raw.unit).trim() : existing.unit;
        const nextExpiry = raw.expiry_date !== undefined ? String(raw.expiry_date).trim() : existing.expiry_date;

        upd.run(
          name,
          nextBuy,
          nextSell,
          nextHalf,
          nextWholesale,
          nextWholesaleMin,
          stockQty,
          nextMinStock,
          nextCategory,
          barcode || existing.barcode,
          sku || existing.sku,
          nextUnit,
          nextExpiry,
          raw.is_service !== undefined ? isService : existing.is_service,
          existing.id
        );
        if (!isService && stockQty !== Number(existing.stock_quantity)) {
          insMov.run(
            randomUUID(),
            existing.id,
            stockQty - Number(existing.stock_quantity),
            Number(existing.stock_quantity) || 0,
            stockQty,
            existing.id,
            'استيراد جدول CSV'
          );
        }
        updated += 1;
      } else {
        const newId = randomUUID();
        ins.run(
          newId, name, String(raw.description || ''),
          buyPrice, sellPrice, halfWholesale, wholesale, wholesaleMin,
          stockQty, minStock, category, barcode, sku, unit, expiryDate, isService
        );
        if (!isService && stockQty !== 0) {
          insMov.run(randomUUID(), newId, stockQty, 0, stockQty, newId, 'استيراد جدول CSV');
        }
        inserted += 1;
      }
    }
  });

  run();
  res.json({ inserted, updated, total: inserted + updated });
};