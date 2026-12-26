'use strict';

const { randomUUID } = require('crypto');
const db = require('../db');
const { roundMoney } = require('../utils/fiscal');

function computeShiftMetrics(shift) {
  if (!shift) return null;

  const endAt = shift.closed_at || '9999-12-31 23:59:59';

  const invRows = db
    .prepare(
      `SELECT doc_type, payment_method, total_sell_amount, tax_amount, timbre_amount, delivery_fee, credit_amount
       FROM invoices
       WHERE shift_id = ? OR (shift_id IS NULL AND created_at >= ? AND created_at <= ?)`
    )
    .all(shift.id, shift.opened_at, endAt);

  let cashSales = 0;
  let cashReturns = 0;
  let cardTotal = 0;
  let baridimobTotal = 0;
  let chequeTotal = 0;
  let creditTotal = 0;
  let invoiceCount = invRows.length;

  for (const inv of invRows) {
    const gross = roundMoney(
      (Number(inv.total_sell_amount) || 0) +
        (Number(inv.tax_amount) || 0) +
        (Number(inv.timbre_amount) || 0) +
        (Number(inv.delivery_fee) || 0)
    );
    const creditPart = Number(inv.credit_amount) || 0;
    const paidPart = roundMoney(gross - creditPart);

    if (inv.doc_type === 'return') {
      if (inv.payment_method === 'cash') cashReturns = roundMoney(cashReturns + Math.abs(paidPart));
    } else {
      if (inv.payment_method === 'cash') cashSales = roundMoney(cashSales + paidPart);
      else if (inv.payment_method === 'card') cardTotal = roundMoney(cardTotal + paidPart);
      else if (inv.payment_method === 'baridimob') baridimobTotal = roundMoney(baridimobTotal + paidPart);
      else if (inv.payment_method === 'cheque') chequeTotal = roundMoney(chequeTotal + paidPart);
    }
    creditTotal = roundMoney(creditTotal + creditPart);
  }

  const debtCash = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM customer_payments
       WHERE payment_method = 'cash'
         AND status = 'active'
         AND affects_shift = 1
         AND (shift_id = ? OR (shift_id IS NULL AND created_at >= ? AND created_at <= ?))`
    )
    .get(shift.id, shift.opened_at, endAt).total;

  const movements = db
    .prepare('SELECT * FROM cash_movements WHERE shift_id = ? ORDER BY created_at DESC')
    .all(shift.id);

  let cashIn = 0;
  let cashOut = 0;
  for (const m of movements) {
    if (m.type === 'in') cashIn = roundMoney(cashIn + (Number(m.amount) || 0));
    else cashOut = roundMoney(cashOut + (Number(m.amount) || 0));
  }

  const openingFloat = Number(shift.opening_float) || 0;
  const expectedDrawer = roundMoney(
    openingFloat + cashSales + Number(debtCash || 0) + cashIn - cashReturns - cashOut
  );

  return {
    ...shift,
    summary: {
      invoiceCount,
      openingFloat,
      cashSales,
      cashReturns,
      debtCash: roundMoney(debtCash || 0),
      cashIn,
      cashOut,
      cardTotal,
      baridimobTotal,
      chequeTotal,
      creditTotal,
      expectedDrawer,
    },
    movements,
  };
}

exports.current = (req, res) => {
  try {
    const active = db
      .prepare("SELECT * FROM pos_shifts WHERE status = 'open' ORDER BY opened_at DESC LIMIT 1")
      .get();
    res.json({ shift: computeShiftMetrics(active) });
  } catch (err) {
    console.error('Get current shift error:', err);
    res.status(500).json({ error: 'تعذر جلب حالة الوردية' });
  }
};

exports.list = (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM pos_shifts ORDER BY opened_at DESC LIMIT 30').all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'تعذر جلب سجل الورديات' });
  }
};

exports.open = (req, res) => {
  const existing = db.prepare("SELECT id FROM pos_shifts WHERE status = 'open' LIMIT 1").get();
  if (existing) {
    return res.status(400).json({ error: 'توجد وردية صندوق مفتوحة بالفعل' });
  }

  const openingFloat = Number(req.body?.opening_float ?? 0);
  if (!Number.isFinite(openingFloat) || openingFloat < 0) {
    return res.status(400).json({ error: 'الرصيد الافتتاحي يجب أن يكون رقماً غير سالب' });
  }

  const id = randomUUID();
  const notes = String(req.body?.notes || '').trim();
  db.prepare(
    `INSERT INTO pos_shifts (id, opening_float, status, notes, opened_at)
     VALUES (?, ?, 'open', ?, datetime('now', 'localtime'))`
  ).run(id, roundMoney(openingFloat), notes);

  const created = db.prepare('SELECT * FROM pos_shifts WHERE id = ?').get(id);
  res.status(201).json({ shift: computeShiftMetrics(created) });
};

exports.addMovement = (req, res) => {
  const shift = db.prepare('SELECT * FROM pos_shifts WHERE id = ?').get(req.params.id);
  if (!shift) return res.status(404).json({ error: 'الوردية غير موجودة' });
  if (shift.status !== 'open') {
    return res.status(400).json({ error: 'لا يمكن تعديل وردية مغلقة' });
  }

  const type = req.body?.type === 'out' ? 'out' : req.body?.type === 'in' ? 'in' : null;
  if (!type) return res.status(400).json({ error: 'نوع الحركة غير صالح (إيداع أو سحب)' });

  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'المبلغ يجب أن يكون أكبر من 0' });
  }

  const reason = String(req.body?.reason || '').trim();
  if (!reason) {
    return res.status(400).json({ error: 'يرجى توضيح سبب حركة الصندوق' });
  }

  const id = randomUUID();
  db.prepare(
    `INSERT INTO cash_movements (id, shift_id, type, amount, reason, created_at)
     VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))`
  ).run(id, shift.id, type, roundMoney(amount), reason);

  const refreshed = db.prepare('SELECT * FROM pos_shifts WHERE id = ?').get(shift.id);
  res.status(201).json({ shift: computeShiftMetrics(refreshed) });
};

exports.close = (req, res) => {
  const shift = db.prepare('SELECT * FROM pos_shifts WHERE id = ?').get(req.params.id);
  if (!shift) return res.status(404).json({ error: 'الوردية غير موجودة' });
  if (shift.status !== 'open') {
    return res.status(400).json({ error: 'تم إقفال هذه الوردية مسبقاً' });
  }

  const counted = Number(req.body?.closing_counted ?? 0);
  if (!Number.isFinite(counted) || counted < 0) {
    return res.status(400).json({ error: 'المبلغ المعدود الفعلي غير صالح' });
  }

  const metrics = computeShiftMetrics(shift);
  const expected = metrics.summary.expectedDrawer;
  const countedRounded = roundMoney(counted);
  const variance = roundMoney(countedRounded - expected);
  const extraNote = String(req.body?.notes || '').trim();
  const mergedNotes = [shift.notes, extraNote].filter(Boolean).join(' · ');

  db.prepare(
    `UPDATE pos_shifts
     SET status = 'closed', closing_expected = ?, closing_counted = ?, variance = ?, notes = ?, closed_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(expected, countedRounded, variance, mergedNotes, shift.id);

  const closed = db.prepare('SELECT * FROM pos_shifts WHERE id = ?').get(shift.id);
  res.json({ shift: computeShiftMetrics(closed) });
};
