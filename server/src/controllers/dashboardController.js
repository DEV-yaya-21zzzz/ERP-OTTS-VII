'use strict';

const db = require('../db');
const { roundMoney, sanitizeAppSettings, toLocalIsoDate, toLocalMonthPrefix } = require('../utils/fiscal');

function getAppConfig() {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    return sanitizeAppSettings(row ? JSON.parse(row.config_json || '{}') : {});
  } catch {
    return sanitizeAppSettings({});
  }
}

function buildDailyBuckets(fromDate, toDate, rowsByKey) {
  const result = [];
  const cursor = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);

  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10);
    const hit = rowsByKey.get(key);
    const sell = Number(hit?.sell) || 0;
    const buy = Number(hit?.buy) || 0;
    result.push({
      key,
      label: key.slice(5),
      revenue: roundMoney(sell),
      cost: roundMoney(buy),
      profit: roundMoney(sell - buy),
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
      revenue: roundMoney(sell),
      cost: roundMoney(buy),
      profit: roundMoney(sell - buy),
      invoices: Number(hit?.invoices) || 0,
    });
  }
  return result;
}

exports.stats = (req, res) => {
  const period = req.query.period || 'today';
  const cfg = getAppConfig();
  const now = new Date();
  const today = toLocalIsoDate(now);
  const monthStart = `${toLocalMonthPrefix(now)}-01`;
  const weekStartDate = new Date(now);
  weekStartDate.setDate(weekStartDate.getDate() - 6);
  const weekStart = toLocalIsoDate(weekStartDate);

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
              COALESCE(SUM(total_buy_amount), 0) AS buy,
              COALESCE(SUM(tax_amount), 0) AS tax,
              COALESCE(SUM(timbre_amount), 0) AS timbre,
              COALESCE(SUM(delivery_fee), 0) AS delivery
       FROM invoices WHERE created_at >= ? AND created_at <= ?`
    )
    .get(fromTs, toTs);

  const fallbackThreshold = Number(cfg.lowStockThreshold) || 5;
  const lowStock = db
    .prepare(
      `SELECT id, name, category, image_url, stock_quantity, min_stock, sell_price, buy_price
       FROM products
       WHERE is_frozen = 0 AND is_service = 0
         AND stock_quantity <= (CASE WHEN min_stock > 0 THEN min_stock ELSE ? END)
       ORDER BY stock_quantity ASC`
    )
    .all(fallbackThreshold);

  const hotProducts = db
    .prepare(
      `SELECT p.id, COALESCE(p.name, ii.product_name, 'عنصر محذوف') AS name, p.category, p.image_url,
              p.sell_price, p.buy_price, p.stock_quantity,
              SUM(ii.quantity) AS sold_qty, SUM(ii.quantity * ii.unit_sell_price) AS revenue
       FROM invoice_items ii
       LEFT JOIN products p ON p.id = ii.product_id
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.doc_type = 'sale' AND i.created_at >= datetime('now', 'localtime', '-30 days')
       GROUP BY COALESCE(p.id, ii.product_name)
       ORDER BY sold_qty DESC
       LIMIT 10`
    )
    .all();

  const stagnantDays = Math.min(365, Math.max(1, Number(cfg.stagnantDays) || 60));
  const soldWindow = db
    .prepare(
      `SELECT product_id, SUM(quantity) AS qty FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.doc_type = 'sale' AND i.created_at >= datetime('now', 'localtime', ?)
       GROUP BY product_id`
    )
    .all(`-${stagnantDays} days`);
  const soldMap = new Map(soldWindow.map((r) => [r.product_id, Number(r.qty) || 0]));

  const allProducts = db
    .prepare(
      `SELECT id, name, category, image_url, sell_price, buy_price, stock_quantity, min_stock, is_service, is_bundle, created_at
       FROM products WHERE is_frozen = 0`
    )
    .all();

  const cutoffMs = Date.now() - stagnantDays * 86400000;
  const stagnantProducts = allProducts
    .filter((p) => {
      if (p.is_service || (Number(p.stock_quantity) || 0) <= 0) return false;
      const createdMs = p.created_at ? new Date(String(p.created_at).replace(' ', 'T')).getTime() : 0;
      if (createdMs && createdMs > cutoffMs) return false;
      return (soldMap.get(p.id) || 0) === 0;
    })
    .map((p) => ({ ...p, sold_qty: 0 }))
    .sort((a, b) => (b.stock_quantity * b.buy_price) - (a.stock_quantity * a.buy_price))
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
      `SELECT COALESCE(NULLIF(TRIM(p.category), ''), 'غير مصنف') AS category,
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
      revenue: roundMoney(c.revenue),
      profit: roundMoney(c.profit),
    }));

  const inventoryHealth = { healthy: 0, low: 0, outOfStock: 0, services: 0, bundles: 0 };
  for (const p of allProducts) {
    const threshold = (p.min_stock || 0) > 0 ? p.min_stock : fallbackThreshold;
    if (p.is_service) {
      inventoryHealth.services += 1;
    } else if (p.is_bundle) {
      inventoryHealth.bundles += 1;
    } else if ((p.stock_quantity || 0) <= 0) {
      inventoryHealth.outOfStock += 1;
    } else if ((p.stock_quantity || 0) <= threshold) {
      inventoryHealth.low += 1;
    } else {
      inventoryHealth.healthy += 1;
    }
  }

  // Previous-period comparison delta
  const prevEnd = new Date(`${from}T00:00:00`);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const daysSpan = period === 'month' ? 30 : period === '7d' ? 7 : 1;
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (daysSpan - 1));
  const prevSales = db
    .prepare(
      `SELECT COALESCE(SUM(total_sell_amount), 0) AS sell,
              COALESCE(SUM(total_buy_amount), 0) AS buy
       FROM invoices WHERE created_at >= ? AND created_at <= ?`
    )
    .get(`${toLocalIsoDate(prevStart)} 00:00:00`, `${toLocalIsoDate(prevEnd)} 23:59:59`);

  const curSell = roundMoney(sales.sell);
  const curProfit = roundMoney((sales.sell || 0) - (sales.buy || 0));
  const prevSell = roundMoney(prevSales?.sell);
  const prevProfit = roundMoney((prevSales?.sell || 0) - (prevSales?.buy || 0));
  const calcDeltaPct = (cur, prev) => {
    if (!prev || Math.abs(prev) < 0.01) return cur > 0 ? 100 : 0;
    return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
  };

  const expensesRow = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE expense_date >= ? AND expense_date <= ?')
    .get(from, today);

  const codPending = db
    .prepare(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(total_sell_amount + tax_amount + COALESCE(delivery_fee, 0)), 0) AS total
       FROM invoices
       WHERE delivery_status IN ('pending', 'shipped') AND cod_settled_at IS NULL`
    )
    .get();

  const lossAlerts = allProducts
    .filter((p) => Number(p.buy_price) > 0 && Number(p.sell_price) < Number(p.buy_price))
    .slice(0, 8);

  const warnDate = new Date(now);
  warnDate.setDate(warnDate.getDate() + (Number(cfg.expiryWarningDays) || 30));
  const expiringCount = db
    .prepare(
      `SELECT COUNT(*) AS c FROM products
       WHERE is_frozen = 0 AND expiry_date IS NOT NULL AND expiry_date != '' AND expiry_date <= ?`
    )
    .get(toLocalIsoDate(warnDate)).c;

  res.json({
    period,
    invoiceCount: sales.invoices || 0,
    totalProducts,
    totalStock,
    total_sell: curSell,
    total_buy: roundMoney(sales.buy),
    total_tax: roundMoney(sales.tax),
    total_timbre: roundMoney(sales.timbre),
    total_delivery: roundMoney(sales.delivery),
    profit: curProfit,
    sell_delta_pct: calcDeltaPct(curSell, prevSell),
    profit_delta_pct: calcDeltaPct(curProfit, prevProfit),
    expenses_total: roundMoney(expensesRow?.total || 0),
    cod_pending_count: Number(codPending?.cnt) || 0,
    cod_pending_total: roundMoney(codPending?.total || 0),
    lossAlerts,
    expiringCount: Number(expiringCount) || 0,
    lowStock,
    hotProducts,
    stagnantProducts,
    trend,
    categoryBreakdown,
    inventoryHealth,
  });
};

exports.zreport = (req, res) => {
  const date = req.query.date || toLocalIsoDate();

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
    credit: { count: 0, total: 0, received: 0, change: 0 },
  };

  const totals = {
    sell: 0,
    buy: 0,
    discount: 0,
    tax: 0,
    timbre: 0,
    delivery: 0,
    credit: 0,
    returns: 0,
    items: 0,
    invoices: invoices.length,
    collected: 0,
    debtCash: 0,
  };

  for (const inv of invoices) {
    const invSell = Number(inv.total_sell_amount) || 0;
    const invTax = Number(inv.tax_amount) || 0;
    const invTimbre = Number(inv.timbre_amount) || 0;
    const invDel = Number(inv.delivery_fee) || 0;
    const invTotal = roundMoney(invSell + invTax + invTimbre + invDel);
    const invCredit = Number(inv.credit_amount) || 0;
    const paidPart = roundMoney(invTotal - invCredit);

    if (inv.doc_type === 'return') {
      totals.returns = roundMoney(totals.returns + Math.abs(invTotal));
    }

    const mKey = methods[inv.payment_method] ? inv.payment_method : 'cash';
    methods[mKey].count += 1;
    methods[mKey].total = roundMoney(methods[mKey].total + paidPart);
    methods[mKey].received = roundMoney(methods[mKey].received + (Number(inv.amount_received) || 0));
    methods[mKey].change = roundMoney(methods[mKey].change + (Number(inv.change_due) || 0));

    if (invCredit !== 0) {
      methods.credit.total = roundMoney(methods.credit.total + invCredit);
      if (mKey !== 'credit') methods.credit.count += 1;
    }

    totals.sell = roundMoney(totals.sell + invSell);
    totals.buy = roundMoney(totals.buy + (Number(inv.total_buy_amount) || 0));
    totals.discount = roundMoney(totals.discount + (Number(inv.discount_amount) || 0));
    totals.tax = roundMoney(totals.tax + invTax);
    totals.timbre = roundMoney(totals.timbre + invTimbre);
    totals.delivery = roundMoney(totals.delivery + invDel);
    totals.credit = roundMoney(totals.credit + invCredit);
    totals.collected = roundMoney(totals.collected + paidPart);
  }

  const debtCash = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM customer_payments
       WHERE payment_method = 'cash'
         AND status = 'active'
         AND affects_shift = 1
         AND created_at >= ? AND created_at <= ?`
    )
    .get(`${date} 00:00:00`, `${date} 23:59:59`).total;
  totals.debtCash = roundMoney(debtCash || 0);

  const itemRows = db
    .prepare(
      `SELECT COALESCE(SUM(ii.quantity), 0) AS c FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.created_at >= ? AND i.created_at <= ?`
    )
    .get(`${date} 00:00:00`, `${date} 23:59:59`);
  totals.items = Number(itemRows.c) || 0;
  totals.profit = roundMoney(totals.sell - totals.buy);

  const activeShift = db
    .prepare("SELECT id, opening_float, opened_at FROM pos_shifts WHERE status = 'open' ORDER BY opened_at DESC LIMIT 1")
    .get();
  let shiftMovements = { in: 0, out: 0 };
  if (activeShift) {
    const movs = db
      .prepare('SELECT type, COALESCE(SUM(amount), 0) AS s FROM cash_movements WHERE shift_id = ? GROUP BY type')
      .all(activeShift.id);
    for (const r of movs) {
      if (r.type === 'in') shiftMovements.in = roundMoney(r.s);
      if (r.type === 'out') shiftMovements.out = roundMoney(r.s);
    }
  }

  res.json({
    date,
    totals,
    methods,
    shift: activeShift ? { ...activeShift, movements: shiftMovements } : null,
  });
};
