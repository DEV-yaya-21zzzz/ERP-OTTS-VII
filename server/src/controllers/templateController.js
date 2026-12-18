const db = require('../db');
const { randomUUID } = require('crypto');

exports.list = (req, res) => {
  const q = (req.query.search || '').trim();
  const rows = q
    ? db
        .prepare(
          'SELECT * FROM templates WHERE name LIKE ? OR note LIKE ? ORDER BY created_at DESC LIMIT 100'
        )
        .all(`%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM templates ORDER BY created_at DESC LIMIT 200').all();
  for (const t of rows) {
    t.items = JSON.parse(t.items || '[]');
  }
  res.json(rows);
};

exports.create = (req, res) => {
  const { name, note = '', items = [], discount_mode = 'percent', discount_value = 0 } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Template name is required' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Template must contain at least one item' });
  }
  const clean = items
    .filter((i) => i.product_id && Number(i.quantity) >= 1)
    .map((i) => ({ product_id: i.product_id, quantity: Number(i.quantity) }));
  if (clean.length === 0) {
    return res.status(400).json({ error: 'Template items are invalid' });
  }
  const id = randomUUID();
  db.prepare(
    `INSERT INTO templates (id, name, note, items, discount_mode, discount_value)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    String(name).trim(),
    String(note).trim(),
    JSON.stringify(clean),
    discount_mode === 'amount' ? 'amount' : 'percent',
    Math.max(0, Number(discount_value) || 0)
  );
  res.status(201).json(db.prepare('SELECT * FROM templates WHERE id = ?').get(id));
};

exports.remove = (req, res) => {
  const result = db.prepare('DELETE FROM templates WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Template not found' });
  res.json({ success: true });
};