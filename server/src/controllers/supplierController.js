'use strict';

const { randomUUID } = require('crypto');
const db = require('../db');
const { roundMoney, toLocalIsoDate } = require('../utils/fiscal');

function nextPurchaseNumber() {
  const datePart = toLocalIsoDate().replace(/-/g, '');
  const prefix = `PUR-${datePart}-`;
  const row = db
    .prepare('SELECT MAX(purchase_number) AS last FROM purchases WHERE purchase_number LIKE ?')
    .get(`${prefix}%`);
  const prevSeq = row && row.last ? Number(String(row.last).slice(prefix.length)) || 0 : 0;
  return `${prefix}${String(prevSeq + 1).padStart(4, '0')}`;
}

exports.list = (req, res) => {
  const search = (req.query.search || '').trim();
  const params = [];
  let sql = `
    SELECT s.*,
      COALESCE((SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id), 0) AS purchases_count,
      COALESCE((SELECT SUM(total_amount) FROM purchases p WHERE p.supplier_id = s.id), 0) AS total_purchased,
      COALESCE((SELECT SUM(paid_amount) FROM purchases p WHERE p.supplier_id = s.id), 0) AS total_paid
    FROM suppliers s
  `;
  if (search) {
    sql += ' WHERE s.name LIKE ? OR s.phone LIKE ? OR s.rc LIKE ? OR s.nif LIKE ?';
    const q = `%${search}%`;
    params.push(q, q, q, q);
  }
  sql += ' ORDER BY s.name';

  const rows = db.prepare(sql).all(...params).map((s) => ({
    ...s,
    total_purchased: roundMoney(s.total_purchased),
    total_paid: roundMoney(s.total_paid),
    debt_balance: roundMoney((Number(s.total_purchased) || 0) - (Number(s.total_paid) || 0)),
  }));
  res.json(rows);
};

exports.get = (req, res) => {
  const sup = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
  if (!sup) return res.status(404).json({ error: 'المورد غير موجود' });

  const purchases = db
    .prepare('SELECT * FROM purchases WHERE supplier_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(sup.id);

  const totalPurchased = purchases.reduce((s, p) => s + (Number(p.total_amount) || 0), 0);
  const totalPaid = purchases.reduce((s, p) => s + (Number(p.paid_amount) || 0), 0);

  res.json({
    ...sup,
    total_purchased: roundMoney(totalPurchased),
    total_paid: roundMoney(totalPaid),
    debt_balance: roundMoney(totalPurchased - totalPaid),
    purchases,
  });
};

exports.create = (req, res) => {
  const { name, phone = '', email = '', address = '', wilaya = '', rc = '', nif = '', nis = '', ai = '', notes = '' } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'اسم المورد مطلوب' });
  }
  const id = randomUUID();
  db.prepare(
    `INSERT INTO suppliers (id, name, phone, email, address, wilaya, rc, nif, nis, ai, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    String(name).trim(),
    String(phone).trim(),
    String(email).trim(),
    String(address).trim(),
    String(wilaya).trim(),
    String(rc).trim(),
    String(nif).trim(),
    String(nis).trim(),
    String(ai).trim(),
    String(notes).trim()
  );
  res.status(201).json({ ...db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id), purchases_count: 0, total_purchased: 0, total_paid: 0, debt_balance: 0 });
};

exports.update = (req, res) => {
  const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المورد غير موجود' });

  const { name, phone, email, address, wilaya, rc, nif, nis, ai, notes } = req.body || {};
  db.prepare(
    `UPDATE suppliers SET
       name = COALESCE(?, name),
       phone = COALESCE(?, phone),
       email = COALESCE(?, email),
       address = COALESCE(?, address),
       wilaya = COALESCE(?, wilaya),
       rc = COALESCE(?, rc),
       nif = COALESCE(?, nif),
       nis = COALESCE(?, nis),
       ai = COALESCE(?, ai),
       notes = COALESCE(?, notes),
       updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    name !== undefined ? String(name).trim() : null,
    phone !== undefined ? String(phone).trim() : null,
    email !== undefined ? String(email).trim() : null,
    address !== undefined ? String(address).trim() : null,
    wilaya !== undefined ? String(wilaya).trim() : null,
    rc !== undefined ? String(rc).trim() : null,
    nif !== undefined ? String(nif).trim() : null,
    nis !== undefined ? String(nis).trim() : null,
    ai !== undefined ? String(ai).trim() : null,
    notes !== undefined ? String(notes).trim() : null,
    existing.id
  );
  res.json(db.prepare('SELECT * FROM suppliers WHERE id = ?').get(existing.id));
};

exports.remove = (req, res) => {
  const existing = db.prepare('SELECT id, name FROM suppliers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'المورد غير موجود' });
  db.prepare('UPDATE purchases SET supplier_name = COALESCE(NULLIF(supplier_name, \'\'), ?) WHERE supplier_id = ?').run(existing.name, existing.id);
  db.prepare('DELETE FROM suppliers WHERE id = ?').run(existing.id);
  res.json({ success: true });
};

exports.listPurchases = (req, res) => {
  const rows = db.prepare('SELECT * FROM purchases ORDER BY created_at DESC LIMIT 200').all();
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
    const paid = paid_amount === null || paid_amount === '' ? total : roundMoney(Math.max(0, Math.min(total, Number(paid_amount) || 0)));

    db.prepare(
      `INSERT INTO purchases (id, purchase_number, supplier_id, supplier_name, subtotal, tax_amount, total_amount, paid_amount, payment_method, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`
    ).run(
      purchaseId,
      purchaseNumber,
      supRow ? supRow.id : null,
      String(supplier_name || supRow?.name || '').trim(),
      subtotal,
      tax,
      total,
      paid,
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

  const nextPaid = roundMoney(Math.min(Number(pur.total_amount), Number(pur.paid_amount) + add));
  db.prepare('UPDATE purchases SET paid_amount = ? WHERE id = ?').run(nextPaid, pur.id);
  res.json(db.prepare('SELECT * FROM purchases WHERE id = ?').get(pur.id));
};
