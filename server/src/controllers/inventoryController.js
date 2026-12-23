'use strict';

const db = require('../db');
const { randomUUID } = require('crypto');
const {
  centimesToMoney,
  moneyToCentimes,
  sanitizeAppSettings,
  toLocalIsoDate,
} = require('../utils/fiscal');
const {
  getActivePromotionsMap,
  logStockMovement,
  queueLabelReprintIfPriceChanged,
  resolveEffectivePrice,
} = require('../utils/pricing');
const { verifyManagerConfirmation } = require('../middleware/auth');

function getAppConfig() {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    return sanitizeAppSettings(row ? JSON.parse(row.config_json || '{}') : {});
  } catch {
    return sanitizeAppSettings({});
  }
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// ---------------------------------------------------------------------------
// 1. Stock Alerts & Reports
// ---------------------------------------------------------------------------

exports.alerts = (req, res) => {
  const cfg = getAppConfig();
  const thresholdFallback = Number(cfg.lowStockThreshold) || 5;
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.barcode, p.sku, p.category, p.location, p.unit,
              p.stock_quantity, p.min_stock, p.buy_price, p.sell_price, p.expiry_date,
              s.name AS supplier_name
       FROM products p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.is_frozen = 0
         AND p.is_service = 0
         AND p.stock_quantity <= (CASE WHEN p.min_stock > 0 THEN p.min_stock ELSE ? END)
       ORDER BY p.stock_quantity ASC, p.name COLLATE NOCASE ASC`
    )
    .all(thresholdFallback);

  const items = rows.map((r) => {
    const threshold = Number(r.min_stock) > 0 ? Number(r.min_stock) : thresholdFallback;
    const shortage = Math.max(0, threshold - Math.max(0, Number(r.stock_quantity) || 0));
    const buyCent = moneyToCentimes(r.buy_price);
    return {
      ...r,
      effective_min_stock: threshold,
      shortage,
      status: Number(r.stock_quantity) <= 0 ? 'out' : 'low',
      buy_price_cent: buyCent,
      restock_cost_cent: shortage * buyCent,
      restock_cost: centimesToMoney(shortage * buyCent),
    };
  });

  const outCount = items.filter((i) => i.status === 'out').length;
  const lowCount = items.filter((i) => i.status === 'low').length;
  const totalRestockCent = items.reduce((s, i) => s + i.restock_cost_cent, 0);

  res.json({
    thresholdFallback,
    totalAlerts: items.length,
    outCount,
    lowCount,
    totalRestockCent,
    totalRestockCost: centimesToMoney(totalRestockCent),
    items,
  });
};

function buildStockReportData(scope = 'all') {
  const cfg = getAppConfig();
  const thresholdFallback = Number(cfg.lowStockThreshold) || 5;
  const where = ['p.is_frozen = 0', 'p.is_service = 0'];
  const params = [];

  if (scope === 'low') {
    where.push('p.stock_quantity <= (CASE WHEN p.min_stock > 0 THEN p.min_stock ELSE ? END)');
    params.push(thresholdFallback);
  } else if (scope === 'out') {
    where.push('p.stock_quantity <= 0');
  }

  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.barcode, p.sku, p.category, p.location, p.unit,
              p.stock_quantity, p.min_stock, p.buy_price, p.sell_price, p.expiry_date,
              s.name AS supplier_name
       FROM products p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.category COLLATE NOCASE ASC, p.name COLLATE NOCASE ASC`
    )
    .all(...params);

  const promoMap = getActivePromotionsMap(db);
  let totalUnits = 0;
  let totalCostCent = 0;
  let totalRetailCent = 0;
  let outCount = 0;
  let lowCount = 0;

  const items = rows.map((r) => {
    const qty = Math.max(0, Number(r.stock_quantity) || 0);
    const rawQty = Number(r.stock_quantity) || 0;
    const min = Number(r.min_stock) > 0 ? Number(r.min_stock) : thresholdFallback;
    const buyCent = moneyToCentimes(r.buy_price);
    const pricing = resolveEffectivePrice(r, promoMap.get(r.id) || null);
    const costValueCent = qty * buyCent;
    const retailValueCent = qty * pricing.effective_price_cent;
    const status = rawQty <= 0 ? 'out' : rawQty <= min ? 'low' : 'ok';

    if (status === 'out') outCount += 1;
    else if (status === 'low') lowCount += 1;

    totalUnits += rawQty;
    totalCostCent += costValueCent;
    totalRetailCent += retailValueCent;

    return {
      ...r,
      effective_min_stock: min,
      effective_sell_price: pricing.effective_price,
      buy_price_cent: buyCent,
      cost_value_cent: costValueCent,
      cost_value: centimesToMoney(costValueCent),
      retail_value_cent: retailValueCent,
      retail_value: centimesToMoney(retailValueCent),
      status,
    };
  });

  return {
    scope,
    generatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
    summary: {
      totalProducts: items.length,
      totalUnits,
      outCount,
      lowCount,
      totalCostCent,
      totalCostValue: centimesToMoney(totalCostCent),
      totalRetailCent,
      totalRetailValue: centimesToMoney(totalRetailCent),
      potentialProfitCent: totalRetailCent - totalCostCent,
      potentialProfit: centimesToMoney(totalRetailCent - totalCostCent),
    },
    items,
  };
}

exports.buildStockReportData = buildStockReportData;

exports.stockReport = (req, res) => {
  const scope = ['all', 'low', 'out'].includes(req.query.scope) ? req.query.scope : 'all';
  res.json(buildStockReportData(scope));
};

exports.stockReportCsv = (req, res) => {
  const scope = ['all', 'low', 'out'].includes(req.query.scope) ? req.query.scope : 'all';
  const data = buildStockReportData(scope);
  const headers = [
    'اسم المنتج',
    'الباركود',
    'الفئة',
    'الموقع',
    'المورد',
    'الوحدة',
    'الكمية الحالية',
    'الحد الأدنى',
    'الحالة',
    'سعر الشراء (دج)',
    'سعر البيع (دج)',
    'قيمة المخزون بسعر التكلفة (دج)',
    'قيمة المخزون بسعر البيع (دج)',
  ];
  const statusAr = { ok: 'متوفر', low: 'منخفض', out: 'نافد' };
  const lines = [headers.map(csvEscape).join(',')];
  for (const r of data.items) {
    lines.push(
      [
        r.name,
        r.barcode || '',
        r.category || '',
        r.location || '',
        r.supplier_name || '',
        r.unit || 'قطعة',
        r.stock_quantity,
        r.effective_min_stock,
        statusAr[r.status] || r.status,
        Number(r.buy_price || 0).toFixed(2),
        Number(r.effective_sell_price || 0).toFixed(2),
        Number(r.cost_value || 0).toFixed(2),
        Number(r.retail_value || 0).toFixed(2),
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  lines.push('');
  lines.push(
    [
      'الإجمالي',
      '',
      '',
      '',
      '',
      '',
      data.summary.totalUnits,
      '',
      '',
      '',
      '',
      Number(data.summary.totalCostValue || 0).toFixed(2),
      Number(data.summary.totalRetailValue || 0).toFixed(2),
    ]
      .map(csvEscape)
      .join(',')
  );

  const csvWithBom = '\uFEFF' + lines.join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="stock-report-${scope}-${toLocalIsoDate()}.csv"`);
  res.send(csvWithBom);
};

// ---------------------------------------------------------------------------
// 2. Inventory Counts (الجرد — Pause/Resume + Manager Confirmation)
// ---------------------------------------------------------------------------

function refreshCountAggregates(countId) {
  const agg = db
    .prepare(
      `SELECT
         COALESCE(SUM(expected_qty), 0) AS total_expected,
         COALESCE(SUM(CASE WHEN counted_qty IS NOT NULL THEN 1 ELSE 0 END), 0) AS counted_items,
         COUNT(*) AS total_items,
         COALESCE(SUM(CASE WHEN counted_qty IS NOT NULL THEN diff_value_cent ELSE 0 END), 0) AS diff_value_cent
       FROM inventory_count_items
       WHERE count_id = ?`
    )
    .get(countId);

  db.prepare(
    `UPDATE inventory_counts
     SET total_expected = ?,
         total_counted = ?,
         diff_value_cent = ?,
         updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    Number(agg?.total_expected) || 0,
    Number(agg?.counted_items) || 0,
    Math.round(Number(agg?.diff_value_cent) || 0),
    countId
  );
  return agg;
}

exports.listCounts = (req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM inventory_count_items i WHERE i.count_id = c.id) AS total_items,
              (SELECT COUNT(*) FROM inventory_count_items i WHERE i.count_id = c.id AND i.counted_qty IS NOT NULL) AS counted_items,
              (SELECT COUNT(*) FROM inventory_count_items i WHERE i.count_id = c.id AND i.counted_qty IS NOT NULL AND i.diff_qty != 0) AS diff_items
       FROM inventory_counts c
       ORDER BY c.updated_at DESC
       LIMIT 50`
    )
    .all();

  res.json(
    rows.map((r) => ({
      ...r,
      diff_value: centimesToMoney(r.diff_value_cent),
    }))
  );
};

exports.createCount = (req, res) => {
  const { title = '', scope_type = 'all', scope_value = '', notes = '' } = req.body || {};
  const safeScope = ['all', 'category', 'location'].includes(scope_type) ? scope_type : 'all';
  const cleanVal = String(scope_value || '').trim();
  if (safeScope !== 'all' && !cleanVal) {
    return res.status(400).json({ error: safeScope === 'category' ? 'اختر الفئة للجرد' : 'اختر الموقع للجرد' });
  }

  const where = ['is_frozen = 0', 'is_service = 0', 'is_bundle = 0'];
  const params = [];
  if (safeScope === 'category') {
    where.push('category = ?');
    params.push(cleanVal);
  } else if (safeScope === 'location') {
    where.push('location = ?');
    params.push(cleanVal);
  }

  const products = db
    .prepare(`SELECT id, name, barcode, category, location, unit, buy_price, stock_quantity FROM products WHERE ${where.join(' AND ')}`)
    .all(...params);

  if (products.length === 0) {
    return res.status(400).json({ error: 'لا توجد منتجات في النطاق المحدد للجرد' });
  }

  const countId = randomUUID();
  const label =
    String(title || '').trim() ||
    (safeScope === 'category'
      ? `جرد فئة: ${cleanVal}`
      : safeScope === 'location'
        ? `جرد موقع: ${cleanVal}`
        : `جرد شامل — ${toLocalIsoDate()}`);

  const run = db.transaction(() => {
    db.prepare(
      `INSERT INTO inventory_counts (id, title, scope_type, scope_value, status, total_expected, total_counted, diff_value_cent, notes, started_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'in_progress', 0, 0, 0, ?, ?, datetime('now', 'localtime'), datetime('now', 'localtime'))`
    ).run(countId, label, safeScope, cleanVal, String(notes || '').trim(), req.user?.full_name || req.user?.username || '');

    const insItem = db.prepare(
      `INSERT INTO inventory_count_items (id, count_id, product_id, product_name, barcode, category, location, unit, unit_cost_cent, expected_qty, counted_qty, diff_qty, diff_value_cent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, 0)`
    );
    for (const p of products) {
      insItem.run(
        randomUUID(),
        countId,
        p.id,
        p.name,
        p.barcode || '',
        p.category || '',
        p.location || '',
        p.unit || 'قطعة',
        moneyToCentimes(p.buy_price),
        Number(p.stock_quantity) || 0
      );
    }
    refreshCountAggregates(countId);
  });

  run();
  const created = db.prepare('SELECT * FROM inventory_counts WHERE id = ?').get(countId);
  res.status(201).json({ ...created, total_items: products.length, counted_items: 0, diff_value: 0 });
};

exports.getCount = (req, res) => {
  const count = db.prepare('SELECT * FROM inventory_counts WHERE id = ?').get(req.params.id);
  if (!count) return res.status(404).json({ error: 'جلسة الجرد غير موجودة' });

  const search = String(req.query.search || '').trim();
  const filter = String(req.query.filter || 'all');
  const pageSize = Math.min(200, Math.max(10, Math.round(Number(req.query.pageSize) || 50)));
  const page = Math.max(1, Math.round(Number(req.query.page) || 1));

  const where = ['count_id = ?'];
  const params = [count.id];
  if (filter === 'diff') where.push('counted_qty IS NOT NULL AND diff_qty != 0');
  else if (filter === 'counted') where.push('counted_qty IS NOT NULL');
  else if (filter === 'pending') where.push('counted_qty IS NULL');

  if (search) {
    where.push('(product_name LIKE ? OR barcode LIKE ? OR location LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS c FROM inventory_count_items ${whereSql}`).get(...params).c;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const items = db
    .prepare(
      `SELECT * FROM inventory_count_items ${whereSql}
       ORDER BY counted_at DESC NULLS LAST, product_name COLLATE NOCASE ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset)
    .map((it) => ({
      ...it,
      unit_cost: centimesToMoney(it.unit_cost_cent),
      diff_value: centimesToMoney(it.diff_value_cent),
    }));

  const stats = db
    .prepare(
      `SELECT
         COUNT(*) AS total_items,
         SUM(CASE WHEN counted_qty IS NOT NULL THEN 1 ELSE 0 END) AS counted_items,
         SUM(CASE WHEN counted_qty IS NOT NULL AND diff_qty != 0 THEN 1 ELSE 0 END) AS diff_items,
         COALESCE(SUM(CASE WHEN counted_qty IS NOT NULL THEN diff_value_cent ELSE 0 END), 0) AS diff_value_cent,
         COALESCE(SUM(CASE WHEN counted_qty IS NOT NULL AND diff_qty < 0 THEN ABS(diff_value_cent) ELSE 0 END), 0) AS shortage_value_cent,
         COALESCE(SUM(CASE WHEN counted_qty IS NOT NULL AND diff_qty > 0 THEN diff_value_cent ELSE 0 END), 0) AS surplus_value_cent
       FROM inventory_count_items WHERE count_id = ?`
    )
    .get(count.id);

  res.json({
    count: { ...count, diff_value: centimesToMoney(count.diff_value_cent) },
    stats: {
      totalItems: Number(stats?.total_items) || 0,
      countedItems: Number(stats?.counted_items) || 0,
      diffItems: Number(stats?.diff_items) || 0,
      diffValueCent: Math.round(Number(stats?.diff_value_cent) || 0),
      diffValue: centimesToMoney(stats?.diff_value_cent || 0),
      shortageValue: centimesToMoney(stats?.shortage_value_cent || 0),
      surplusValue: centimesToMoney(stats?.surplus_value_cent || 0),
    },
    items,
    total,
    page: safePage,
    pageSize,
    totalPages,
  });
};

exports.scanCountItem = (req, res) => {
  const count = db.prepare('SELECT * FROM inventory_counts WHERE id = ?').get(req.params.id);
  if (!count) return res.status(404).json({ error: 'جلسة الجرد غير موجودة' });
  if (count.status !== 'in_progress') {
    return res.status(400).json({ error: 'لا يمكن التعديل إلا على جلسة جرد جارية' });
  }

  const { barcode = '', product_id = '', counted_qty, mode = 'increment', delta = 1 } = req.body || {};
  let item = null;
  if (product_id) {
    item = db.prepare('SELECT * FROM inventory_count_items WHERE count_id = ? AND product_id = ?').get(count.id, String(product_id));
  } else if (barcode) {
    const cleanCode = String(barcode).trim();
    item = db.prepare('SELECT * FROM inventory_count_items WHERE count_id = ? AND barcode = ?').get(count.id, cleanCode);
    if (!item) {
      return res.status(404).json({ error: `المنتج ذو الباركود "${cleanCode}" غير مدرج في نطاق هذا الجرد` });
    }
  } else {
    return res.status(400).json({ error: 'امسح الباركود أو اختر المنتج' });
  }

  if (!item) return res.status(404).json({ error: 'المنتج غير مدرج في جلسة الجرد' });

  let nextCounted;
  if (mode === 'set' || (counted_qty !== undefined && counted_qty !== null && counted_qty !== '')) {
    nextCounted = Math.round(Number(counted_qty));
    if (!Number.isFinite(nextCounted) || nextCounted < 0) {
      return res.status(400).json({ error: 'الكمية المحسوبة يجب أن تكون عدداً غير سالب' });
    }
  } else {
    const step = Math.round(Number(delta) || 1);
    nextCounted = Math.max(0, (item.counted_qty === null ? 0 : Number(item.counted_qty)) + step);
  }

  const diffQty = nextCounted - Number(item.expected_qty || 0);
  const diffValueCent = diffQty * Number(item.unit_cost_cent || 0);

  const run = db.transaction(() => {
    db.prepare(
      `UPDATE inventory_count_items
       SET counted_qty = ?, diff_qty = ?, diff_value_cent = ?, counted_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(nextCounted, diffQty, diffValueCent, item.id);
    refreshCountAggregates(count.id);
  });
  run();

  const updated = db.prepare('SELECT * FROM inventory_count_items WHERE id = ?').get(item.id);
  res.json({
    item: {
      ...updated,
      unit_cost: centimesToMoney(updated.unit_cost_cent),
      diff_value: centimesToMoney(updated.diff_value_cent),
    },
  });
};

exports.pauseCount = (req, res) => {
  const count = db.prepare('SELECT * FROM inventory_counts WHERE id = ?').get(req.params.id);
  if (!count) return res.status(404).json({ error: 'جلسة الجرد غير موجودة' });
  if (count.status !== 'in_progress') {
    return res.status(400).json({ error: 'يمكن إيقاف جلسة جرد جارية فقط' });
  }
  db.prepare("UPDATE inventory_counts SET status = 'paused', updated_at = datetime('now', 'localtime') WHERE id = ?").run(count.id);
  res.json({ ok: true, status: 'paused' });
};

exports.resumeCount = (req, res) => {
  const count = db.prepare('SELECT * FROM inventory_counts WHERE id = ?').get(req.params.id);
  if (!count) return res.status(404).json({ error: 'جلسة الجرد غير موجودة' });
  if (count.status !== 'paused') {
    return res.status(400).json({ error: 'يمكن استئناف جلسة متوقفة فقط' });
  }
  db.prepare("UPDATE inventory_counts SET status = 'in_progress', updated_at = datetime('now', 'localtime') WHERE id = ?").run(count.id);
  res.json({ ok: true, status: 'in_progress' });
};

exports.cancelCount = (req, res) => {
  const count = db.prepare('SELECT * FROM inventory_counts WHERE id = ?').get(req.params.id);
  if (!count) return res.status(404).json({ error: 'جلسة الجرد غير موجودة' });
  if (count.status === 'applied') {
    return res.status(400).json({ error: 'لا يمكن إلغاء جرد تم اعتماده مسبقاً' });
  }
  db.prepare("UPDATE inventory_counts SET status = 'cancelled', updated_at = datetime('now', 'localtime') WHERE id = ?").run(count.id);
  res.json({ ok: true, status: 'cancelled' });
};

exports.applyCount = (req, res) => {
  const count = db.prepare('SELECT * FROM inventory_counts WHERE id = ?').get(req.params.id);
  if (!count) return res.status(404).json({ error: 'جلسة الجرد غير موجودة' });
  if (!['in_progress', 'paused'].includes(count.status)) {
    return res.status(400).json({ error: 'تم اعتماد أو إلغاء هذه الجلسة مسبقاً' });
  }

  const confirm = verifyManagerConfirmation(req, req.body || {});
  if (!confirm.ok) return res.status(403).json({ error: confirm.error });

  const countedItems = db
    .prepare('SELECT * FROM inventory_count_items WHERE count_id = ? AND counted_qty IS NOT NULL')
    .all(count.id);

  if (countedItems.length === 0) {
    return res.status(400).json({ error: 'لم يتم عد أي منتج في هذه الجلسة بعد' });
  }

  let adjustedProducts = 0;
  let totalDiffCent = 0;

  const run = db.transaction(() => {
    const getProd = db.prepare('SELECT id, stock_quantity, buy_price FROM products WHERE id = ?');
    const setQty = db.prepare("UPDATE products SET stock_quantity = ?, updated_at = datetime('now', 'localtime') WHERE id = ?");

    for (const item of countedItems) {
      const prod = getProd.get(item.product_id);
      if (!prod) continue;
      const currentQty = Number(prod.stock_quantity) || 0;
      const targetQty = Math.round(Number(item.counted_qty) || 0);
      const diff = targetQty - currentQty;
      if (diff !== 0) {
        setQty.run(targetQty, prod.id);
        logStockMovement(db, {
          productId: prod.id,
          delta: diff,
          prevQty: currentQty,
          newQty: targetQty,
          reason: 'inventory_count',
          refId: count.id,
          note: `اعتماد جرد: ${count.title}`,
          user: confirm.user,
        });
        adjustedProducts += 1;
        totalDiffCent += diff * moneyToCentimes(prod.buy_price);
      }
    }

    db.prepare(
      `UPDATE inventory_counts
       SET status = 'applied',
           diff_value_cent = ?,
           applied_by = ?,
           applied_at = datetime('now', 'localtime'),
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(totalDiffCent, confirm.user.full_name || confirm.user.username, count.id);

    db.prepare(
      `INSERT INTO audit_logs (id, action, entity_type, entity_id, details_json)
       VALUES (?, 'apply_inventory_count', 'inventory_count', ?, ?)`
    ).run(
      randomUUID(),
      count.id,
      JSON.stringify({
        title: count.title,
        countedItems: countedItems.length,
        adjustedProducts,
        totalDiffCent,
        approved_by: confirm.user.username,
      })
    );
  });

  run();
  res.json({
    ok: true,
    adjustedProducts,
    countedItems: countedItems.length,
    totalDiffCent,
    totalDiffValue: centimesToMoney(totalDiffCent),
  });
};

// ---------------------------------------------------------------------------
// 3. Product Movement (حركة المنتجات: Hot & Stagnant)
// ---------------------------------------------------------------------------

exports.movement = (req, res) => {
  const cfg = getAppConfig();
  const rawPeriod = Number(req.query.days);
  const periodDays = [7, 30, 90].includes(rawPeriod) ? rawPeriod : 30;
  const rawStagnant = Number(req.query.stagnantDays);
  const stagnantDays = Number.isFinite(rawStagnant) && rawStagnant >= 1 && rawStagnant <= 365
    ? Math.round(rawStagnant)
    : Number(cfg.stagnantDays) || 60;

  const hotRows = db
    .prepare(
      `SELECT p.id, COALESCE(p.name, ii.product_name, 'عنصر محذوف') AS name,
              p.barcode, p.category, p.location, p.unit,
              COALESCE(p.stock_quantity, 0) AS stock_quantity,
              COALESCE(p.buy_price, 0) AS buy_price,
              COALESCE(p.sell_price, 0) AS sell_price,
              SUM(ii.quantity) AS sold_qty,
              ROUND(SUM(ii.quantity * ii.unit_sell_price * 100)) AS revenue_cent,
              MAX(i.created_at) AS last_sale_at
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       LEFT JOIN products p ON p.id = ii.product_id
       WHERE i.doc_type = 'sale'
         AND i.created_at >= datetime('now', 'localtime', ?)
       GROUP BY COALESCE(p.id, ii.product_name)
       ORDER BY sold_qty DESC
       LIMIT 50`
    )
    .all(`-${periodDays} days`)
    .map((r) => ({
      ...r,
      revenue_cent: Math.round(Number(r.revenue_cent) || 0),
      revenue: centimesToMoney(r.revenue_cent || 0),
      tied_value_cent: Math.max(0, Number(r.stock_quantity) || 0) * moneyToCentimes(r.buy_price),
      tied_value: centimesToMoney(Math.max(0, Number(r.stock_quantity) || 0) * moneyToCentimes(r.buy_price)),
    }));

  // Stagnant: in stock, not frozen/service, ADDED at least stagnantDays ago, and NO sale within stagnantDays
  const stagnantRows = db
    .prepare(
      `SELECT p.id, p.name, p.barcode, p.category, p.location, p.unit,
              p.stock_quantity, p.buy_price, p.sell_price, p.created_at,
              (SELECT MAX(i.created_at)
               FROM invoice_items ii
               JOIN invoices i ON i.id = ii.invoice_id
               WHERE ii.product_id = p.id AND i.doc_type = 'sale') AS last_sale_at
       FROM products p
       WHERE p.is_frozen = 0
         AND p.is_service = 0
         AND p.stock_quantity > 0
         AND p.created_at <= datetime('now', 'localtime', ?)
         AND NOT EXISTS (
           SELECT 1
           FROM invoice_items ii
           JOIN invoices i ON i.id = ii.invoice_id
           WHERE ii.product_id = p.id
             AND i.doc_type = 'sale'
             AND i.created_at >= datetime('now', 'localtime', ?)
         )
       ORDER BY (p.stock_quantity * p.buy_price) DESC, p.created_at ASC
       LIMIT 200`
    )
    .all(`-${stagnantDays} days`, `-${stagnantDays} days`)
    .map((r) => {
      const tiedCent = Math.max(0, Number(r.stock_quantity) || 0) * moneyToCentimes(r.buy_price);
      return {
        ...r,
        tied_value_cent: tiedCent,
        tied_value: centimesToMoney(tiedCent),
      };
    });

  const totalTiedCent = stagnantRows.reduce((s, r) => s + r.tied_value_cent, 0);

  res.json({
    periodDays,
    stagnantDays,
    hotProducts: hotRows,
    stagnantProducts: stagnantRows,
    summary: {
      hotCount: hotRows.length,
      stagnantCount: stagnantRows.length,
      totalTiedCent,
      totalTiedValue: centimesToMoney(totalTiedCent),
    },
  });
};

// ---------------------------------------------------------------------------
// 4. Promotions (One source of truth with POS, Labels, Posters)
// ---------------------------------------------------------------------------

exports.listPromotions = (req, res) => {
  const today = toLocalIsoDate();
  const rows = db
    .prepare(
      `SELECT pr.*, p.name AS product_name, p.barcode AS product_barcode, p.sell_price AS current_sell_price, p.category
       FROM promotions pr
       JOIN products p ON p.id = pr.product_id
       ORDER BY pr.is_active DESC, pr.ends_at DESC, pr.created_at DESC
       LIMIT 200`
    )
    .all()
    .map((r) => {
      let state = 'inactive';
      if (r.is_active) {
        if (r.ends_at < today) state = 'expired';
        else if (r.starts_at > today) state = 'upcoming';
        else state = 'active';
      }
      return {
        ...r,
        is_active: !!r.is_active,
        state,
        original_price: centimesToMoney(r.original_price_cent),
        promo_price: centimesToMoney(r.promo_price_cent),
      };
    });

  res.json(rows);
};

exports.createPromotion = (req, res) => {
  const { product_id, title = '', promo_price, starts_at, ends_at } = req.body || {};
  const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(String(product_id || ''));
  if (!prod) return res.status(404).json({ error: 'المنتج غير موجود' });

  const originalCent = moneyToCentimes(prod.sell_price);
  const promoCent = moneyToCentimes(promo_price);
  if (!Number.isFinite(promoCent) || promoCent <= 0 || promoCent >= originalCent) {
    return res.status(400).json({ error: 'سعر العرض يجب أن يكون أكبر من 0 وأقل من السعر الأصلي' });
  }
  const cleanStart = String(starts_at || '').trim();
  const cleanEnd = String(ends_at || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanStart) || !/^\d{4}-\d{2}-\d{2}$/.test(cleanEnd) || cleanEnd < cleanStart) {
    return res.status(400).json({ error: 'تواريخ بداية ونهاية العرض غير صالحة (YYYY-MM-DD)' });
  }

  const discountPct = Math.round(((originalCent - promoCent) / originalCent) * 1000) / 10;
  const id = randomUUID();
  const run = db.transaction(() => {
    db.prepare(
      `INSERT INTO promotions (id, product_id, title, original_price_cent, promo_price_cent, discount_percent, starts_at, ends_at, is_active, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, datetime('now', 'localtime'))`
    ).run(id, prod.id, String(title || '').trim(), originalCent, promoCent, discountPct, cleanStart, cleanEnd, req.user?.full_name || req.user?.username || '');

    queueLabelReprintIfPriceChanged(db, {
      productId: prod.id,
      oldPrice: centimesToMoney(originalCent),
      newPrice: centimesToMoney(promoCent),
      reason: 'promotion_started',
      user: req.user,
    });
  });
  run();

  const row = db.prepare('SELECT * FROM promotions WHERE id = ?').get(id);
  res.status(201).json({
    ...row,
    is_active: !!row.is_active,
    original_price: centimesToMoney(row.original_price_cent),
    promo_price: centimesToMoney(row.promo_price_cent),
  });
};

exports.updatePromotion = (req, res) => {
  const existing = db.prepare('SELECT * FROM promotions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'العرض غير موجود' });

  const { is_active, title, ends_at, promo_price } = req.body || {};
  const nextActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;
  const nextEnd = ends_at && /^\d{4}-\d{2}-\d{2}$/.test(String(ends_at).trim()) ? String(ends_at).trim() : existing.ends_at;
  const nextPromoCent = promo_price !== undefined ? moneyToCentimes(promo_price) : existing.promo_price_cent;
  if (nextPromoCent <= 0 || nextPromoCent >= existing.original_price_cent) {
    return res.status(400).json({ error: 'سعر العرض غير صالح' });
  }
  const discountPct = Math.round(((existing.original_price_cent - nextPromoCent) / existing.original_price_cent) * 1000) / 10;

  db.transaction(() => {
    db.prepare(
      `UPDATE promotions
       SET is_active = ?, title = ?, ends_at = ?, promo_price_cent = ?, discount_percent = ?
       WHERE id = ?`
    ).run(nextActive, title !== undefined ? String(title).trim() : existing.title, nextEnd, nextPromoCent, discountPct, existing.id);

    if (nextActive !== existing.is_active || nextPromoCent !== existing.promo_price_cent) {
      queueLabelReprintIfPriceChanged(db, {
        productId: existing.product_id,
        oldPrice: centimesToMoney(existing.is_active ? existing.promo_price_cent : existing.original_price_cent),
        newPrice: centimesToMoney(nextActive ? nextPromoCent : existing.original_price_cent),
        reason: nextActive ? 'promotion_updated' : 'promotion_ended',
        user: req.user,
      });
    }
  })();

  const updated = db.prepare('SELECT * FROM promotions WHERE id = ?').get(existing.id);
  res.json({
    ...updated,
    is_active: !!updated.is_active,
    original_price: centimesToMoney(updated.original_price_cent),
    promo_price: centimesToMoney(updated.promo_price_cent),
  });
};

exports.deletePromotion = (req, res) => {
  const existing = db.prepare('SELECT * FROM promotions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'العرض غير موجود' });

  db.transaction(() => {
    db.prepare('DELETE FROM promotions WHERE id = ?').run(existing.id);
    if (existing.is_active) {
      queueLabelReprintIfPriceChanged(db, {
        productId: existing.product_id,
        oldPrice: centimesToMoney(existing.promo_price_cent),
        newPrice: centimesToMoney(existing.original_price_cent),
        reason: 'promotion_ended',
        user: req.user,
      });
    }
  })();
  res.json({ ok: true });
};

// ---------------------------------------------------------------------------
// 5. Label Reprint Queue (after price / promo changes)
// ---------------------------------------------------------------------------

exports.listReprints = (req, res) => {
  const status = ['pending', 'printed', 'dismissed'].includes(req.query.status) ? req.query.status : 'pending';
  const rows = db
    .prepare(
      `SELECT q.*, p.name AS product_name, p.barcode AS product_barcode, p.sku, p.category, p.location, p.sell_price
       FROM label_reprint_queue q
       JOIN products p ON p.id = q.product_id
       WHERE q.status = ?
       ORDER BY q.created_at DESC
       LIMIT 200`
    )
    .all(status)
    .map((r) => ({
      ...r,
      old_price: centimesToMoney(r.old_price_cent),
      new_price: centimesToMoney(r.new_price_cent),
    }));
  res.json(rows);
};

exports.markReprintsPrinted = (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (ids.length === 0) return res.status(400).json({ error: 'حدد عنصراً واحداً على الأقل' });

  const run = db.transaction(() => {
    const ph = ids.map(() => '?').join(',');
    const rows = db.prepare(`SELECT id, product_id FROM label_reprint_queue WHERE id IN (${ph})`).all(...ids);
    db.prepare(`UPDATE label_reprint_queue SET status = 'printed', printed_at = datetime('now', 'localtime') WHERE id IN (${ph})`).run(...ids);
    const updProd = db.prepare("UPDATE products SET last_label_printed_at = datetime('now', 'localtime') WHERE id = ?");
    for (const r of rows) updProd.run(r.product_id);
    return rows.length;
  });
  res.json({ ok: true, count: run() });
};

exports.dismissReprints = (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (ids.length === 0) return res.status(400).json({ error: 'حدد عنصراً واحداً على الأقل' });
  const ph = ids.map(() => '?').join(',');
  const info = db.prepare(`UPDATE label_reprint_queue SET status = 'dismissed' WHERE id IN (${ph})`).run(...ids);
  res.json({ ok: true, count: info.changes });
};
