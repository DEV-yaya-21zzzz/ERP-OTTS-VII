'use strict';

const db = require('../db');
const { randomUUID } = require('crypto');
const { roundMoney } = require('../utils/fiscal');
const { ensureCustomerFolder, renameCustomerFolder } = require('../utils/invoiceNaming');

const VALID_TIERS = new Set(['retail', 'half_wholesale', 'wholesale']);
const VALID_PAY_METHODS = new Set(['cash', 'card', 'baridimob', 'cheque']);

function enrichCustomers(rows) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');

  const invAgg = db
    .prepare(
      `SELECT customer_id,
              COUNT(*) AS invoice_count,
              COALESCE(SUM(CASE WHEN doc_type = 'sale' THEN total_sell_amount + tax_amount + timbre_amount + COALESCE(delivery_fee, 0) ELSE 0 END), 0) AS total_spent,
              COALESCE(SUM(credit_amount), 0) AS credit_total
       FROM invoices
       WHERE customer_id IN (${ph})
       GROUP BY customer_id`
    )
    .all(...ids);

  const payAgg = db
    .prepare(
      `SELECT customer_id, COALESCE(SUM(amount), 0) AS paid_total
       FROM customer_payments
       WHERE customer_id IN (${ph})
       GROUP BY customer_id`
    )
    .all(...ids);

  const invMap = new Map(invAgg.map((r) => [r.customer_id, r]));
  const payMap = new Map(payAgg.map((r) => [r.customer_id, r.paid_total]));

  return rows.map((c) => {
    const agg = invMap.get(c.id);
    const creditTotal = roundMoney(agg?.credit_total || 0);
    const paidTotal = roundMoney(payMap.get(c.id) || 0);
    const balanceDue = roundMoney(Math.max(0, creditTotal - paidTotal));
    return {
      ...c,
      discount_percent: Number(c.discount_percent) || 0,
      credit_limit: Number(c.credit_limit) || 0,
      loyalty_points: Number(c.loyalty_points) || 0,
      invoice_count: Number(agg?.invoice_count) || 0,
      total_spent: roundMoney(agg?.total_spent || 0),
      credit_total: creditTotal,
      paid_total: paidTotal,
      balance_due: balanceDue,
    };
  });
}

exports.list = (req, res) => {
  const q = (req.query.search || '').trim();
  const hasDebt = req.query.hasDebt === '1';

  const rows = q
    ? db
        .prepare(
          `SELECT * FROM customers
           WHERE name LIKE ? OR phone LIKE ? OR nif LIKE ? OR rc LIKE ? OR wilaya LIKE ?
           ORDER BY name COLLATE NOCASE LIMIT 200`
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    : db
        .prepare('SELECT * FROM customers ORDER BY name COLLATE NOCASE LIMIT 500')
        .all();

  const enriched = enrichCustomers(rows);
  res.json(hasDebt ? enriched.filter((c) => c.balance_due > 0) : enriched);
};

exports.get = (req, res) => {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'الزبون غير موجود' });

  const [enriched] = enrichCustomers([row]);
  const invoices = db
    .prepare(
      `SELECT id, invoice_number, doc_type, parent_invoice_id, total_sell_amount, tax_amount, timbre_amount, delivery_fee, discount_amount, payment_method, credit_amount, paid_amount, delivery_status, created_at
       FROM invoices
       WHERE customer_id = ?
       ORDER BY created_at DESC LIMIT 100`
    )
    .all(row.id);

  const payments = db
    .prepare(
      `SELECT * FROM customer_payments
       WHERE customer_id = ?
       ORDER BY created_at DESC LIMIT 100`
    )
    .all(row.id);

  res.json({
    customer: enriched,
    invoices,
    payments,
  });
};

exports.create = (req, res) => {
  const {
    name,
    phone = '',
    email = '',
    wilaya = '',
    commune = '',
    address = '',
    rc = '',
    nif = '',
    nis = '',
    ai = '',
    price_tier = 'retail',
    discount_percent = 0,
    credit_limit = 0,
    notes = '',
  } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'اسم الزبون مطلوب' });
  }

  const cleanDiscount = Math.min(100, Math.max(0, Number(discount_percent) || 0));
  const cleanLimit = Math.max(0, Number(credit_limit) || 0);
  const cleanTier = VALID_TIERS.has(price_tier) ? price_tier : 'retail';

  const id = randomUUID();
  db.prepare(
    `INSERT INTO customers (
       id, name, phone, email, wilaya, commune, address, rc, nif, nis, ai,
       price_tier, discount_percent, credit_limit, notes, created_at, updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'), datetime('now', 'localtime'))`
  ).run(
    id,
    String(name).trim(),
    String(phone || '').trim(),
    String(email || '').trim(),
    String(wilaya || '').trim(),
    String(commune || '').trim(),
    String(address || '').trim(),
    String(rc || '').trim(),
    String(nif || '').trim(),
    String(nis || '').trim(),
    String(ai || '').trim(),
    cleanTier,
    cleanDiscount,
    roundMoney(cleanLimit),
    String(notes || '').trim()
  );

  let created = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  try {
    ensureCustomerFolder(db, created);
    created = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  } catch (err) {
    console.warn('Create customer folder warning:', err.message);
  }
  const [enriched] = enrichCustomers([created]);
  res.status(201).json(enriched);
};

exports.update = (req, res) => {
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'الزبون غير موجود' });

  const {
    name,
    phone,
    email,
    wilaya,
    commune,
    address,
    rc,
    nif,
    nis,
    ai,
    price_tier,
    discount_percent,
    credit_limit,
    notes,
  } = req.body || {};

  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({ error: 'اسم الزبون مطلوب' });
  }

  db.prepare(
    `UPDATE customers SET
       name = ?,
       phone = ?,
       email = ?,
       wilaya = ?,
       commune = ?,
       address = ?,
       rc = ?,
       nif = ?,
       nis = ?,
       ai = ?,
       price_tier = ?,
       discount_percent = ?,
       credit_limit = ?,
       notes = ?,
       updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    name !== undefined ? String(name).trim() : existing.name,
    phone !== undefined ? String(phone || '').trim() : existing.phone,
    email !== undefined ? String(email || '').trim() : existing.email,
    wilaya !== undefined ? String(wilaya || '').trim() : existing.wilaya,
    commune !== undefined ? String(commune || '').trim() : existing.commune,
    address !== undefined ? String(address || '').trim() : existing.address,
    rc !== undefined ? String(rc || '').trim() : existing.rc,
    nif !== undefined ? String(nif || '').trim() : existing.nif,
    nis !== undefined ? String(nis || '').trim() : existing.nis,
    ai !== undefined ? String(ai || '').trim() : existing.ai,
    VALID_TIERS.has(price_tier) ? price_tier : existing.price_tier || 'retail',
    discount_percent !== undefined ? Math.min(100, Math.max(0, Number(discount_percent) || 0)) : existing.discount_percent,
    credit_limit !== undefined ? roundMoney(Math.max(0, Number(credit_limit) || 0)) : existing.credit_limit,
    notes !== undefined ? String(notes || '').trim() : existing.notes,
    existing.id
  );

  const nextName = name !== undefined ? String(name).trim() : existing.name;
  if (nextName !== existing.name || !existing.folder_name) {
    try {
      renameCustomerFolder(db, existing.id, existing.folder_name, nextName);
    } catch (err) {
      console.warn('Rename customer folder warning:', err.message);
    }
  }

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(existing.id);
  const [enriched] = enrichCustomers([updated]);
  res.json(enriched);
};

exports.remove = (req, res) => {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'الزبون غير موجود' });

  const [enriched] = enrichCustomers([row]);
  if (enriched.balance_due > 0.01) {
    return res.status(400).json({
      error: `لا يمكن حذف الزبون لوجود دين غير مسدّد بقيمة ${enriched.balance_due} دج`,
    });
  }

  db.transaction(() => {
    db.prepare('UPDATE invoices SET customer_id = NULL WHERE customer_id = ?').run(row.id);
    db.prepare('DELETE FROM customers WHERE id = ?').run(row.id);
  })();

  res.json({ success: true });
};

exports.recordPayment = (req, res) => {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'الزبون غير موجود' });

  const [enriched] = enrichCustomers([row]);
  const amount = roundMoney(req.body?.amount);
  const paymentMethod = VALID_PAY_METHODS.has(req.body?.payment_method) ? req.body.payment_method : 'cash';
  const note = String(req.body?.note || '').trim();
  const invoiceId = req.body?.invoice_id ? String(req.body.invoice_id) : null;

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'مبلغ الدفعة يجب أن يكون موجباً' });
  }
  if (amount > enriched.balance_due + 0.01) {
    return res.status(400).json({
      error: `المبلغ يتجاوز الدين المتبقي (${enriched.balance_due} دج)`,
    });
  }

  const openShift = db.prepare("SELECT id FROM pos_shifts WHERE status = 'open' ORDER BY opened_at DESC LIMIT 1").get();
  const id = randomUUID();
  db.prepare(
    `INSERT INTO customer_payments (id, customer_id, invoice_id, shift_id, amount, payment_method, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`
  ).run(id, row.id, invoiceId, openShift ? openShift.id : null, amount, paymentMethod, note);

  const [after] = enrichCustomers([row]);
  const payment = db.prepare('SELECT * FROM customer_payments WHERE id = ?').get(id);
  res.status(201).json({ customer: after, payment });
};

exports.redeemPoints = (req, res) => {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'الزبون غير موجود' });

  const points = Math.round(Number(req.body?.points) || 0);
  if (points <= 0) {
    return res.status(400).json({ error: 'عدد النقاط غير صالح' });
  }
  if (points > (row.loyalty_points || 0)) {
    return res.status(400).json({ error: 'نقاط الزبون غير كافية للاستبدال' });
  }

  db.prepare(
    "UPDATE customers SET loyalty_points = loyalty_points - ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
  ).run(points, row.id);

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(row.id);
  const [enriched] = enrichCustomers([updated]);
  res.json({ customer: enriched, redeemedPoints: points });
};
