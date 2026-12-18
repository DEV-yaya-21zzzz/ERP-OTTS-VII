const db = require('../db');
const { randomUUID } = require('crypto');

exports.list = (req, res) => {
  const q = (req.query.search || '').trim();
  const rows = q
    ? db
        .prepare(
          'SELECT * FROM customers WHERE name LIKE ? OR phone LIKE ? ORDER BY name COLLATE NOCASE LIMIT 50'
        )
        .all(`%${q}%`, `%${q}%`)
    : db
        .prepare('SELECT * FROM customers ORDER BY name COLLATE NOCASE LIMIT 200')
        .all();
  res.json(rows);
};

exports.create = (req, res) => {
  const { name, phone = '' } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Customer name is required' });
  }
  const id = randomUUID();
  db.prepare('INSERT INTO customers (id, name, phone) VALUES (?, ?, ?)').run(
    id,
    String(name).trim(),
    String(phone).trim()
  );
  res.status(201).json(db.prepare('SELECT * FROM customers WHERE id = ?').get(id));
};