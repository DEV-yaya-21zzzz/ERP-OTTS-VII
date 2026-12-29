'use strict';

const db = require('../db');
const { randomUUID } = require('crypto');
const { roundMoney } = require('../utils/fiscal');
const { ensureCustomerFolder, renameCustomerFolder } = require('../utils/invoiceNaming');
const { verifyManagerConfirmation } = require('../middleware/auth');
const {
  MAX_THUMB_CHARS,
  appendHistoryEvent,
  editPaymentInTx,
  getCustomerBalanceSummary,
  logAudit,
  nextEntityCode,
  recomputeCustomerAllocations,
  recordAdjustmentInTx,
  recordCustomerPaymentInTx,
  sanitizeAvatarDataUrl,
  voidPaymentInTx,
} = require('../utils/ledger');

const VALID_TIERS = new Set(['retail', 'half_wholesale', 'wholesale']);

function safeParseJson(raw, fallback) {
  try {
    return JSON.parse(raw || '');
  } catch {
    return fallback;
  }
}

function enrichCustomers(rows) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');

  const invAgg = db
    .prepare(
      `SELECT customer_id,
              COUNT(*) AS invoice_count,
              COALESCE(SUM(CASE WHEN doc_type = 'sale' THEN total_sell_amount + tax_amount + timbre_amount + COALESCE(delivery_fee, 0) ELSE 0 END), 0) AS total_spent,
              COALESCE(SUM(credit_amount), 0) AS credit_total,
              MAX(created_at) AS last_purchase_at
       FROM invoices
       WHERE customer_id IN (${ph})
       GROUP BY customer_id`
    )
    .all(...ids);

  const payAgg = db
    .prepare(
      `SELECT customer_id,
              COUNT(*) AS payment_count,
              COALESCE(SUM(amount), 0) AS paid_total,
              MAX(created_at) AS last_payment_at
       FROM customer_payments
       WHERE customer_id IN (${ph}) AND status = 'active'
       GROUP BY customer_id`
    )
    .all(...ids);

  const adjAgg = db
    .prepare(
      `SELECT entity_id AS customer_id,
              COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount ELSE 0 END), 0) AS adj_debit,
              COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE 0 END), 0) AS adj_credit
       FROM ledger_adjustments
       WHERE entity_type = 'customer' AND entity_id IN (${ph}) AND status = 'active'
       GROUP BY entity_id`
    )
    .all(...ids);

  const invMap = new Map(invAgg.map((r) => [r.customer_id, r]));
  const payMap = new Map(payAgg.map((r) => [r.customer_id, r]));
  const adjMap = new Map(adjAgg.map((r) => [r.customer_id, r]));

  return rows.map((c) => {
    const agg = invMap.get(c.id);
    const pay = payMap.get(c.id);
    const adj = adjMap.get(c.id);
    const creditTotal = roundMoney(agg?.credit_total || 0);
    const paidTotal = roundMoney(pay?.paid_total || 0);
    const adjDebit = roundMoney(adj?.adj_debit || 0);
    const adjCredit = roundMoney(adj?.adj_credit || 0);
    const netBalance = roundMoney(creditTotal + adjDebit - paidTotal - adjCredit);
    const balanceDue = netBalance > 0 ? netBalance : 0;
    const advanceBalance = netBalance < 0 ? roundMoney(Math.abs(netBalance)) : 0;

    return {
      ...c,
      has_avatar: Boolean(c.has_avatar || c.avatar_thumb || c.avatar_url),
      discount_percent: Number(c.discount_percent) || 0,
      credit_limit: Number(c.credit_limit) || 0,
      payment_terms_days: Number(c.payment_terms_days) || 0,
      loyalty_points: Number(c.loyalty_points) || 0,
      invoice_count: Number(agg?.invoice_count) || 0,
      payment_count: Number(pay?.payment_count) || 0,
      total_spent: roundMoney(agg?.total_spent || 0),
      credit_total: creditTotal,
      paid_total: paidTotal,
      adj_debit: adjDebit,
      adj_credit: adjCredit,
      net_balance: netBalance,
      balance_due: balanceDue,
      advance_balance: advanceBalance,
      last_purchase_at: agg?.last_purchase_at || null,
      last_payment_at: pay?.last_payment_at || null,
    };
  });
}

// Lightweight projection excluding heavy full-res avatar_url and JSON snapshot on list queries
const LIST_COLUMNS = `
  id, code, name, phone, phone2, email, contact_person, wilaya, commune, address,
  bank_account, rc, nif, nis, ai, price_tier, discount_percent, credit_limit,
  payment_terms_days, loyalty_points, avatar_thumb,
  CASE WHEN avatar_url <> '' OR avatar_thumb <> '' THEN 1 ELSE 0 END AS has_avatar,
  folder_name, notes, created_at, updated_at
`;

exports.list = (req, res) => {
  const q = (req.query.search || '').trim();
  const hasDebt = req.query.hasDebt === '1';
  const hasAdvance = req.query.hasAdvance === '1';
  const paginated = req.query.paginated === '1';
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const limit = Math.min(2000, Math.max(1, Math.floor(Number(req.query.limit) || (paginated ? 50 : 1000))));
  const offset = (page - 1) * limit;

  const where = [];
  const params = [];
  if (q) {
    const like = `%${q}%`;
    where.push('(name LIKE ? OR code LIKE ? OR phone LIKE ? OR phone2 LIKE ? OR nif LIKE ? OR rc LIKE ? OR wilaya LIKE ? OR contact_person LIKE ?)');
    params.push(like, like, like, like, like, like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = db
    .prepare(`SELECT ${LIST_COLUMNS} FROM customers ${whereSql} ORDER BY name COLLATE NOCASE LIMIT 5000`)
    .all(...params);

  let enriched = enrichCustomers(rows);

  const summary = enriched.reduce(
    (acc, c) => {
      acc.totalCount += 1;
      acc.totalSpent = roundMoney(acc.totalSpent + c.total_spent);
      acc.totalDebt = roundMoney(acc.totalDebt + c.balance_due);
      acc.totalAdvance = roundMoney(acc.totalAdvance + c.advance_balance);
      if (c.balance_due > 0) acc.debtCount += 1;
      if (c.advance_balance > 0) acc.advanceCount += 1;
      if (c.credit_limit > 0 && c.balance_due >= c.credit_limit) acc.overLimitCount += 1;
      return acc;
    },
    { totalCount: 0, debtCount: 0, advanceCount: 0, overLimitCount: 0, totalDebt: 0, totalAdvance: 0, totalSpent: 0 }
  );

  if (hasDebt) enriched = enriched.filter((c) => c.balance_due > 0);
  if (hasAdvance) enriched = enriched.filter((c) => c.advance_balance > 0);

  if (!paginated) {
    return res.json(enriched.slice(0, limit));
  }

  const total = enriched.length;
  res.json({
    items: enriched.slice(offset, offset + limit),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    summary,
  });
};

exports.get = (req, res) => {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'الزبون غير موجود' });

  recomputeCustomerAllocations(db, row.id);
  const [enriched] = enrichCustomers([row]);
  enriched.client_history = safeParseJson(row.client_history, []);

  const invLimit = Math.min(200, Math.max(1, Number(req.query.invLimit) || 50));
  const invOffset = Math.max(0, Number(req.query.invOffset) || 0);
  const invoicesTotal = db.prepare('SELECT COUNT(*) AS c FROM invoices WHERE customer_id = ?').get(row.id).c;
  const invoices = db
    .prepare(
      `SELECT id, invoice_number, doc_type, parent_invoice_id, total_sell_amount, tax_amount, timbre_amount,
              delivery_fee, discount_amount, payment_method, credit_amount, credit_settled_amount,
              paid_amount, delivery_status, notes, created_at
       FROM invoices
       WHERE customer_id = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT ? OFFSET ?`
    )
    .all(row.id, invLimit, invOffset)
    .map((inv) => ({
      ...inv,
      gross_total: roundMoney(
        (Number(inv.total_sell_amount) || 0) +
          (Number(inv.tax_amount) || 0) +
          (Number(inv.timbre_amount) || 0) +
          (Number(inv.delivery_fee) || 0)
      ),
      credit_remaining:
        inv.doc_type === 'sale' && Number(inv.credit_amount) > 0
          ? roundMoney(Math.max(0, Number(inv.credit_amount) - Number(inv.credit_settled_amount || 0)))
          : 0,
    }));

  const payments = db
    .prepare(
      `SELECT * FROM customer_payments
       WHERE customer_id = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT 100`
    )
    .all(row.id)
    .map((p) => ({ ...p, allocations: safeParseJson(p.allocations_json, []) }));

  const historyTotal = db.prepare('SELECT COUNT(*) AS c FROM client_history WHERE customer_id = ?').get(row.id).c;
  const history = db
    .prepare(
      `SELECT * FROM client_history
       WHERE customer_id = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT 50 OFFSET 0`
    )
    .all(row.id)
    .map((h) => ({ ...h, meta: safeParseJson(h.meta_json, {}) }));

  const openInvoices = db
    .prepare(
      `SELECT id, invoice_number, total_sell_amount, tax_amount, timbre_amount, delivery_fee,
              credit_amount, credit_settled_amount, created_at
       FROM invoices
       WHERE customer_id = ? AND doc_type = 'sale' AND credit_amount > credit_settled_amount + 0.009
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(row.id)
    .map((i) => ({
      ...i,
      remaining: roundMoney(Math.max(0, Number(i.credit_amount) - Number(i.credit_settled_amount || 0))),
    }));

  res.json({
    customer: enriched,
    invoices,
    invoicesTotal,
    openInvoices,
    payments,
    history,
    historyTotal,
  });
};

exports.history = (req, res) => {
  const row = db.prepare('SELECT id FROM customers WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'الزبون غير موجود' });

  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const limit = Math.min(200, Math.max(1, Math.floor(Number(req.query.limit) || 30)));
  const offset = (page - 1) * limit;
  const eventType = (req.query.type || '').trim();
  const from = (req.query.from || '').trim();
  const to = (req.query.to || '').trim();
  const search = (req.query.search || '').trim();

  const where = ['customer_id = ?'];
  const params = [row.id];
  if (eventType) {
    if (eventType === 'sales') where.push("event_type LIKE 'sale_%'");
    else if (eventType === 'payments') where.push("event_type IN ('payment', 'payment_void', 'payment_edit')");
    else if (eventType === 'adjustments') where.push("event_type LIKE 'adjustment_%'");
    else {
      where.push('event_type = ?');
      params.push(eventType);
    }
  }
  if (from) {
    where.push('created_at >= ?');
    params.push(`${from} 00:00:00`);
  }
  if (to) {
    where.push('created_at <= ?');
    params.push(`${to} 23:59:59`);
  }
  if (search) {
    const like = `%${search}%`;
    where.push('(ref_number LIKE ? OR note LIKE ?)');
    params.push(like, like);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS c FROM client_history ${whereSql}`).get(...params).c;
  const items = db
    .prepare(
      `SELECT * FROM client_history ${whereSql}
       ORDER BY created_at DESC, rowid DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset)
    .map((h) => ({ ...h, meta: safeParseJson(h.meta_json, {}) }));

  res.json({
    items,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    summary: getCustomerBalanceSummary(db, row.id),
  });
};

exports.create = (req, res) => {
  const {
    name,
    phone = '',
    phone2 = '',
    email = '',
    contact_person = '',
    wilaya = '',
    commune = '',
    address = '',
    bank_account = '',
    rc = '',
    nif = '',
    nis = '',
    ai = '',
    price_tier = 'retail',
    discount_percent = 0,
    credit_limit = 0,
    payment_terms_days = 0,
    avatar_url = '',
    avatar_thumb = '',
    notes = '',
  } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'اسم الزبون مطلوب' });
  }

  let cleanAvatar = '';
  let cleanThumb = '';
  try {
    cleanAvatar = sanitizeAvatarDataUrl(avatar_url);
    cleanThumb = sanitizeAvatarDataUrl(avatar_thumb || cleanAvatar, MAX_THUMB_CHARS);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const cleanDiscount = Math.min(100, Math.max(0, Number(discount_percent) || 0));
  const cleanLimit = Math.max(0, Number(credit_limit) || 0);
  const cleanTerms = Math.max(0, Math.min(365, Math.round(Number(payment_terms_days) || 0)));
  const cleanTier = VALID_TIERS.has(price_tier) ? price_tier : 'retail';

  const id = randomUUID();
  const code = nextEntityCode(db, 'customer');

  db.prepare(
    `INSERT INTO customers (
       id, code, name, phone, phone2, email, contact_person, wilaya, commune, address,
       bank_account, rc, nif, nis, ai, price_tier, discount_percent, credit_limit,
       payment_terms_days, avatar_url, avatar_thumb, notes, created_at, updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'), datetime('now', 'localtime'))`
  ).run(
    id,
    code,
    String(name).trim(),
    String(phone || '').trim(),
    String(phone2 || '').trim(),
    String(email || '').trim(),
    String(contact_person || '').trim(),
    String(wilaya || '').trim(),
    String(commune || '').trim(),
    String(address || '').trim(),
    String(bank_account || '').trim(),
    String(rc || '').trim(),
    String(nif || '').trim(),
    String(nis || '').trim(),
    String(ai || '').trim(),
    cleanTier,
    cleanDiscount,
    roundMoney(cleanLimit),
    cleanTerms,
    cleanAvatar,
    cleanThumb,
    String(notes || '').trim()
  );

  let created = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  try {
    ensureCustomerFolder(db, created);
    created = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  } catch (err) {
    console.warn('Create customer folder warning:', err.message);
  }

  logAudit(db, 'customer_created', 'customer', id, req.user, { code, name: created.name });
  const [enriched] = enrichCustomers([created]);
  res.status(201).json(enriched);
};

exports.update = (req, res) => {
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'الزبون غير موجود' });

  const {
    name,
    phone,
    phone2,
    email,
    contact_person,
    wilaya,
    commune,
    address,
    bank_account,
    rc,
    nif,
    nis,
    ai,
    price_tier,
    discount_percent,
    credit_limit,
    payment_terms_days,
    avatar_url,
    avatar_thumb,
    notes,
    manager_auth,
  } = req.body || {};

  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({ error: 'اسم الزبون مطلوب' });
  }

  // Raising credit limit requires manager PIN/password confirmation
  const nextLimit = credit_limit !== undefined ? roundMoney(Math.max(0, Number(credit_limit) || 0)) : Number(existing.credit_limit || 0);
  const prevLimit = Number(existing.credit_limit || 0);
  let approver = req.user;
  if (credit_limit !== undefined && nextLimit > prevLimit + 0.01) {
    const authCheck = verifyManagerConfirmation(req, manager_auth || {});
    if (!authCheck.ok) {
      return res.status(403).json({ error: authCheck.error, requiresManagerAuth: true });
    }
    approver = authCheck.user;
  }

  let nextAvatar = existing.avatar_url || '';
  let nextThumb = existing.avatar_thumb || '';
  if (avatar_url !== undefined) {
    try {
      nextAvatar = sanitizeAvatarDataUrl(avatar_url);
      nextThumb = nextAvatar ? sanitizeAvatarDataUrl(avatar_thumb || nextAvatar, MAX_THUMB_CHARS) : '';
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }

  const nextTerms =
    payment_terms_days !== undefined
      ? Math.max(0, Math.min(365, Math.round(Number(payment_terms_days) || 0)))
      : Number(existing.payment_terms_days) || 0;

  db.prepare(
    `UPDATE customers SET
       name = ?,
       phone = ?,
       phone2 = ?,
       email = ?,
       contact_person = ?,
       wilaya = ?,
       commune = ?,
       address = ?,
       bank_account = ?,
       rc = ?,
       nif = ?,
       nis = ?,
       ai = ?,
       price_tier = ?,
       discount_percent = ?,
       credit_limit = ?,
       payment_terms_days = ?,
       avatar_url = ?,
       avatar_thumb = ?,
       notes = ?,
       updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    name !== undefined ? String(name).trim() : existing.name,
    phone !== undefined ? String(phone || '').trim() : existing.phone,
    phone2 !== undefined ? String(phone2 || '').trim() : existing.phone2 || '',
    email !== undefined ? String(email || '').trim() : existing.email,
    contact_person !== undefined ? String(contact_person || '').trim() : existing.contact_person || '',
    wilaya !== undefined ? String(wilaya || '').trim() : existing.wilaya,
    commune !== undefined ? String(commune || '').trim() : existing.commune,
    address !== undefined ? String(address || '').trim() : existing.address,
    bank_account !== undefined ? String(bank_account || '').trim() : existing.bank_account || '',
    rc !== undefined ? String(rc || '').trim() : existing.rc,
    nif !== undefined ? String(nif || '').trim() : existing.nif,
    nis !== undefined ? String(nis || '').trim() : existing.nis,
    ai !== undefined ? String(ai || '').trim() : existing.ai,
    VALID_TIERS.has(price_tier) ? price_tier : existing.price_tier || 'retail',
    discount_percent !== undefined ? Math.min(100, Math.max(0, Number(discount_percent) || 0)) : existing.discount_percent,
    nextLimit,
    nextTerms,
    nextAvatar,
    nextThumb,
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

  if (nextLimit !== prevLimit) {
    const bal = getCustomerBalanceSummary(db, existing.id);
    appendHistoryEvent(db, 'customer', {
      entity_id: existing.id,
      event_type: 'profile_updated',
      ref_type: 'customer',
      ref_id: existing.id,
      ref_number: existing.code || '',
      amount: nextLimit,
      balance_before: bal.net_balance,
      balance_after: bal.net_balance,
      note: `تعديل سقف الدين: ${prevLimit} ← ${nextLimit} دج`,
      created_by: approver?.full_name || approver?.username || '',
    });
  }

  logAudit(db, 'customer_updated', 'customer', existing.id, approver, {
    name_changed: nextName !== existing.name,
    credit_limit_prev: prevLimit,
    credit_limit_next: nextLimit,
    avatar_updated: avatar_url !== undefined,
  });

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(existing.id);
  const [enriched] = enrichCustomers([updated]);
  enriched.client_history = safeParseJson(updated.client_history, []);
  res.json(enriched);
};

exports.remove = (req, res) => {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'الزبون غير موجود' });

  const bal = getCustomerBalanceSummary(db, row.id);
  if (Math.abs(bal.net_balance) > 0.01) {
    return res.status(400).json({
      error:
        bal.net_balance > 0
          ? `لا يمكن حذف الزبون لوجود دين غير مسدّد بقيمة ${bal.balance_due} دج`
          : `لا يمكن حذف الزبون لوجود رصيد دائن (تسبيق) بقيمة ${bal.advance_balance} دج`,
    });
  }

  db.transaction(() => {
    db.prepare('UPDATE invoices SET customer_id = NULL WHERE customer_id = ?').run(row.id);
    db.prepare('DELETE FROM customers WHERE id = ?').run(row.id);
  })();

  logAudit(db, 'customer_deleted', 'customer', row.id, req.user, { code: row.code, name: row.name });
  res.json({ success: true });
};

exports.recordPayment = (req, res) => {
  try {
    const result = recordCustomerPaymentInTx(db, req.params.id, req.body || {}, req.user);
    const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    const [enriched] = enrichCustomers([updated]);
    res.status(201).json({
      customer: enriched,
      payment: { ...result.payment, allocations: result.allocations },
      allocations: result.allocations,
      advance_amount: result.advance_amount,
    });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
};

exports.editPayment = (req, res) => {
  const authCheck = verifyManagerConfirmation(req, req.body?.manager_auth || {});
  if (!authCheck.ok) {
    return res.status(403).json({ error: authCheck.error, requiresManagerAuth: true });
  }
  try {
    const result = editPaymentInTx(db, 'customer', req.params.id, req.params.paymentId, req.body || {}, authCheck.user);
    const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    const [enriched] = enrichCustomers([updated]);
    res.json({ customer: enriched, payment: result.payment });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
};

exports.voidPayment = (req, res) => {
  const authCheck = verifyManagerConfirmation(req, req.body?.manager_auth || {});
  if (!authCheck.ok) {
    return res.status(403).json({ error: authCheck.error, requiresManagerAuth: true });
  }
  try {
    const result = voidPaymentInTx(db, 'customer', req.params.id, req.params.paymentId, req.body?.reason, authCheck.user);
    const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    const [enriched] = enrichCustomers([updated]);
    res.json({ customer: enriched, payment: result.payment });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
};

exports.recordAdjustment = (req, res) => {
  const authCheck = verifyManagerConfirmation(req, req.body?.manager_auth || {});
  if (!authCheck.ok) {
    return res.status(403).json({ error: authCheck.error, requiresManagerAuth: true });
  }
  try {
    const result = recordAdjustmentInTx(db, 'customer', req.params.id, req.body || {}, authCheck.user);
    const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
    const [enriched] = enrichCustomers([updated]);
    res.status(201).json({ customer: enriched, adjustment: result.adjustment });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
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

  const bal = getCustomerBalanceSummary(db, row.id);
  appendHistoryEvent(db, 'customer', {
    entity_id: row.id,
    event_type: 'loyalty_redeem',
    ref_type: 'loyalty',
    ref_id: row.id,
    ref_number: row.code || '',
    amount: points,
    balance_before: bal.net_balance,
    balance_after: bal.net_balance,
    note: `استبدال ${points} نقطة ولاء`,
    created_by: req.user?.full_name || req.user?.username || '',
  });

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(row.id);
  const [enriched] = enrichCustomers([updated]);
  res.json({ customer: enriched, redeemedPoints: points });
};
