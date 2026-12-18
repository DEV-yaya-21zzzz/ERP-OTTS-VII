const db = require('../db');

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function buildDailyBuckets(fromDate, toDate, rowsByKey) {
  const result = [];
  const cursor = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);

  while (cursor <= end) {
    const key = toIsoDate(cursor);
    const hit = rowsByKey.get(key);
    const sell = Number(hit?.sell) || 0;
    const buy = Number(hit?.buy) || 0;
    result.push({
      key,
      label: key.slice(5),
      revenue: Math.round(sell * 100) / 100,
      cost: Math.round(buy * 100) / 100,
      profit: Math.round((sell - buy) * 100) / 100,
      invoices: Number(hit?.invoices) || 0,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

function buildHourlyBuckets(rowsByKey) {
  const result = [];
  for (let h = 0; h < 24; h += 1) {
    const key = String(h).padStart(2, '0');
    const hit = rowsByKey.get(key);
    const sell = Number(hit?.sell) || 0;
    const buy = Number(hit?.buy) || 0;
    result.push({
      key,
      label: `${key}:00`,
      revenue: Math.round(sell * 100) / 100,
      cost: Math.round(buy * 100) / 100,
      profit: Math.round((sell - buy) * 100) / 100,
      invoices: Number(hit?.invoices) || 0,
    });
  }
  return result;
}

exports.stats = (req, res) => {
  const period = req.query.period || 'today';
  const now = new Date();
  const today = toIsoDate(now);
  const monthStart = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const weekStartDate = new Date(now);
  weekStartDate.setUTCDate(weekStartDate.getUTCDate() - 6);
  const weekStart = toIsoDate(weekStartDate);

  const from =
    period === 'month' ? monthStart : period === '7d' ? weekStart : today;
  const fromTs = `${from} 00:00:00`;
  const toTs = `${today} 23:59:59`;

  const totalProducts = db
    .prepare('SELECT COUNT(*) AS c FROM products WHERE is_frozen = 0')
    .get().c;

  const totalStock = db
    .prepare('SELECT COALESCE(SUM(stock_quantity), 0) AS s FROM products WHERE is_frozen = 0 AND is_service = 0')
    .get().s;

  const sales = db
    .prepare(
      `SELECT COUNT(*) AS invoices,
              COALESCE(SUM(total_sell_amount), 0) AS sell,
              COALESCE(SUM(total_buy_amount), 0) AS buy
       FROM invoices WHERE created_at >= ? AND created_at <= ?`
    )
    .get(fromTs, toTs);

  const lowStock = db
    .prepare(
      `SELECT id, name, category, image_url, stock_quantity, min_stock, sell_price, buy_price
       FROM products WHERE is_frozen = 0 AND is_service = 0 AND stock_quantity <= min_stock
       ORDER BY stock_quantity ASC`
    )
    .all();

  const hotProducts = db
    .prepare(
      `SELECT p.id, p.name, p.category, p.image_url, p.sell_price, p.buy_price, p.stock_quantity,
              SUM(ii.quantity) AS sold_qty, SUM(ii.quantity * ii.unit_sell_price) AS revenue
       FROM invoice_items ii
       LEFT JOIN products p ON p.id = ii.product_id
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.created_at >= datetime('now', '-30 days')
       GROUP BY p.id
       ORDER BY sold_qty DESC
       LIMIT 10`
    )
    .all();

  const sold30d = db
    .prepare(
      `SELECT product_id, SUM(quantity) AS qty FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.created_at >= datetime('now', '-30 days')
       GROUP BY product_id`
    )
    .all();
  const soldMap = new Map(sold30d.map((r) => [r.product_id, r.qty]));

  const allProducts = db
    .prepare(
      `SELECT id, name, category, image_url, sell_price, buy_price, stock_quantity, min_stock, is_service, is_bundle
       FROM products WHERE is_frozen = 0`
    )
    .all();

  const stagnantProducts = allProducts
    .filter((p) => !p.is_service)
    .map((p) => ({ ...p, sold_qty: soldMap.get(p.id) || 0 }))
    .sort((a, b) => a.sold_qty - b.sold_qty)
    .slice(0, 10);

  const trendFormat = period === 'today' ? '%H' : '%Y-%m-%d';
  const trendRows = db
    .prepare(
      `SELECT strftime('${trendFormat}', created_at) AS bucket,
              COUNT(*) AS invoices,
              COALESCE(SUM(total_sell_amount), 0) AS sell,
              COALESCE(SUM(total_buy_amount), 0) AS buy
       FROM invoices
       WHERE created_at >= ? AND created_at <= ?
       GROUP BY bucket
       ORDER BY bucket ASC`
    )
    .all(fromTs, toTs);
  const rowsByKey = new Map(trendRows.map((r) => [r.bucket, r]));
  const trend =
    period === 'today'
      ? buildHourlyBuckets(rowsByKey)
      : buildDailyBuckets(from, today, rowsByKey);

  const categoryBreakdown = db
    .prepare(
      `SELECT COALESCE(NULLIF(TRIM(p.category), ''), 'Uncategorized') AS category,
              COALESCE(SUM(ii.quantity), 0) AS units,
              COALESCE(SUM(ii.quantity * ii.unit_sell_price), 0) AS revenue,
              COALESCE(SUM(ii.quantity * (ii.unit_sell_price - ii.unit_buy_price)), 0) AS profit
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       LEFT JOIN products p ON p.id = ii.product_id
       WHERE i.created_at >= ? AND i.created_at <= ?
       GROUP BY category
       ORDER BY revenue DESC
       LIMIT 6`
    )
    .all(fromTs, toTs)
    .map((c) => ({
      category: c.category,
      units: Number(c.units) || 0,
      revenue: Math.round((Number(c.revenue) || 0) * 100) / 100,
      profit: Math.round((Number(c.profit) || 0) * 100) / 100,
    }));

  const inventoryHealth = { healthy: 0, low: 0, outOfStock: 0, services: 0, bundles: 0 };
  for (const p of allProducts) {
    if (p.is_service) {
      inventoryHealth.services += 1;
    } else if (p.is_bundle) {
      inventoryHealth.bundles += 1;
    } else if ((p.stock_quantity || 0) <= 0) {
      inventoryHealth.outOfStock += 1;
    } else if ((p.stock_quantity || 0) <= (p.min_stock || 0)) {
      inventoryHealth.low += 1;
    } else {
      inventoryHealth.healthy += 1;
    }
  }

  res.json({
    period,
    invoiceCount: sales.invoices || 0,
    totalProducts,
    totalStock,
    total_sell: sales.sell,
    total_buy: sales.buy,
    profit: sales.sell - sales.buy,
    lowStock,
    hotProducts,
    stagnantProducts,
    trend,
    categoryBreakdown,
    inventoryHealth,
  });
};

exports.zreport = (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);

  const invoices = db
    .prepare(
      `SELECT * FROM invoices
       WHERE created_at >= ? AND created_at <= ?
       ORDER BY created_at, invoice_number`
    )
    .all(`${date} 00:00:00`, `${date} 23:59:59`);

  const methods = {
    cash: { count: 0, total: 0, received: 0, change: 0 },
    card: { count: 0, total: 0, received: 0, change: 0 },
    baridimob: { count: 0, total: 0, received: 0, change: 0 },
    cheque: { count: 0, total: 0, received: 0, change: 0 },
  };

  const totals = { sell: 0, buy: 0, discount: 0, delivery: 0, items: 0, invoices: invoices.length };

  for (const inv of invoices) {
    const m = methods[inv.payment_method] || methods.cash;
    m.count += 1;
    m.total += Number(inv.total_sell_amount) || 0;
    m.received += Number(inv.amount_received) || 0;
    m.change += Number(inv.change_due) || 0;
    totals.sell += Number(inv.total_sell_amount) || 0;
    totals.buy += Number(inv.total_buy_amount) || 0;
    totals.discount += Number(inv.discount_amount) || 0;
    totals.delivery += Number(inv.delivery_fee) || 0;
  }

  const itemRows = db
    .prepare(
      `SELECT COUNT(*) AS c FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.created_at >= ? AND i.created_at <= ?`
    )
    .get(`${date} 00:00:00`, `${date} 23:59:59`);
  totals.items = itemRows.c;

  totals.profit = Math.round((totals.sell - totals.buy) * 100) / 100;
  totals.collected = Math.round(totals.sell * 100) / 100;

  res.json({ date, totals, methods });
};
