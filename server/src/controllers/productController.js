'use strict';

const db = require('../db');
const { randomUUID } = require('crypto');
const {
  roundMoney,
  moneyToCentimes,
  centimesToMoney,
  sanitizeAppSettings,
} = require('../utils/fiscal');
const {
  getActivePromotionsMap,
  enrichProductWithPromo,
  logStockMovement,
  queueLabelReprintIfPriceChanged,
} = require('../utils/pricing');
const { allocateInternalEan13 } = require('../utils/ean13');
const { verifyManagerConfirmation } = require('../middleware/auth');

function getAppConfig() {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    return sanitizeAppSettings(row ? JSON.parse(row.config_json || '{}') : {});
  } catch {
    return sanitizeAppSettings({});
  }
}

function serialize(product, promoMap = null) {
  const base = {
    ...product,
    location: product.location || '',
    supplier_id: product.supplier_id || null,
    is_frozen: !!product.is_frozen,
    is_bundle: !!product.is_bundle,
    is_service: !!product.is_service,
    needs_review: !!product.needs_review,
  };
  return promoMap ? enrichProductWithPromo(base, promoMap) : base;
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

function findProductByBarcode(barcode, excludeId = null) {
  const clean = String(barcode || '').trim();
  if (!clean) return null;
  if (excludeId) {
    return db
      .prepare('SELECT * FROM products WHERE barcode = ? AND id != ? LIMIT 1')
      .get(clean, excludeId);
  }
  return db.prepare('SELECT * FROM products WHERE barcode = ? LIMIT 1').get(clean);
}

function getSummaryStats(thresholdFallback) {
  const row = db
    .prepare(
      `SELECT
         SUM(CASE WHEN is_frozen = 0 THEN 1 ELSE 0 END) AS total,
         SUM(CASE WHEN is_frozen = 0 AND is_service = 0 AND stock_quantity > (CASE WHEN min_stock > 0 THEN min_stock ELSE ? END) THEN 1 ELSE 0 END) AS healthy,
         SUM(CASE WHEN is_frozen = 0 AND is_service = 0 AND stock_quantity <= (CASE WHEN min_stock > 0 THEN min_stock ELSE ? END) THEN 1 ELSE 0 END) AS lowOrOut,
         SUM(CASE WHEN is_frozen = 0 AND is_service = 0 AND stock_quantity <= 0 THEN 1 ELSE 0 END) AS outOfStock,
         SUM(CASE WHEN is_frozen = 0 AND (is_service = 1 OR is_bundle = 1) THEN 1 ELSE 0 END) AS special,
         SUM(CASE WHEN is_frozen = 1 THEN 1 ELSE 0 END) AS frozen,
         SUM(CASE WHEN is_frozen = 0 AND needs_review = 1 THEN 1 ELSE 0 END) AS needsReview,
         SUM(CASE WHEN is_frozen = 0 AND is_service = 0 THEN stock_quantity ELSE 0 END) AS totalUnits,
         SUM(CASE WHEN is_frozen = 0 AND is_service = 0 AND stock_quantity > 0 THEN ROUND(stock_quantity * buy_price * 100) ELSE 0 END) AS totalCostCent
       FROM products`
    )
    .get(thresholdFallback, thresholdFallback);

  return {
    total: Number(row?.total) || 0,
    healthy: Number(row?.healthy) || 0,
    lowOrOut: Number(row?.lowOrOut) || 0,
    outOfStock: Number(row?.outOfStock) || 0,
    special: Number(row?.special) || 0,
    frozen: Number(row?.frozen) || 0,
    needsReview: Number(row?.needsReview) || 0,
    totalUnits: Number(row?.totalUnits) || 0,
    totalCostValue: centimesToMoney(row?.totalCostCent || 0),
    totalCostCent: Math.round(Number(row?.totalCostCent) || 0),
  };
}

exports.meta = (req, res) => {
  const cfg = getAppConfig();
  const thresholdFallback = Number(cfg.lowStockThreshold) || 5;
  const categories = db
    .prepare("SELECT DISTINCT category FROM products WHERE category != '' ORDER BY category COLLATE NOCASE")
    .all()
    .map((r) => r.category);
  const locations = db
    .prepare("SELECT DISTINCT location FROM products WHERE location != '' ORDER BY location COLLATE NOCASE")
    .all()
    .map((r) => r.location);
  const suppliers = db
    .prepare('SELECT id, name FROM suppliers ORDER BY name COLLATE NOCASE')
    .all();
  const summary = getSummaryStats(thresholdFallback);
  const pendingReprints = db
    .prepare("SELECT COUNT(*) AS c FROM label_reprint_queue WHERE status = 'pending'")
    .get().c;
  const activeCounts = db
    .prepare("SELECT COUNT(*) AS c FROM inventory_counts WHERE status IN ('in_progress', 'paused')")
    .get().c;
  const noBarcodeCount = db
    .prepare("SELECT COUNT(*) AS c FROM products WHERE is_frozen = 0 AND (barcode IS NULL OR TRIM(barcode) = '')")
    .get().c;

  res.json({
    categories,
    locations,
    suppliers,
    summary,
    pendingReprints: Number(pendingReprints) || 0,
    activeCounts: Number(activeCounts) || 0,
    noBarcodeCount: Number(noBarcodeCount) || 0,
  });
};

exports.list = (req, res) => {
  const cfg = getAppConfig();
  const thresholdFallback = Number(cfg.lowStockThreshold) || 5;
  const includeFrozen = req.query.includeFrozen === '1';
  const paginated = req.query.paginated === '1' || req.query.page !== undefined;
  const search = String(req.query.search || '').trim();
  const category = String(req.query.category || '').trim();
  const location = String(req.query.location || '').trim();
  const filter = String(req.query.filter || '').trim();
  const sort = String(req.query.sort || 'newest').trim();

  const where = [];
  const params = [];

  if (filter === 'frozen') {
    where.push('p.is_frozen = 1');
  } else if (!includeFrozen) {
    where.push('p.is_frozen = 0');
  }

  if (filter === 'low') {
    where.push('p.is_service = 0 AND p.stock_quantity <= (CASE WHEN p.min_stock > 0 THEN p.min_stock ELSE ? END)');
    params.push(thresholdFallback);
  } else if (filter === 'out') {
    where.push('p.is_service = 0 AND p.stock_quantity <= 0');
  } else if (filter === 'bundles') {
    where.push('p.is_bundle = 1');
  } else if (filter === 'services') {
    where.push('p.is_service = 1');
  } else if (filter === 'needs_review') {
    where.push('p.needs_review = 1');
  } else if (filter === 'no_barcode') {
    where.push("(p.barcode IS NULL OR TRIM(p.barcode) = '')");
  }

  if (category) {
    where.push('p.category = ?');
    params.push(category);
  }
  if (location) {
    where.push('p.location = ?');
    params.push(location);
  }

  if (search) {
    where.push(
      '(p.name LIKE ? OR p.barcode LIKE ? OR p.sku LIKE ? OR p.category LIKE ? OR p.location LIKE ? OR p.description LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like);
  }

  const SORT_MAP = {
    newest: 'p.created_at DESC, p.rowid DESC',
    name: 'p.name COLLATE NOCASE ASC',
    stock_asc: 'p.stock_quantity ASC, p.name COLLATE NOCASE ASC',
    stock_desc: 'p.stock_quantity DESC, p.name COLLATE NOCASE ASC',
    price_asc: 'p.sell_price ASC',
    price_desc: 'p.sell_price DESC',
  };
  const orderBy = SORT_MAP[sort] || SORT_MAP.newest;

  const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  const selectCols = `
    SELECT p.*, s.name AS supplier_name
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
  `;

  if (!paginated) {
    const rows = db.prepare(`${selectCols}${whereSql} ORDER BY ${orderBy}`).all(...params);
    const promoMap = getActivePromotionsMap(db);
    const serialized = rows.map((r) => serialize(r, promoMap));
    return res.json(attachBundleRelations(serialized));
  }

  const pageSize = Math.min(200, Math.max(10, Math.round(Number(req.query.pageSize) || 50)));
  const page = Math.max(1, Math.round(Number(req.query.page) || 1));
  const total = Number(
    db.prepare(`SELECT COUNT(*) AS c FROM products p${whereSql}`).get(...params)?.c || 0
  );
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const rows = db
    .prepare(`${selectCols}${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset);
  const promoMap = getActivePromotionsMap(db, rows.map((r) => r.id));
  const items = attachBundleRelations(rows.map((r) => serialize(r, promoMap)));

  res.json({
    items,
    total,
    page: safePage,
    pageSize,
    totalPages,
    summary: getSummaryStats(thresholdFallback),
  });
};

exports.byBarcode = (req, res) => {
  const code = String(req.params.barcode || '').trim();
  if (!code) return res.json({ found: false, product: null });
  const row = db
    .prepare(
      `SELECT p.*, s.name AS supplier_name
       FROM products p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.barcode = ?
       LIMIT 1`
    )
    .get(code);
  if (!row) return res.json({ found: false, product: null });
  const promoMap = getActivePromotionsMap(db, [row.id]);
  const product = serialize(row, promoMap);
  if (product.is_bundle) product.relations = getRelationsFor(row.id);
  res.json({ found: true, product });
};

exports.get = (req, res) => {
  const product = db
    .prepare(
      `SELECT p.*, s.name AS supplier_name
       FROM products p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.id = ?`
    )
    .get(req.params.id);
  if (!product) return res.status(404).json({ error: 'المنتج غير موجود' });

  const promoMap = getActivePromotionsMap(db, [product.id]);
  const result = serialize(product, promoMap);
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
    location = '',
    supplier_id = null,
    barcode = '',
    sku = '',
    unit = 'قطعة',
    expiry_date = '',
    brand_name = '',
    brand_logo = '',
    is_bundle = false,
    is_service = false,
    needs_review = false,
    relations = [],
  } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'اسم المنتج مطلوب' });
  }
  const numericFields = [buy_price, sell_price, half_wholesale_price, wholesale_price, stock_quantity, min_stock].map(Number);
  if (numericFields.some((n) => !Number.isFinite(n) || n < 0)) {
    return res.status(400).json({ error: 'الأسعار وكمية المخزون يجب أن تكون أرقاماً غير سالبة' });
  }

  const cleanBarcode = String(barcode || '').trim();
  if (cleanBarcode) {
    const dup = findProductByBarcode(cleanBarcode);
    if (dup) {
      return res.status(409).json({
        error: `الباركود "${cleanBarcode}" مستخدم بالفعل للمنتج "${dup.name}"`,
        code: 'DUPLICATE_BARCODE',
        existingProduct: serialize(dup, getActivePromotionsMap(db, [dup.id])),
      });
    }
  }

  const cleanSupplierId = supplier_id ? String(supplier_id).trim() : null;
  if (cleanSupplierId) {
    const sup = db.prepare('SELECT id FROM suppliers WHERE id = ?').get(cleanSupplierId);
    if (!sup) return res.status(400).json({ error: 'المورد المحدد غير موجود' });
  }

  const id = randomUUID();
  const qty = is_service ? 0 : Math.round(Number(stock_quantity) || 0);
  const sellPriceClean = roundMoney(Number(sell_price) || 0);
  const buyPriceClean = roundMoney(Number(buy_price) || 0);

  const insert = db.transaction(() => {
    db.prepare(
      `INSERT INTO products (
         id, name, description, image_url, buy_price, sell_price,
         half_wholesale_price, wholesale_price, wholesale_min_qty,
         stock_quantity, min_stock, category, location, supplier_id, barcode, sku, unit,
         expiry_date, brand_name, brand_logo, is_frozen, is_bundle, is_service, needs_review, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, datetime('now', 'localtime'))`
    ).run(
      id,
      String(name).trim(),
      String(description || ''),
      String(image_url || ''),
      buyPriceClean,
      sellPriceClean,
      roundMoney(Number(half_wholesale_price) || 0),
      roundMoney(Number(wholesale_price) || 0),
      Math.max(1, Math.round(Number(wholesale_min_qty) || 10)),
      qty,
      Math.round(Number(min_stock) || 0),
      String(category || '').trim(),
      String(location || '').trim(),
      cleanSupplierId,
      cleanBarcode,
      String(sku || '').trim(),
      String(unit || 'قطعة').trim() || 'قطعة',
      String(expiry_date || '').trim(),
      String(brand_name || '').trim(),
      String(brand_logo || ''),
      is_bundle ? 1 : 0,
      is_service ? 1 : 0,
      needs_review ? 1 : 0
    );

    if (!is_service && !is_bundle && qty > 0) {
      logStockMovement(db, {
        productId: id,
        delta: qty,
        prevQty: 0,
        newQty: qty,
        reason: needs_review ? 'pos_quick_add' : 'initial',
        refId: id,
        note: needs_review ? 'إضافة سريعة من نقطة البيع (تحتاج مراجعة)' : 'رصيد افتتاحي عند الإنشاء',
        user: req.user,
      });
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

  try {
    insert();
  } catch (err) {
    if (String(err?.message || '').includes('idx_products_barcode_unique') || String(err?.code || '') === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'هذا الباركود مسجل لمنتج آخر بالفعل', code: 'DUPLICATE_BARCODE' });
    }
    throw err;
  }

  const created = db
    .prepare('SELECT p.*, s.name AS supplier_name FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = ?')
    .get(id);
  const result = serialize(created, getActivePromotionsMap(db, [id]));
  if (result.is_bundle) result.relations = getRelationsFor(id);
  res.status(201).json(result);
};

exports.update = (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المنتج غير موجود' });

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
    location,
    supplier_id,
    barcode,
    sku,
    unit,
    expiry_date,
    brand_name,
    brand_logo,
    is_bundle,
    is_service,
    needs_review,
    relations,
  } = req.body || {};

  const numericChecks = [buy_price, sell_price, half_wholesale_price, wholesale_price, stock_quantity, min_stock]
    .filter((v) => v !== undefined && v !== null && v !== '')
    .map(Number);
  if (numericChecks.some((n) => !Number.isFinite(n) || n < 0)) {
    return res.status(400).json({ error: 'الأسعار وكمية المخزون يجب أن تكون أرقاماً غير سالبة' });
  }

  if (barcode !== undefined) {
    const cleanBarcode = String(barcode || '').trim();
    if (cleanBarcode && cleanBarcode !== existing.barcode) {
      const dup = findProductByBarcode(cleanBarcode, existing.id);
      if (dup) {
        return res.status(409).json({
          error: `الباركود "${cleanBarcode}" مستخدم بالفعل للمنتج "${dup.name}"`,
          code: 'DUPLICATE_BARCODE',
          existingProduct: serialize(dup, getActivePromotionsMap(db, [dup.id])),
        });
      }
    }
  }

  let nextSupplierId = undefined;
  if (supplier_id !== undefined) {
    nextSupplierId = supplier_id ? String(supplier_id).trim() : null;
    if (nextSupplierId) {
      const sup = db.prepare('SELECT id FROM suppliers WHERE id = ?').get(nextSupplierId);
      if (!sup) return res.status(400).json({ error: 'المورد المحدد غير موجود' });
    }
  }

  const nextSellPrice = sell_price !== undefined ? roundMoney(Number(sell_price)) : null;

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
         location = COALESCE(?, location),
         supplier_id = ?,
         barcode = COALESCE(?, barcode),
         sku = COALESCE(?, sku),
         unit = COALESCE(?, unit),
         expiry_date = COALESCE(?, expiry_date),
         brand_name = COALESCE(?, brand_name),
         brand_logo = COALESCE(?, brand_logo),
         is_bundle = COALESCE(?, is_bundle),
         is_service = COALESCE(?, is_service),
         needs_review = COALESCE(?, needs_review),
         updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      name !== undefined ? String(name).trim() : null,
      description !== undefined ? String(description) : null,
      image_url !== undefined ? String(image_url) : null,
      buy_price !== undefined ? roundMoney(Number(buy_price)) : null,
      nextSellPrice,
      half_wholesale_price !== undefined ? roundMoney(Number(half_wholesale_price)) : null,
      wholesale_price !== undefined ? roundMoney(Number(wholesale_price)) : null,
      wholesale_min_qty !== undefined ? Math.max(1, Math.round(Number(wholesale_min_qty) || 10)) : null,
      stock_quantity !== undefined ? Math.round(Number(stock_quantity)) : null,
      min_stock !== undefined ? Math.round(Number(min_stock)) : null,
      category !== undefined ? String(category).trim() : null,
      location !== undefined ? String(location).trim() : null,
      nextSupplierId !== undefined ? nextSupplierId : existing.supplier_id,
      barcode !== undefined ? String(barcode).trim() : null,
      sku !== undefined ? String(sku).trim() : null,
      unit !== undefined ? (String(unit).trim() || 'قطعة') : null,
      expiry_date !== undefined ? String(expiry_date).trim() : null,
      brand_name !== undefined ? String(brand_name).trim() : null,
      brand_logo !== undefined ? String(brand_logo) : null,
      is_bundle !== undefined ? (is_bundle ? 1 : 0) : null,
      is_service !== undefined ? (is_service ? 1 : 0) : null,
      needs_review !== undefined ? (needs_review ? 1 : 0) : null,
      existing.id
    );

    if (stock_quantity !== undefined && Math.round(Number(stock_quantity)) !== Number(existing.stock_quantity) && !existing.is_service) {
      const nextQ = Math.round(Number(stock_quantity));
      const prevQ = Number(existing.stock_quantity) || 0;
      logStockMovement(db, {
        productId: existing.id,
        delta: nextQ - prevQ,
        prevQty: prevQ,
        newQty: nextQ,
        reason: 'manual',
        refId: existing.id,
        note: 'تعديل مباشر من بطاقة المنتج',
        user: req.user,
      });
    }

    if (nextSellPrice !== null && nextSellPrice !== Number(existing.sell_price)) {
      queueLabelReprintIfPriceChanged(db, {
        productId: existing.id,
        oldPrice: existing.sell_price,
        newPrice: nextSellPrice,
        reason: 'price_change',
        user: req.user,
      });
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

  try {
    update();
  } catch (err) {
    if (String(err?.message || '').includes('idx_products_barcode_unique') || String(err?.code || '') === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'هذا الباركود مسجل لمنتج آخر بالفعل', code: 'DUPLICATE_BARCODE' });
    }
    throw err;
  }

  const updated = db
    .prepare('SELECT p.*, s.name AS supplier_name FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = ?')
    .get(existing.id);
  const result = serialize(updated, getActivePromotionsMap(db, [existing.id]));
  if (result.is_bundle) result.relations = getRelationsFor(existing.id);
  res.json(result);
};

exports.approve = (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المنتج غير موجود' });

  const confirm = verifyManagerConfirmation(req, req.body || {});
  if (!confirm.ok) return res.status(403).json({ error: confirm.error });

  const run = db.transaction(() => {
    db.prepare(
      "UPDATE products SET needs_review = 0, updated_at = datetime('now', 'localtime') WHERE id = ?"
    ).run(existing.id);
    db.prepare(
      `INSERT INTO audit_logs (id, action, entity_type, entity_id, details_json)
       VALUES (?, 'approve_product', 'product', ?, ?)`
    ).run(randomUUID(), existing.id, JSON.stringify({ approved_by: confirm.user.username, name: existing.name }));
  });
  run();

  const updated = db
    .prepare('SELECT p.*, s.name AS supplier_name FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = ?')
    .get(existing.id);
  res.json(serialize(updated, getActivePromotionsMap(db, [existing.id])));
};

exports.decrement = (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'المنتج غير موجود' });
  if (product.is_service) return res.status(400).json({ error: 'الخدمات بدون مخزون' });
  if (product.stock_quantity < 1) {
    return res.status(400).json({ error: 'المنتج نافد من المخزون بالفعل' });
  }

  const run = db.transaction(() => {
    const upd = db
      .prepare("UPDATE products SET stock_quantity = stock_quantity - 1, updated_at = datetime('now', 'localtime') WHERE id = ? AND stock_quantity >= 1")
      .run(product.id);
    if (upd.changes === 0) throw new Error('المنتج نافد من المخزون بالفعل');
    const prevQty = Number(product.stock_quantity) || 0;
    logStockMovement(db, {
      productId: product.id,
      delta: -1,
      prevQty,
      newQty: prevQty - 1,
      reason: 'adjustment',
      refId: product.id,
      note: 'إنقاص سريع بمقدار 1',
      user: req.user,
    });
    return db.prepare('SELECT * FROM products WHERE id = ?').get(product.id);
  });

  res.json(serialize(run(), getActivePromotionsMap(db, [product.id])));
};

exports.freeze = (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'المنتج غير موجود' });

  db.prepare("UPDATE products SET is_frozen = 1, updated_at = datetime('now', 'localtime') WHERE id = ?").run(product.id);
  res.json(serialize({ ...product, is_frozen: 1 }));
};

exports.unfreeze = (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'المنتج غير موجود' });

  db.prepare("UPDATE products SET is_frozen = 0, updated_at = datetime('now', 'localtime') WHERE id = ?").run(product.id);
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
      db.prepare('DELETE FROM promotions WHERE product_id = ?').run(id);
      db.prepare('DELETE FROM label_reprint_queue WHERE product_id = ?').run(id);
      db.prepare('DELETE FROM inventory_count_items WHERE product_id = ?').run(id);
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
       LIMIT 200`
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
  const allowedReasons = ['adjustment', 'damage', 'inventory_count', 'loss', 'restock', 'scan_restock'];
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

    logStockMovement(db, {
      productId: existing.id,
      delta: diff,
      prevQty,
      newQty: nextQty,
      reason: safeReason,
      refId: existing.id,
      note: String(note || '').trim(),
      user: req.user,
    });

    return db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id);
  });

  res.json(serialize(run(), getActivePromotionsMap(db, [existing.id])));
};

exports.generateBarcodes = (req, res) => {
  const { productIds = null } = req.body || {};
  const assign = db.transaction(() => {
    let targets;
    if (Array.isArray(productIds) && productIds.length > 0) {
      const ph = productIds.map(() => '?').join(',');
      targets = db
        .prepare(`SELECT id, name, barcode FROM products WHERE id IN (${ph})`)
        .all(...productIds);
    } else {
      targets = db
        .prepare("SELECT id, name, barcode FROM products WHERE is_frozen = 0 AND (barcode IS NULL OR TRIM(barcode) = '')")
        .all();
    }

    const updateStmt = db.prepare(
      "UPDATE products SET barcode = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
    );
    const updated = [];
    for (const p of targets) {
      if (p.barcode && String(p.barcode).trim()) continue;
      const code = allocateInternalEan13(db);
      updateStmt.run(code, p.id);
      updated.push({ id: p.id, name: p.name, barcode: code });
    }
    return updated;
  });

  const updated = assign();
  res.json({ count: updated.length, updated });
};

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

exports.importTemplateCsv = (req, res) => {
  const headers = [
    'name',
    'barcode',
    'sku',
    'category',
    'location',
    'unit',
    'buy_price',
    'sell_price',
    'stock_quantity',
    'min_stock',
    'expiry_date',
  ];
  const sample = [
    ['زيت المائدة 5 لتر', '6130000000012', 'PRD-001', 'مواد غذائية', 'الرف A-1', 'قطعة', '620', '680', '24', '6', '2027-06-30'],
    ['سكر أبيض 1 كغ', '', 'PRD-002', 'مواد غذائية', 'الرف A-2', 'كغ', '90', '105', '50', '10', ''],
  ];
  const lines = [headers.join(','), ...sample.map((row) => row.map(csvEscape).join(','))];
  const csvWithBom = '\uFEFF' + lines.join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="erp-otts-import-template.csv"');
  res.send(csvWithBom);
};

exports.exportCsv = (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, s.name AS supplier_name
       FROM products p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       ORDER BY p.name COLLATE NOCASE`
    )
    .all();
  const headers = [
    'name',
    'barcode',
    'sku',
    'category',
    'location',
    'supplier_name',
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
    'needs_review',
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

exports.parseXlsx = async (req, res) => {
  try {
    const rawBase64 = String(req.body?.fileBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!rawBase64) {
      return res.status(400).json({ error: 'محتوى ملف Excel مفقود' });
    }
    const buf = Buffer.from(rawBase64, 'base64');
    if (buf.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'حجم الملف يتجاوز 10 ميغابايت' });
    }
    // Check ZIP magic bytes (PK\x03\x04) since .xlsx is a ZIP archive
    if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      return res.status(400).json({ error: 'الملف ليس ملف Excel (.xlsx) صالحاً' });
    }
    const { readSheet } = require('read-excel-file/node');
    const sheetRows = await readSheet(buf);
    if (!Array.isArray(sheetRows) || sheetRows.length === 0) {
      return res.status(400).json({ error: 'الملف فارغ أو لا يحتوي على صفوف' });
    }
    const headers = sheetRows[0].map((c, idx) => String(c ?? `عمود ${idx + 1}`).trim());
    const dataRows = sheetRows
      .slice(1, 10001)
      .filter((r) => Array.isArray(r) && r.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== ''))
      .map((r) => r.map((cell) => (cell === null || cell === undefined ? '' : cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell).trim())));

    res.json({ headers, rows: dataRows, totalRows: dataRows.length });
  } catch (err) {
    console.error('XLSX parse error:', err);
    res.status(400).json({ error: 'تعذر قراءة ملف Excel. تأكد أنه بصيغة .xlsx وليس تالفاً.' });
  }
};

function validateImportRows(items) {
  const seenBarcodes = new Map();
  const findByBarcode = db.prepare("SELECT id, name, barcode, stock_quantity, sell_price FROM products WHERE barcode = ? AND barcode != '' LIMIT 1");
  const findBySku = db.prepare("SELECT id, name, barcode, sku, stock_quantity, sell_price FROM products WHERE sku = ? AND sku != '' LIMIT 1");

  const results = [];
  let validCount = 0;
  let errorCount = 0;
  let duplicateDbCount = 0;
  let duplicateFileCount = 0;

  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i] || {};
    const errors = [];
    const warnings = [];
    const name = String(raw.name || '').trim();
    const barcode = String(raw.barcode || '').trim();
    const sku = String(raw.sku || '').trim();
    const sellPriceRaw = raw.sell_price;
    const buyPriceRaw = raw.buy_price;
    const qtyRaw = raw.stock_quantity;
    const minStockRaw = raw.min_stock;

    if (!name) errors.push('اسم المنتج مطلوب');
    const sellPrice = sellPriceRaw === '' || sellPriceRaw === undefined || sellPriceRaw === null ? 0 : Number(sellPriceRaw);
    if (!Number.isFinite(sellPrice) || sellPrice < 0) errors.push('سعر البيع غير صالح');
    const buyPrice = buyPriceRaw === '' || buyPriceRaw === undefined || buyPriceRaw === null ? 0 : Number(buyPriceRaw);
    if (!Number.isFinite(buyPrice) || buyPrice < 0) errors.push('سعر الشراء غير صالح');
    const qty = qtyRaw === '' || qtyRaw === undefined || qtyRaw === null ? 0 : Number(qtyRaw);
    if (!Number.isFinite(qty) || qty < 0) errors.push('الكمية غير صالحة');
    const minStock = minStockRaw === '' || minStockRaw === undefined || minStockRaw === null ? 0 : Number(minStockRaw);
    if (!Number.isFinite(minStock) || minStock < 0) errors.push('الحد الأدنى غير صالح');

    let status = 'new';
    let matchProduct = null;

    if (barcode) {
      if (seenBarcodes.has(barcode)) {
        errors.push(`باركود مكرر داخل الملف (نفس الصف ${seenBarcodes.get(barcode) + 1})`);
        status = 'duplicate_file';
        duplicateFileCount += 1;
      } else {
        seenBarcodes.set(barcode, i);
        const existing = findByBarcode.get(barcode);
        if (existing) {
          status = 'duplicate_db';
          matchProduct = existing;
          duplicateDbCount += 1;
          warnings.push(`موجود مسبقاً: "${existing.name}" (المخزون: ${existing.stock_quantity})`);
        }
      }
    } else if (sku) {
      const existing = findBySku.get(sku);
      if (existing) {
        status = 'duplicate_db';
        matchProduct = existing;
        duplicateDbCount += 1;
        warnings.push(`مطابق برمز SKU للمنتج: "${existing.name}"`);
      }
    }

    const normalized = {
      rowIndex: i + 1,
      name,
      barcode,
      sku,
      category: String(raw.category || '').trim(),
      location: String(raw.location || '').trim(),
      unit: String(raw.unit || 'قطعة').trim() || 'قطعة',
      buy_price: Number.isFinite(buyPrice) && buyPrice >= 0 ? roundMoney(buyPrice) : 0,
      sell_price: Number.isFinite(sellPrice) && sellPrice >= 0 ? roundMoney(sellPrice) : 0,
      half_wholesale_price: Math.max(0, roundMoney(Number(raw.half_wholesale_price) || 0)),
      wholesale_price: Math.max(0, roundMoney(Number(raw.wholesale_price) || 0)),
      wholesale_min_qty: Math.max(1, Math.round(Number(raw.wholesale_min_qty) || 10)),
      stock_quantity: Number.isFinite(qty) && qty >= 0 ? Math.round(qty) : 0,
      min_stock: Number.isFinite(minStock) && minStock >= 0 ? Math.round(minStock) : 0,
      expiry_date: String(raw.expiry_date || '').trim(),
      is_service: raw.is_service === true || raw.is_service === 1 || String(raw.is_service) === '1' ? 1 : 0,
    };

    if (errors.length > 0) errorCount += 1;
    else validCount += 1;

    results.push({
      rowIndex: i + 1,
      status,
      errors,
      warnings,
      matchProduct,
      normalized,
    });
  }

  return {
    rows: results,
    summary: {
      total: items.length,
      valid: validCount,
      errors: errorCount,
      duplicateDb: duplicateDbCount,
      duplicateFile: duplicateFileCount,
      newItems: results.filter((r) => r.errors.length === 0 && r.status === 'new').length,
    },
  };
}

exports.importPreview = (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) {
    return res.status(400).json({ error: 'لا توجد صفوف للمعاينة' });
  }
  if (items.length > 10000) {
    return res.status(400).json({ error: 'الحد الأقصى 10,000 صف في الدفعة الواحدة' });
  }
  res.json(validateImportRows(items));
};

exports.importBulk = (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const onDuplicate = ['update', 'add_stock', 'skip'].includes(req.body?.onDuplicate)
    ? req.body.onDuplicate
    : 'update';

  if (items.length === 0) {
    return res.status(400).json({ error: 'لا توجد صفوف صالحة للاستيراد' });
  }
  if (items.length > 10000) {
    return res.status(400).json({ error: 'الحد الأقصى 10,000 صف في الدفعة الواحدة' });
  }

  const preview = validateImportRows(items);
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const rowErrors = [];

  const findByBarcode = db.prepare("SELECT * FROM products WHERE barcode = ? AND barcode != '' LIMIT 1");
  const findBySku = db.prepare("SELECT * FROM products WHERE sku = ? AND sku != '' LIMIT 1");

  const run = db.transaction(() => {
    const ins = db.prepare(
      `INSERT INTO products (
         id, name, description, image_url, buy_price, sell_price, half_wholesale_price, wholesale_price, wholesale_min_qty,
         stock_quantity, min_stock, category, location, barcode, sku, unit, expiry_date, brand_name, brand_logo, is_bundle, is_service, needs_review, updated_at
       )
       VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 0, ?, 0, datetime('now', 'localtime'))`
    );
    const upd = db.prepare(
      `UPDATE products SET
         name = ?, buy_price = ?, sell_price = ?, half_wholesale_price = ?, wholesale_price = ?, wholesale_min_qty = ?,
         stock_quantity = ?, min_stock = ?, category = ?, location = ?, barcode = ?, sku = ?, unit = ?, expiry_date = ?, is_service = ?,
         updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    );

    for (const r of preview.rows) {
      if (r.errors.length > 0) {
        rowErrors.push({ rowIndex: r.rowIndex, errors: r.errors });
        skipped += 1;
        continue;
      }

      const n = r.normalized;
      const existing =
        (n.barcode && findByBarcode.get(n.barcode)) ||
        (n.sku && findBySku.get(n.sku)) ||
        null;

      if (existing) {
        if (onDuplicate === 'skip') {
          skipped += 1;
          continue;
        }
        const prevQty = Number(existing.stock_quantity) || 0;
        const nextQty = onDuplicate === 'add_stock' ? prevQty + n.stock_quantity : n.stock_quantity;
        const nextSell = n.sell_price > 0 ? n.sell_price : existing.sell_price;
        const nextBuy = n.buy_price > 0 ? n.buy_price : existing.buy_price;
        upd.run(
          n.name || existing.name,
          nextBuy,
          nextSell,
          n.half_wholesale_price > 0 ? n.half_wholesale_price : existing.half_wholesale_price,
          n.wholesale_price > 0 ? n.wholesale_price : existing.wholesale_price,
          n.wholesale_min_qty || existing.wholesale_min_qty,
          nextQty,
          n.min_stock > 0 ? n.min_stock : existing.min_stock,
          n.category || existing.category,
          n.location || existing.location,
          n.barcode || existing.barcode,
          n.sku || existing.sku,
          n.unit || existing.unit,
          n.expiry_date || existing.expiry_date,
          n.is_service ?? existing.is_service,
          existing.id
        );
        if (!n.is_service && nextQty !== prevQty) {
          logStockMovement(db, {
            productId: existing.id,
            delta: nextQty - prevQty,
            prevQty,
            newQty: nextQty,
            reason: 'import',
            refId: existing.id,
            note: onDuplicate === 'add_stock' ? 'إضافة مخزون عبر استيراد جدول' : 'تحديث كمية عبر استيراد جدول',
            user: req.user,
          });
        }
        if (moneyToCentimes(nextSell) !== moneyToCentimes(existing.sell_price)) {
          queueLabelReprintIfPriceChanged(db, {
            productId: existing.id,
            oldPrice: existing.sell_price,
            newPrice: nextSell,
            reason: 'import_price_change',
            user: req.user,
          });
        }
        updated += 1;
      } else {
        const newId = randomUUID();
        ins.run(
          newId, n.name, '',
          n.buy_price, n.sell_price, n.half_wholesale_price, n.wholesale_price, n.wholesale_min_qty,
          n.stock_quantity, n.min_stock, n.category, n.location, n.barcode, n.sku, n.unit, n.expiry_date, n.is_service
        );
        if (!n.is_service && n.stock_quantity > 0) {
          logStockMovement(db, {
            productId: newId,
            delta: n.stock_quantity,
            prevQty: 0,
            newQty: n.stock_quantity,
            reason: 'import',
            refId: newId,
            note: 'استيراد جدول منتجات جديد',
            user: req.user,
          });
        }
        inserted += 1;
      }
    }
  });

  run();
  res.json({ inserted, updated, skipped, rowErrors, total: inserted + updated });
};