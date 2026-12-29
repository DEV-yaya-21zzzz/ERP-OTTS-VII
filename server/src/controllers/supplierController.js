'use strict';

const { randomUUID } = require('crypto');
const db = require('../db');
const { roundMoney, toLocalIsoDate } = require('../utils/fiscal');
const { verifyManagerConfirmation } = require('../middleware/auth');
const {
  MAX_THUMB_CHARS,
  appendHistoryEvent,
  editPaymentInTx,
  getSupplierBalanceSummary,
  logAudit,
  nextEntityCode,
  recomputeSupplierAllocations,
  recordAdjustmentInTx,
  recordSupplierPaymentInTx,
  sanitizeAvatarDataUrl,
  voidPaymentInTx,
} = require('../utils/ledger');

function safeParseJson(raw, fallback) {
  try {
    return JSON.parse(raw || '');
  } catch {
    return fallback;
  }
}

function nextPurchaseNumber() {
  const datePart = toLocalIsoDate().replace(/-/g, '');
  const prefix = `PUR-${datePart}-`;
  const row = db
    .prepare('SELECT MAX(purchase_number) AS last FROM purchases WHERE purchase_number LIKE ?')
    .get(`${prefix}%`);
  const prevSeq = row && row.last ? Number(String(row.last).slice(prefix.length)) || 0 : 0;
  return `${prefix}${String(prevSeq + 1).padStart(4, '0')}`;
}

const LIST_COLUMNS = `
  id, code, name, phone, phone2, email, contact_person, address, wilaya, commune,
  bank_account, rc, nif, nis, ai, credit_limit, payment_terms_days, avatar_thumb,
  CASE WHEN avatar_url <> '' OR avatar_thumb <> '' THEN 1 ELSE 0 END AS has_avatar,
  notes, created_at, updated_at
`;

function enrichSuppliers(rows) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');

  const purAgg = db
    .prepare(
      `SELECT supplier_id,
              COUNT(*) AS purchases_count,
              COALESCE(SUM(total_amount), 0) AS total_purchased,
              COALESCE(SUM(initial_paid_amount), 0) AS total_initial_paid,
              COALESCE(SUM(MAX(0, total_amount - initial_paid_amount)), 0) AS credit_purchased,
              MAX(created_at) AS last_purchase_at
       FROM purchases
       WHERE supplier_id IN (${ph})
       GROUP BY supplier_id`
    )
    .all(...ids);

  const payAgg = db
    .prepare(
      `SELECT supplier_id,
              COALESCE(SUM(amount), 0) AS total_settlements,
              MAX(created_at) AS last_payment_at
       FROM supplier_payments
       WHERE supplier_id IN (${ph}) AND status = 'active'
       GROUP BY supplier_id`
    )
    .all(...ids);

  const adjAgg = db
    .prepare(
      `SELECT entity_id AS supplier_id,
              COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount ELSE 0 END), 0) AS adj_debit,
              COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE 0 END), 0) AS adj_credit
       FROM ledger_adjustments
       WHERE entity_type = 'supplier' AND entity_id IN (${ph}) AND status = 'active'
       GROUP BY entity_id`
    )
    .all(...ids);

  const purMap = new Map(purAgg.map((r) => [r.supplier_id, r]));
  const payMap = new Map(payAgg.map((r) => [r.supplier_id, r]));
  const adjMap = new Map(adjAgg.map((r) => [r.supplier_id, r]));

  return rows.map((s) => {
    const p = purMap.get(s.id);
    const pay = payMap.get(s.id);
    const adj = adjMap.get(s.id);
    const totalPurchased = roundMoney(p?.total_purchased || 0);
    const totalInitialPaid = roundMoney(p?.total_initial_paid || 0);
    const creditPurchased = roundMoney(p?.credit_purchased || 0);
    const totalSettlements = roundMoney(pay?.total_settlements || 0);
    const adjDebit = roundMoney(adj?.adj_debit || 0);
    const adjCredit = roundMoney(adj?.adj_credit || 0);
    const totalPaid = roundMoney(totalInitialPaid + totalSettlements);
    const netBalance = roundMoney(creditPurchased + adjDebit - totalSettlements - adjCredit);
    const debtBalance = netBalance > 0 ? netBalance : 0;
    const advanceBalance = netBalance < 0 ? roundMoney(Math.abs(netBalance)) : 0;

    return {
      ...s,
      has_avatar: Boolean(s.has_avatar || s.avatar_thumb || s.avatar_url),
      credit_limit: Number(s.credit_limit) || 0,
      payment_terms_days: Number(s.payment_terms_days) || 0,
      purchases_count: Number(p?.purchases_count) || 0,
      total_purchased: totalPurchased,
      total_paid: totalPaid,
      total_settlements: totalSettlements,
      credit_purchased: creditPurchased,
      adj_debit: adjDebit,
      adj_credit: adjCredit,
      net_balance: netBalance,
      debt_balance: debtBalance,
      advance_balance: advanceBalance,
      last_purchase_at: p?.last_purchase_at || null,
      last_payment_at: pay?.last_payment_at || null,
    };
  });
}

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
    where.push('(name LIKE ? OR code LIKE ? OR phone LIKE ? OR phone2 LIKE ? OR rc LIKE ? OR nif LIKE ? OR wilaya LIKE ? OR contact_person LIKE ?)');
    params.push(like, like, like, like, like, like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = db
    .prepare(`SELECT ${LIST_COLUMNS} FROM suppliers ${whereSql} ORDER BY name COLLATE NOCASE LIMIT 5000`)
    .all(...params);

  let enriched = enrichSuppliers(rows);

  const summary = enriched.reduce(
    (acc, s) => {
      acc.totalCount += 1;
      acc.totalPurchased = roundMoney(acc.totalPurchased + s.total_purchased);
      acc.totalDebt = roundMoney(acc.totalDebt + s.debt_balance);
      acc.totalAdvance = roundMoney(acc.totalAdvance + s.advance_balance);
      if (s.debt_balance > 0) acc.debtCount += 1;
      if (s.advance_balance > 0) acc.advanceCount += 1;
      return acc;
    },
    { totalCount: 0, debtCount: 0, advanceCount: 0, totalPurchased: 0, totalDebt: 0, totalAdvance: 0 }
  );

  if (hasDebt) enriched = enriched.filter((s) => s.debt_balance > 0);
  if (hasAdvance) enriched = enriched.filter((s) => s.advance_balance > 0);

  if (!paginated) return res.json(enriched.slice(0, limit));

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
  const sup = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
  if (!sup) return res.status(404).json({ error: 'المورد غير موجود' });

  recomputeSupplierAllocations(db, sup.id);
  const [enriched] = enrichSuppliers([sup]);
  enriched.supplier_history = safeParseJson(sup.supplier_history, []);

  const purchasesTotal = db.prepare('SELECT COUNT(*) AS c FROM purchases WHERE supplier_id = ?').get(sup.id).c;
  const purchases = db
    .prepare('SELECT * FROM purchases WHERE supplier_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50')
    .all(sup.id)
    .map((p) => ({
      ...p,
      remaining: roundMoney(Math.max(0, (Number(p.total_amount) || 0) - (Number(p.paid_amount) || 0))),
    }));

  const openPurchases = db
    .prepare(
      `SELECT id, purchase_number, total_amount, initial_paid_amount, paid_amount, created_at
       FROM purchases
       WHERE supplier_id = ? AND total_amount > paid_amount + 0.009
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(sup.id)
    .map((p) => ({
      ...p,
      remaining: roundMoney(Math.max(0, Number(p.total_amount) - Number(p.paid_amount || 0))),
    }));

  const payments = db
    .prepare('SELECT * FROM supplier_payments WHERE supplier_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100')
    .all(sup.id)
    .map((p) => ({ ...p, allocations: safeParseJson(p.allocations_json, []) }));

  const historyTotal = db.prepare('SELECT COUNT(*) AS c FROM supplier_history WHERE supplier_id = ?').get(sup.id).c;
  const history = db
    .prepare('SELECT * FROM supplier_history WHERE supplier_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50')
    .all(sup.id)
    .map((h) => ({ ...h, meta: safeParseJson(h.meta_json, {}) }));

  res.json({
    ...enriched,
    supplier: enriched,
    purchases,
    purchasesTotal,
    openPurchases,
    payments,
    history,
    historyTotal,
  });
};

exports.history = (req, res) => {
  const sup = db.prepare('SELECT id FROM suppliers WHERE id = ?').get(req.params.id);
  if (!sup) return res.status(404).json({ error: 'المورد غير موجود' });

  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const limit = Math.min(200, Math.max(1, Math.floor(Number(req.query.limit) || 30)));
  const offset = (page - 1) * limit;
  const eventType = (req.query.type || '').trim();
  const from = (req.query.from || '').trim();
  const to = (req.query.to || '').trim();
  const search = (req.query.search || '').trim();

  const where = ['supplier_id = ?'];
  const params = [sup.id];
  if (eventType) {
    if (eventType === 'purchases') where.push("event_type LIKE 'purchase_%'");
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
  const total = db.prepare(`SELECT COUNT(*) AS c FROM supplier_history ${whereSql}`).get(...params).c;
  const items = db
    .prepare(
      `SELECT * FROM supplier_history ${whereSql}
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
    summary: getSupplierBalanceSummary(db, sup.id),
  });
};

exports.create = (req, res) => {
  const {
    name,
    phone = '',
    phone2 = '',
    email = '',
    contact_person = '',
    address = '',
    wilaya = '',
    commune = '',
    bank_account = '',
    rc = '',
    nif = '',
    nis = '',
    ai = '',
    credit_limit = 0,
    payment_terms_days = 0,
    avatar_url = '',
    avatar_thumb = '',
    notes = '',
  } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'اسم المورد مطلوب' });
  }

  let cleanAvatar = '';
  let cleanThumb = '';
  try {
    cleanAvatar = sanitizeAvatarDataUrl(avatar_url);
    cleanThumb = sanitizeAvatarDataUrl(avatar_thumb || cleanAvatar, MAX_THUMB_CHARS);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const id = randomUUID();
  const code = nextEntityCode(db, 'supplier');
  const cleanLimit = roundMoney(Math.max(0, Number(credit_limit) || 0));
  const cleanTerms = Math.max(0, Math.min(365, Math.round(Number(payment_terms_days) || 0)));

  db.prepare(
    `INSERT INTO suppliers (
       id, code, name, phone, phone2, email, contact_person, address, wilaya, commune,
       bank_account, rc, nif, nis, ai, credit_limit, payment_terms_days,
       avatar_url, avatar_thumb, notes
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    code,
    String(name).trim(),
    String(phone || '').trim(),
    String(phone2 || '').trim(),
    String(email || '').trim(),
    String(contact_person || '').trim(),
    String(address || '').trim(),
    String(wilaya || '').trim(),
    String(commune || '').trim(),
    String(bank_account || '').trim(),
    String(rc || '').trim(),
    String(nif || '').trim(),
    String(nis || '').trim(),
    String(ai || '').trim(),
    cleanLimit,
    cleanTerms,
    cleanAvatar,
    cleanThumb,
    String(notes || '').trim()
  );

  logAudit(db, 'supplier_created', 'supplier', id, req.user, { code, name: String(name).trim() });
  const created = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
  const [enriched] = enrichSuppliers([created]);
  res.status(201).json(enriched);
};

exports.update = (req, res) => {
  const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المورد غير موجود' });

  const {
    name,
    phone,
    phone2,
    email,
    contact_person,
    address,
    wilaya,
    commune,
    bank_account,
    rc,
    nif,
    nis,
    ai,
    credit_limit,
    payment_terms_days,
    avatar_url,
    avatar_thumb,
    notes,
    manager_auth,
  } = req.body || {};

  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({ error: 'اسم المورد مطلوب' });
  }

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
    `UPDATE suppliers SET
       name = ?,
       phone = ?,
       phone2 = ?,
       email = ?,
       contact_person = ?,
       address = ?,
       wilaya = ?,
       commune = ?,
       bank_account = ?,
       rc = ?,
       nif = ?,
       nis = ?,
       ai = ?,
       credit_limit = ?,
       payment_terms_days = ?,
       avatar_url = ?,
       avatar_thumb = ?,
       notes = ?,
       updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    name !== undefined ? String(name).trim() : existing.name,
    phone !== undefined ? String(phone || '').trim() : existing.phone || '',
    phone2 !== undefined ? String(phone2 || '').trim() : existing.phone2 || '',
    email !== undefined ? String(email || '').trim() : existing.email || '',
    contact_person !== undefined ? String(contact_person || '').trim() : existing.contact_person || '',
    address !== undefined ? String(address || '').trim() : existing.address || '',
    wilaya !== undefined ? String(wilaya || '').trim() : existing.wilaya || '',
    commune !== undefined ? String(commune || '').trim() : existing.commune || '',
    bank_account !== undefined ? String(bank_account || '').trim() : existing.bank_account || '',
    rc !== undefined ? String(rc || '').trim() : existing.rc || '',
    nif !== undefined ? String(nif || '').trim() : existing.nif || '',
    nis !== undefined ? String(nis || '').trim() : existing.nis || '',
    ai !== undefined ? String(ai || '').trim() : existing.ai || '',
    nextLimit,
    nextTerms,
    nextAvatar,
    nextThumb,
    notes !== undefined ? String(notes || '').trim() : existing.notes || '',
    existing.id
  );

  if (nextLimit !== prevLimit) {
    const bal = getSupplierBalanceSummary(db, existing.id);
    appendHistoryEvent(db, 'supplier', {
      entity_id: existing.id,
      event_type: 'profile_updated',
      ref_type: 'supplier',
      ref_id: existing.id,
      ref_number: existing.code || '',
      amount: nextLimit,
      balance_before: bal.net_balance,
      balance_after: bal.net_balance,
      note: `تعديل سقف التعامل/الدين: ${prevLimit} ← ${nextLimit} دج`,
      created_by: approver?.full_name || approver?.username || '',
    });
  }

  logAudit(db, 'supplier_updated', 'supplier', existing.id, approver, {
    credit_limit_prev: prevLimit,
    credit_limit_next: nextLimit,
    avatar_updated: avatar_url !== undefined,
  });

  const updated = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(existing.id);
  const [enriched] = enrichSuppliers([updated]);
  enriched.supplier_history = safeParseJson(updated.supplier_history, []);
  res.json(enriched);
};

exports.remove = (req, res) => {
  const existing = db.prepare('SELECT id, code, name FROM suppliers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المورد غير موجود' });

  const bal = getSupplierBalanceSummary(db, existing.id);
  if (Math.abs(bal.net_balance) > 0.01) {
    return res.status(400).json({
      error:
        bal.net_balance > 0
          ? `لا يمكن حذف المورد لوجود دين مستحق بقيمة ${bal.debt_balance} دج`
          : `لا يمكن حذف المورد لوجود رصيد تسبيق لنا بقيمة ${bal.advance_balance} دج`,
    });
  }

  db.transaction(() => {
    db.prepare("UPDATE purchases SET supplier_name = COALESCE(NULLIF(supplier_name, ''), ?) WHERE supplier_id = ?").run(existing.name, existing.id);
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(existing.id);
  })();

  logAudit(db, 'supplier_deleted', 'supplier', existing.id, req.user, { code: existing.code, name: existing.name });
  res.json({ success: true });
};

exports.listPurchases = (req, res) => {
  const rows = db.prepare('SELECT * FROM purchases ORDER BY created_at DESC, rowid DESC LIMIT 200').all();
  res.json(rows);
};

function createPurchaseInTx(payload = {}, actorUser = null) {
  const {
    supplier_id = null,
    supplier_name = '',
    items = [],
    tax_amount = 0,
    paid_amount = null,
    payment_method = 'cash',
    notes = '',
  } = payload || {};

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('أضف منتجاً واحداً على الأقل لفاتورة الشراء');
  }

  const supRow = supplier_id ? db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplier_id) : null;
  if (supplier_id && !supRow) throw new Error('المورد غير موجود');

  const exec = () => {
    const beforeBal = supRow ? getSupplierBalanceSummary(db, supRow.id) : null;

    const getProd = db.prepare('SELECT * FROM products WHERE id = ?');
    const incStock = db.prepare(
      `UPDATE products
       SET stock_quantity = stock_quantity + ?,
           buy_price = ?,
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    );
    const insMov = db.prepare(
      `INSERT INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, user_id, user_name, created_at)
       VALUES (?, ?, ?, ?, ?, 'purchase', ?, ?, ?, ?, datetime('now', 'localtime'))`
    );

    const purchaseId = randomUUID();
    const purchaseNumber = nextPurchaseNumber();
    let subtotal = 0;
    const preparedItems = [];

    for (const raw of items) {
      const qty = Number(raw.quantity) || 0;
      const unitCost = Number(raw.unit_cost) || 0;
      if (qty <= 0 || unitCost < 0) throw new Error('كمية أو تكلفة غير صالحة');
      const prod = getProd.get(raw.product_id);
      if (!prod) throw new Error('أحد المنتجات المحددة غير موجود');
      if (prod.is_service) throw new Error(`لا يمكن توريد مخزون لخدمة "${prod.name}"`);

      subtotal = roundMoney(subtotal + unitCost * qty);
      const prevQty = Number(prod.stock_quantity) || 0;
      const newQty = roundMoney(prevQty + qty);

      incStock.run(qty, unitCost > 0 ? unitCost : prod.buy_price, prod.id);
      insMov.run(
        randomUUID(),
        prod.id,
        qty,
        prevQty,
        newQty,
        purchaseNumber,
        `توريد من ${supRow?.name || supplier_name || 'مورد'}`,
        actorUser?.id || '',
        actorUser?.full_name || actorUser?.username || ''
      );

      preparedItems.push({
        id: randomUUID(),
        product_id: prod.id,
        product_name: prod.name,
        quantity: qty,
        unit_cost: unitCost,
      });
    }

    const tax = roundMoney(Math.max(0, Number(tax_amount) || 0));
    const total = roundMoney(subtotal + tax);
    const initialPaid = paid_amount === null || paid_amount === '' ? total : roundMoney(Math.max(0, Math.min(total, Number(paid_amount) || 0)));
    const debtAdded = roundMoney(Math.max(0, total - initialPaid));

    db.prepare(
      `INSERT INTO purchases (
         id, purchase_number, supplier_id, supplier_name, subtotal, tax_amount,
         total_amount, initial_paid_amount, paid_amount, payment_method, notes, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`
    ).run(
      purchaseId,
      purchaseNumber,
      supRow ? supRow.id : null,
      String(supplier_name || supRow?.name || '').trim(),
      subtotal,
      tax,
      total,
      initialPaid,
      initialPaid,
      String(payment_method || 'cash'),
      String(notes || '').trim()
    );

    const insItem = db.prepare(
      `INSERT INTO purchase_items (id, purchase_id, product_id, product_name, quantity, unit_cost)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const pi of preparedItems) {
      insItem.run(pi.id, purchaseId, pi.product_id, pi.product_name, pi.quantity, pi.unit_cost);
    }

    if (supRow) {
      recomputeSupplierAllocations(db, supRow.id);
      const afterBal = getSupplierBalanceSummary(db, supRow.id);
      appendHistoryEvent(db, 'supplier', {
        entity_id: supRow.id,
        event_type: debtAdded > 0 ? 'purchase_credit' : 'purchase_cash',
        ref_type: 'purchase',
        ref_id: purchaseId,
        ref_number: purchaseNumber,
        amount: total,
        debit: debtAdded,
        credit: 0,
        balance_before: beforeBal.net_balance,
        balance_after: afterBal.net_balance,
        payment_method: String(payment_method || 'cash'),
        note: String(notes || '').trim() || (debtAdded > 0 ? `توريد بضاعة (مدفوع عند الاستلام: ${initialPaid})` : 'توريد بضاعة مدفوعة بالكامل'),
        created_by: actorUser?.full_name || actorUser?.username || '',
      });
    }

    return db.prepare('SELECT * FROM purchases WHERE id = ?').get(purchaseId);
  };

  return db.inTransaction ? exec() : db.transaction(exec)();
}

exports.createPurchaseInTx = createPurchaseInTx;

exports.createPurchase = (req, res) => {
  try {
    res.status(201).json(createPurchaseInTx(req.body || {}, req.user || null));
  } catch (err) {
    res.status(err.message === 'المورد غير موجود' ? 404 : 400).json({ error: err.message });
  }
};

exports.settlePurchase = (req, res) => {
  const pur = db.prepare('SELECT * FROM purchases WHERE id = ?').get(req.params.id);
  if (!pur) return res.status(404).json({ error: 'فاتورة الشراء غير موجودة' });

  const add = roundMoney(Number(req.body?.amount) || 0);
  if (add <= 0) return res.status(400).json({ error: 'مبلغ التسوية يجب أن يكون أكبر من 0' });

  // Route through supplier_payments when supplier is linked so history & receipt stay complete
  if (pur.supplier_id) {
    try {
      const result = recordSupplierPaymentInTx(
        db,
        pur.supplier_id,
        {
          amount: add,
          purchase_id: pur.id,
          payment_method: req.body?.payment_method || 'cash',
          note: req.body?.note || `تسوية فاتورة ${pur.purchase_number}`,
        },
        req.user
      );
      return res.json({
        ...db.prepare('SELECT * FROM purchases WHERE id = ?').get(pur.id),
        payment: result.payment,
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }

  const nextPaid = roundMoney(Math.min(Number(pur.total_amount), Number(pur.paid_amount) + add));
  db.prepare('UPDATE purchases SET paid_amount = ?, initial_paid_amount = ? WHERE id = ?').run(nextPaid, nextPaid, pur.id);
  res.json(db.prepare('SELECT * FROM purchases WHERE id = ?').get(pur.id));
};

exports.recordPayment = (req, res) => {
  try {
    const result = recordSupplierPaymentInTx(db, req.params.id, req.body || {}, req.user);
    const updated = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    const [enriched] = enrichSuppliers([updated]);
    res.status(201).json({
      supplier: enriched,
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
    const result = editPaymentInTx(db, 'supplier', req.params.id, req.params.paymentId, req.body || {}, authCheck.user);
    const updated = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    const [enriched] = enrichSuppliers([updated]);
    res.json({ supplier: enriched, payment: result.payment });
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
    const result = voidPaymentInTx(db, 'supplier', req.params.id, req.params.paymentId, req.body?.reason, authCheck.user);
    const updated = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    const [enriched] = enrichSuppliers([updated]);
    res.json({ supplier: enriched, payment: result.payment });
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
    const result = recordAdjustmentInTx(db, 'supplier', req.params.id, req.body || {}, authCheck.user);
    const updated = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
    const [enriched] = enrichSuppliers([updated]);
    res.status(201).json({ supplier: enriched, adjustment: result.adjustment });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
};
