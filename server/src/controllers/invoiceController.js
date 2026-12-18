const db = require('../db');
const { randomUUID } = require('crypto');

function getInvoiceConfig() {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    const cfg = row ? JSON.parse(row.config_json || '{}') : {};
    const rawPrefix = String(cfg.invoicePrefix || 'INV').trim().replace(/[^A-Za-z0-9_-]/g, '');
    const prefix = rawPrefix.slice(0, 10) || 'INV';
    const taxRate = Number(cfg.taxRate);
    return {
      prefix,
      taxRate: Number.isFinite(taxRate) && taxRate >= 0 && taxRate <= 100 ? taxRate : 0,
    };
  } catch {
    return { prefix: 'INV', taxRate: 0 };
  }
}

function nextInvoiceNumber() {
  const { prefix: code } = getInvoiceConfig();
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const prefix = `${code}-${today}-`;
  const row = db
    .prepare(`SELECT invoice_number FROM invoices WHERE invoice_number LIKE ? ORDER BY invoice_number DESC LIMIT 1`)
    .get(`${prefix}%`);
  const seq = row ? Number(row.invoice_number.split('-').pop()) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

const PAYMENT_METHODS = ['cash', 'card', 'baridimob', 'cheque'];

function paymentLabel(method) {
  return { cash: 'Cash', card: 'Bank Card', baridimob: 'BaridiMob', cheque: 'Cheque' }[method] || method;
}

exports.create = (req, res) => {
  const {
    items = [],
    customer_id = null,
    customer_name = null,
    customer_phone = null,
    shipping_address = null,
    delivery_company = null,
    tracking_number = null,
    delivery_fee = null,
    payment_method = 'cash',
    discount = 0,
    tax_rate = null,
    amount_received = null,
    change_due = null,
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'يجب أن تحتوي الفاتورة على منتج واحد على الأقل' });
  }
  if (!PAYMENT_METHODS.includes(payment_method)) {
    return res.status(400).json({ error: 'طريقة الدفع غير صالحة' });
  }

  const run = db.transaction(() => {
    let totalSell = 0;
    let totalBuy = 0;
    const invoiceItems = [];

    const getProduct = db.prepare('SELECT * FROM products WHERE id = ?');
    const getRelations = db.prepare(
      `SELECT * FROM product_relations WHERE parent_product_id = ? AND relation_type = 'bundle_item'`
    );
    const decrementStock = db.prepare(
      'UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?'
    );

    for (const item of items) {
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 100000) {
        throw new Error('كمية المنتج يجب أن تكون عدداً صحيحاً موجباً');
      }

      const product = getProduct.get(item.product_id);
      if (!product) throw new Error(`المنتج غير موجود (${item.product_id})`);
      if (product.is_frozen) throw new Error(`المنتج "${product.name}" مجمد ولا يمكن بيعه`);

      let unitBuy = Number(product.buy_price);
      let unitSell = Number(product.sell_price);
      const lineSell = unitSell * qty;

      if (product.is_service) {
        totalBuy += unitBuy * qty;
      } else if (product.is_bundle) {
        const relations = getRelations.all(product.id);
        if (relations.length === 0) {
          throw new Error(`الحزمة "${product.name}" لا تحتوي على منتجات مكونة`);
        }
        unitBuy = 0;
        for (const rel of relations) {
          const child = getProduct.get(rel.child_product_id);
          if (!child) throw new Error(`مكون غير موجود في الحزمة "${product.name}"`);
          const needed = Number(rel.quantity) * qty;
          unitBuy += Number(child.buy_price) * Number(rel.quantity);
          if (!child.is_service) {
            const dec = decrementStock.run(needed, child.id, needed);
            if (dec.changes === 0) {
              throw new Error(
                `الكمية المتوفرة غير كافية للمكون "${child.name}" ضمن الحزمة "${product.name}"`
              );
            }
          }
        }
      } else {
        const dec = decrementStock.run(qty, product.id, qty);
        if (dec.changes === 0) {
          throw new Error(
            `الكمية المتوفرة غير كافية للمنتج "${product.name}" (المتاح: ${product.stock_quantity})`
          );
        }
      }

      totalSell += lineSell;
      totalBuy += unitBuy * qty;

      invoiceItems.push({
        id: randomUUID(),
        product_id: product.id,
        quantity: qty,
        unit_sell_price: unitSell,
        unit_buy_price: unitBuy,
      });
    }

    const rawFee = delivery_fee === null || delivery_fee === '' ? null : Number(delivery_fee);
    if (rawFee !== null && (!Number.isFinite(rawFee) || rawFee < 0)) {
      throw new Error('تكلفة التوصيل غير صالحة');
    }
    const fee = rawFee;

    const rawDiscount = Number(discount);
    if (discount !== undefined && discount !== null && (!Number.isFinite(rawDiscount) || rawDiscount < 0)) {
      throw new Error('قيمة التخفيض غير صالحة');
    }
    const discountAmount = Math.min(Math.max(rawDiscount || 0, 0), totalSell);
    totalSell = Math.round((totalSell - discountAmount) * 100) / 100;

    const cfgTax = getInvoiceConfig().taxRate;
    const rawTaxRate = tax_rate === null || tax_rate === undefined || tax_rate === '' ? cfgTax : Number(tax_rate);
    if (!Number.isFinite(rawTaxRate) || rawTaxRate < 0 || rawTaxRate > 100) {
      throw new Error('نسبة الضريبة غير صالحة');
    }
    const taxRate = Math.round(rawTaxRate * 100) / 100;
    const taxAmount = Math.round(totalSell * (taxRate / 100) * 100) / 100;
    const grandTotal = totalSell + taxAmount + (fee || 0);

    let received = null;
    let change = null;
    if (payment_method === 'cash') {
      const parsedReceived = amount_received === null || amount_received === '' ? null : Number(amount_received);
      if (parsedReceived !== null && (!Number.isFinite(parsedReceived) || parsedReceived < 0)) {
        throw new Error('المبلغ المستلم غير صالح');
      }
      received = parsedReceived;
      if (received !== null && received < grandTotal) {
        throw new Error('المبلغ المستلم يجب أن يغطي الإجمالي المستحق');
      }
      if (received === null) received = grandTotal;
      change = Math.round((received - grandTotal) * 100) / 100;
    }

    const invoiceId = randomUUID();
    const invoiceNumber = nextInvoiceNumber();

    db.prepare(
      `INSERT INTO invoices (id, invoice_number, total_sell_amount, total_buy_amount,
         customer_id, customer_name, customer_phone, shipping_address, delivery_company, tracking_number,
         delivery_fee, payment_method, discount_amount, tax_rate, tax_amount, amount_received, change_due)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      invoiceId,
      invoiceNumber,
      totalSell,
      totalBuy,
      customer_id ? String(customer_id).trim() : null,
      customer_name ? String(customer_name).trim() : null,
      customer_phone ? String(customer_phone).trim() : null,
      shipping_address ? String(shipping_address).trim() : null,
      delivery_company ? String(delivery_company).trim() : null,
      tracking_number ? String(tracking_number).trim() : null,
      fee,
      payment_method,
      discountAmount,
      taxRate,
      taxAmount,
      received,
      change
    );

    const insertItem = db.prepare(
      `INSERT INTO invoice_items (id, invoice_id, product_id, quantity, unit_sell_price, unit_buy_price)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const ii of invoiceItems) {
      insertItem.run(ii.id, invoiceId, ii.product_id, ii.quantity, ii.unit_sell_price, ii.unit_buy_price);
    }

    return {
      id: invoiceId,
      invoice_number: invoiceNumber,
      total_sell_amount: totalSell,
      total_buy_amount: totalBuy,
      customer_id: customer_id ? String(customer_id).trim() : null,
      customer_name: customer_name ? String(customer_name).trim() : null,
      customer_phone: customer_phone ? String(customer_phone).trim() : null,
      shipping_address: shipping_address ? String(shipping_address).trim() : null,
      delivery_company: delivery_company ? String(delivery_company).trim() : null,
      tracking_number: tracking_number ? String(tracking_number).trim() : null,
      delivery_fee: fee,
      payment_method,
      discount_amount: discountAmount,
      tax_rate: taxRate,
      tax_amount: taxAmount,
      amount_received: received,
      change_due: change,
    };
  });

  try {
    const created = run();
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.list = (req, res) => {
  const { from, to, limit = 100 } = req.query;
  const where = [];
  const params = [];

  if (from) {
    where.push('created_at >= ?');
    params.push(`${from} 00:00:00`);
  }
  if (to) {
    where.push('created_at <= ?');
    params.push(`${to} 23:59:59`);
  }

  let sql = `SELECT * FROM invoices`;
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += ` ORDER BY created_at DESC, invoice_number DESC LIMIT ?`;
  params.push(Number(limit) || 100);

  const invoices = db.prepare(sql).all(...params);
  res.json(invoices);
};

exports.get = (req, res) => {
  const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id);
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const items = db
    .prepare(
      `SELECT ii.*, p.name AS product_name, p.brand_name, p.brand_logo
       FROM invoice_items ii
       LEFT JOIN products p ON p.id = ii.product_id
       WHERE ii.invoice_id = ?
       ORDER BY ii.id`
    )
    .all(invoice.id);

  res.json({ ...invoice, items });
};

exports.report = (req, res) => {
  const { type = 'daily', date } = req.query;
  const now = new Date();

  let from;
  let to;
  let label;

  if (type === 'monthly') {
    const month = date ? `${date}-01` : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    from = month;
    const d = new Date(month);
    to = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()}`;
    label = month.slice(0, 7);
  } else {
    from = date || now.toISOString().slice(0, 10);
    to = from;
    label = from;
  }

  const invoices = db
    .prepare(
      `SELECT * FROM invoices
       WHERE created_at >= ? AND created_at <= ?
       ORDER BY created_at, invoice_number`
    )
    .all(`${from} 00:00:00`, `${to} 23:59:59`);

  const ids = invoices.map((i) => i.id);
  const items = ids.length
    ? db
        .prepare(
          `SELECT ii.*, p.name AS product_name, p.image_url AS product_image, p.brand_name, p.brand_logo
           FROM invoice_items ii
           LEFT JOIN products p ON p.id = ii.product_id
           WHERE ii.invoice_id IN (${ids.map(() => '?').join(',')})
           ORDER BY ii.invoice_id`
        )
        .all(...ids)
    : [];

  const totals = invoices.reduce(
    (acc, i) => ({
      total_sell: acc.total_sell + i.total_sell_amount,
      total_buy: acc.total_buy + i.total_buy_amount,
      profit: acc.profit + (i.total_sell_amount - i.total_buy_amount),
    }),
    { total_sell: 0, total_buy: 0, profit: 0 }
  );

  res.json({ type, label, from, to, totals, invoices, items });
};