'use strict';

const { randomUUID } = require('crypto');
const db = require('../db');
const { roundMoney, toLocalIsoDate } = require('../utils/fiscal');

exports.list = (req, res) => {
  const { from, to, category } = req.query;
  const where = [];
  const params = [];

  if (from) {
    where.push('expense_date >= ?');
    params.push(from);
  }
  if (to) {
    where.push('expense_date <= ?');
    params.push(to);
  }
  if (category) {
    where.push('category = ?');
    params.push(category);
  }

  let sql = 'SELECT * FROM expenses';
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += ' ORDER BY expense_date DESC, created_at DESC LIMIT 500';

  const items = db.prepare(sql).all(...params);
  const total = roundMoney(items.reduce((s, e) => s + (Number(e.amount) || 0), 0));
  res.json({ items, total });
};

exports.create = (req, res) => {
  const { category = 'أخرى', title, amount, payment_method = 'cash', expense_date, notes = '' } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'وصف المصروف مطلوب' });
  }
  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'قيمة المصروف يجب أن تكون أكبر من 0' });
  }

  const id = randomUUID();
  const dateVal = expense_date ? String(expense_date).slice(0, 10) : toLocalIsoDate();
  db.prepare(
    `INSERT INTO expenses (id, category, title, amount, payment_method, expense_date, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`
  ).run(
    id,
    String(category || 'أخرى').trim(),
    String(title).trim(),
    roundMoney(numAmount),
    String(payment_method || 'cash'),
    dateVal,
    String(notes || '').trim()
  );

  res.status(201).json(db.prepare('SELECT * FROM expenses WHERE id = ?').get(id));
};

exports.remove = (req, res) => {
  const resDel = db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
  if (resDel.changes === 0) return res.status(404).json({ error: 'المصروف غير موجود' });
  res.json({ success: true });
};
