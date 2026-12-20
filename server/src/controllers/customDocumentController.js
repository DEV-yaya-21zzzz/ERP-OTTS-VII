'use strict';

const { randomUUID } = require('crypto');
const db = require('../db');
const {
  calculateCashTimbre,
  roundMoney,
  sanitizeAppSettings,
  toLocalIsoDate,
} = require('../utils/fiscal');
const {
  allocateCustomDocumentIdentity,
} = require('../utils/invoiceNaming');
const { createInvoiceInTx } = require('./invoiceController');
const { createPurchaseInTx } = require('./supplierController');

const VALID_KINDS = new Set(['devis', 'wholesale_prep', 'wholesale_client']);
const VALID_STATUSES = new Set(['draft', 'approved', 'converted', 'cancelled']);
const VALID_LANGS = new Set(['ar', 'fr', 'bilingual']);
const VALID_PAY_METHODS = new Set(['cash', 'card', 'baridimob', 'cheque', 'credit']);
const KIND_PREFIX = {
  devis: 'DEV',
  wholesale_prep: 'WHP',
  wholesale_client: 'WHC',
};

function getAppConfig() {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    return sanitizeAppSettings(row ? JSON.parse(row.config_json || '{}') : {});
  } catch {
    return sanitizeAppSettings({});
  }
}

function nextDocNumber(docKind) {
  const code = KIND_PREFIX[docKind] || 'DOC';
  const today = toLocalIsoDate().replace(/-/g, '');
  const prefix = `${code}-${today}-`;
  const row = db
    .prepare('SELECT doc_number FROM custom_documents WHERE doc_number LIKE ? ORDER BY doc_number DESC LIMIT 1')
    .get(`${prefix}%`);
  const seq = row ? Number(String(row.doc_number).split('-').pop()) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

function sanitizeText(val, maxLen = 200) {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
}

function hydrateDocument(docRow) {
  if (!docRow) return null;
  const items = db
    .prepare(
      `SELECT cdi.*, p.stock_quantity AS current_stock, p.buy_price AS catalog_buy_price,
              p.sell_price AS catalog_sell_price, p.wholesale_price AS catalog_wholesale_price,
              p.half_wholesale_price AS catalog_half_wholesale_price, p.brand_name, p.brand_logo
       FROM custom_document_items cdi
       LEFT JOIN products p ON p.id = cdi.product_id
       WHERE cdi.document_id = ?
       ORDER BY cdi.sort_order ASC, cdi.rowid ASC`
    )
    .all(docRow.id);
  return {
    ...docRow,
    show_tax_fields: Boolean(docRow.show_tax_fields),
    items: items.map((it) => ({
      ...it,
      is_manual: Boolean(it.is_manual),
      checked: Boolean(it.checked),
    })),
  };
}

function prepareItemsAndTotals(docKind, rawItems, body, cfg) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('يجب إضافة صنف واحد على الأقل للوثيقة');
  }
  if (rawItems.length > 250) {
    throw new Error('الحد الأقصى هو 250 سطراً في الوثيقة الواحدة');
  }

  const getProd = db.prepare('SELECT * FROM products WHERE id = ?');
  const prepared = [];
  let subtotal = 0;

  rawItems.forEach((raw, idx) => {
    const qty = roundMoney(raw?.quantity);
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100000) {
      throw new Error(`كمية غير صالحة في السطر ${idx + 1}`);
    }
    const unitPrice = roundMoney(raw?.unit_price);
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 100000000) {
      throw new Error(`سعر غير صالح في السطر ${idx + 1}`);
    }

    const hasProdId = Boolean(raw?.product_id && String(raw.product_id).trim());
    let prod = null;
    if (hasProdId) {
      prod = getProd.get(String(raw.product_id).trim());
      if (!prod && !raw.is_manual) {
        throw new Error(`المنتج غير موجود في الكتالوج في السطر ${idx + 1}`);
      }
    }

    const isManual = !prod;
    const itemName = prod
      ? prod.name
      : sanitizeText(raw?.item_name, 160);
    if (!itemName) {
      throw new Error(`اسم الصنف مطلوب في السطر ${idx + 1}`);
    }

    const unit = sanitizeText(raw?.unit || prod?.unit || 'قطعة', 30) || 'قطعة';
    const barcodeOrSku = sanitizeText(raw?.barcode_or_sku || prod?.barcode || prod?.sku || '', 64);
    const lineTotal = roundMoney(qty * unitPrice);

    let catalogPriceRef = null;
    if (raw?.catalog_price_ref != null && raw.catalog_price_ref !== '') {
      const refNum = Number(raw.catalog_price_ref);
      if (Number.isFinite(refNum) && refNum >= 0) catalogPriceRef = roundMoney(refNum);
    } else if (prod) {
      catalogPriceRef = docKind === 'wholesale_prep'
        ? Number(prod.buy_price) || 0
        : Number(prod.sell_price) || 0;
    }

    subtotal = roundMoney(subtotal + lineTotal);
    prepared.push({
      id: randomUUID(),
      product_id: prod ? prod.id : null,
      is_manual: isManual ? 1 : 0,
      item_name: itemName,
      unit,
      barcode_or_sku: barcodeOrSku,
      quantity: qty,
      unit_price: unitPrice,
      catalog_price_ref: catalogPriceRef,
      line_total: lineTotal,
      checked: raw?.checked ? 1 : 0,
      note: sanitizeText(raw?.note, 180),
      sort_order: idx,
    });
  });

  const rawDiscount = Math.max(0, Number(body.discount_amount) || 0);
  if (!Number.isFinite(rawDiscount)) {
    throw new Error('قيمة التخفيض غير صالحة');
  }
  const discountAmount = roundMoney(Math.min(rawDiscount, subtotal));
  const netAfterDiscount = roundMoney(subtotal - discountAmount);

  const showTaxFields =
    docKind === 'wholesale_prep'
      ? body.show_tax_fields === true || body.show_tax_fields === 1
      : body.show_tax_fields === undefined
        ? true
        : Boolean(body.show_tax_fields);

  let taxRate = 0;
  if (showTaxFields && cfg.taxRegime !== 'ifu') {
    const reqTax = body.tax_rate === undefined || body.tax_rate === null || body.tax_rate === ''
      ? cfg.taxRate
      : Number(body.tax_rate);
    if (!Number.isFinite(reqTax) || reqTax < 0 || reqTax > 100) {
      throw new Error('نسبة الضريبة غير صالحة');
    }
    taxRate = roundMoney(reqTax);
  }

  const taxAmount = showTaxFields ? roundMoney(netAfterDiscount * (taxRate / 100)) : 0;
  const deliveryFee = roundMoney(Math.max(0, Number(body.delivery_fee) || 0));
  const paymentMethod = VALID_PAY_METHODS.has(body.payment_method) ? body.payment_method : 'cash';
  const preTimbre = roundMoney(netAfterDiscount + taxAmount + deliveryFee);
  const timbreAmount =
    showTaxFields && docKind !== 'wholesale_prep' && body.apply_timbre !== false
      ? calculateCashTimbre(preTimbre, paymentMethod, cfg.enableTimbreFiscal)
      : 0;
  const grandTotal = roundMoney(preTimbre + timbreAmount);

  return {
    items: prepared,
    subtotal,
    discountAmount,
    showTaxFields,
    taxRate,
    taxAmount,
    deliveryFee,
    paymentMethod,
    timbreAmount,
    grandTotal,
  };
}

exports.list = (req, res) => {
  try {
    const { kind, status, search = '', limit = 200 } = req.query;
    const where = [];
    const params = [];

    if (kind && VALID_KINDS.has(kind)) {
      where.push('d.doc_kind = ?');
      params.push(kind);
    }
    if (status && VALID_STATUSES.has(status)) {
      where.push('d.status = ?');
      params.push(status);
    }
    const q = String(search || '').trim();
    if (q) {
      where.push('(d.doc_number LIKE ? OR d.display_name LIKE ? OR d.customer_name LIKE ? OR d.supplier_name LIKE ? OR d.wholesale_zone LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like, like);
    }

    let sql = `
      SELECT d.*,
        (SELECT COUNT(*) FROM custom_document_items i WHERE i.document_id = d.id) AS items_count,
        (SELECT COUNT(*) FROM custom_document_items i WHERE i.document_id = d.id AND i.checked = 1) AS checked_count,
        (SELECT COALESCE(SUM(i.quantity), 0) FROM custom_document_items i WHERE i.document_id = d.id) AS total_units
      FROM custom_documents d
    `;
    if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
    sql += ' ORDER BY d.created_at DESC, d.doc_number DESC LIMIT ?';
    params.push(Math.max(1, Math.min(500, Number(limit) || 200)));

    const rows = db.prepare(sql).all(...params).map((r) => ({
      ...r,
      show_tax_fields: Boolean(r.show_tax_fields),
      items_count: Number(r.items_count) || 0,
      checked_count: Number(r.checked_count) || 0,
      total_units: Number(r.total_units) || 0,
    }));

    res.json(rows);
  } catch (err) {
    console.error('List custom documents error:', err);
    res.status(500).json({ error: 'تعذر تحميل الوثائق المخصصة' });
  }
};

exports.lowStockSuggestions = (req, res) => {
  try {
    const cfg = getAppConfig();
    const fallback = Number(cfg.lowStockThreshold) || 5;
    const rows = db
      .prepare(
        `SELECT id, name, sku, barcode, unit, buy_price, sell_price, wholesale_price, stock_quantity, min_stock
         FROM products
         WHERE is_frozen = 0 AND is_service = 0 AND is_bundle = 0
           AND stock_quantity <= (CASE WHEN min_stock > 0 THEN min_stock ELSE ? END)
         ORDER BY stock_quantity ASC, name ASC
         LIMIT 100`
      )
      .all(fallback)
      .map((p) => {
        const target = Math.max(Number(p.min_stock) > 0 ? Number(p.min_stock) * 2 : fallback * 2, 10);
        const suggestedQty = Math.max(1, target - Math.max(0, Number(p.stock_quantity) || 0));
        return { ...p, suggested_qty: suggestedQty };
      });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'تعذر تحميل اقتراحات المخزون المنخفض' });
  }
};

exports.get = (req, res) => {
  const row = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'الوثيقة غير موجودة' });
  res.json(hydrateDocument(row));
};

exports.create = (req, res) => {
  const body = req.body || {};
  const docKind = VALID_KINDS.has(body.doc_kind) ? body.doc_kind : null;
  if (!docKind) {
    return res.status(400).json({ error: 'نوع الوثيقة غير صالح (devis / wholesale_prep / wholesale_client)' });
  }

  const cfg = getAppConfig();

  try {
    const created = db.transaction(() => {
      const calc = prepareItemsAndTotals(docKind, body.items, body, cfg);

      let customerRow = null;
      if (body.customer_id) {
        customerRow = db.prepare('SELECT * FROM customers WHERE id = ?').get(String(body.customer_id));
        if (!customerRow) throw new Error('الزبون المحدد غير موجود');
      }
      let supplierRow = null;
      if (body.supplier_id) {
        supplierRow = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(String(body.supplier_id));
        if (!supplierRow) throw new Error('المورد المحدد غير موجود');
      }

      const id = randomUUID();
      const docNumber = nextDocNumber(docKind);
      const createdAt = db.prepare("SELECT datetime('now', 'localtime') AS ts").get().ts;
      const docLang = VALID_LANGS.has(body.doc_lang) ? body.doc_lang : (cfg.invoiceDocLang || 'ar');
      const templateId = sanitizeText(
        body.template_id || cfg.defaultInvoiceTemplates?.[docKind] || '',
        80
      );
      const customerName = sanitizeText(body.customer_name || customerRow?.name || '', 140);
      const customerPhone = sanitizeText(body.customer_phone || customerRow?.phone || '', 40);
      const customerAddress = sanitizeText(
        body.customer_address ||
          [customerRow?.address, customerRow?.commune, customerRow?.wilaya].filter(Boolean).join('، '),
        220
      );
      const supplierName = sanitizeText(body.supplier_name || supplierRow?.name || '', 140);
      const wholesaleZone = sanitizeText(body.wholesale_zone || '', 120);
      const validUntil = sanitizeText(body.valid_until || '', 20);
      const expectedBudget = roundMoney(Math.max(0, Number(body.expected_budget) || 0));
      const notes = sanitizeText(body.notes || '', 600);
      const status = body.status === 'approved' ? 'approved' : 'draft';

      const identity = allocateCustomDocumentIdentity(db, db.DATA_DIR, {
        id,
        docNumber,
        docKind,
        grandTotal: calc.grandTotal,
        customerId: customerRow ? customerRow.id : null,
        createdAt,
      });

      db.prepare(
        `INSERT INTO custom_documents (
           id, doc_number, doc_kind, status, template_id, doc_lang, show_tax_fields,
           customer_id, customer_name, customer_phone, customer_address,
           supplier_id, supplier_name, wholesale_zone, valid_until, expected_budget,
           subtotal, discount_amount, tax_rate, tax_amount, timbre_amount, delivery_fee, grand_total,
           payment_method, notes, display_name, serial_code, integrity_code, created_at, updated_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        docNumber,
        docKind,
        status,
        templateId,
        docLang,
        calc.showTaxFields ? 1 : 0,
        customerRow ? customerRow.id : null,
        customerName,
        customerPhone,
        customerAddress,
        supplierRow ? supplierRow.id : null,
        supplierName,
        wholesaleZone,
        validUntil,
        expectedBudget,
        calc.subtotal,
        calc.discountAmount,
        calc.taxRate,
        calc.taxAmount,
        calc.timbreAmount,
        calc.deliveryFee,
        calc.grandTotal,
        calc.paymentMethod,
        notes,
        identity.displayName,
        identity.serialCode,
        identity.integrityCode,
        createdAt,
        createdAt
      );

      const insItem = db.prepare(
        `INSERT INTO custom_document_items (
           id, document_id, product_id, is_manual, item_name, unit, barcode_or_sku,
           quantity, unit_price, catalog_price_ref, line_total, checked, note, sort_order
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of calc.items) {
        insItem.run(
          it.id,
          id,
          it.product_id,
          it.is_manual,
          it.item_name,
          it.unit,
          it.barcode_or_sku,
          it.quantity,
          it.unit_price,
          it.catalog_price_ref,
          it.line_total,
          it.checked,
          it.note,
          it.sort_order
        );
      }

      return hydrateDocument(db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(id));
    })();

    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.update = (req, res) => {
  const existing = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'الوثيقة غير موجودة' });
  if (existing.status === 'converted') {
    return res.status(409).json({ error: 'لا يمكن تعديل وثيقة تم تحويلها بالفعل إلى فاتورة أو توريد' });
  }

  const body = req.body || {};
  const cfg = getAppConfig();

  try {
    const updated = db.transaction(() => {
      const calc = prepareItemsAndTotals(existing.doc_kind, body.items, body, cfg);

      let customerRow = null;
      const targetCustomerId = body.customer_id !== undefined ? body.customer_id : existing.customer_id;
      if (targetCustomerId) {
        customerRow = db.prepare('SELECT * FROM customers WHERE id = ?').get(String(targetCustomerId));
        if (!customerRow) throw new Error('الزبون المحدد غير موجود');
      }

      let supplierRow = null;
      const targetSupplierId = body.supplier_id !== undefined ? body.supplier_id : existing.supplier_id;
      if (targetSupplierId) {
        supplierRow = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(String(targetSupplierId));
        if (!supplierRow) throw new Error('المورد المحدد غير موجود');
      }

      const docLang = VALID_LANGS.has(body.doc_lang) ? body.doc_lang : existing.doc_lang;
      const templateId = body.template_id !== undefined ? sanitizeText(body.template_id, 80) : existing.template_id;
      const customerName = body.customer_name !== undefined
        ? sanitizeText(body.customer_name, 140)
        : (customerRow?.name || existing.customer_name);
      const customerPhone = body.customer_phone !== undefined
        ? sanitizeText(body.customer_phone, 40)
        : (customerRow?.phone || existing.customer_phone);
      const customerAddress = body.customer_address !== undefined
        ? sanitizeText(body.customer_address, 220)
        : existing.customer_address;
      const supplierName = body.supplier_name !== undefined
        ? sanitizeText(body.supplier_name, 140)
        : (supplierRow?.name || existing.supplier_name);
      const wholesaleZone = body.wholesale_zone !== undefined
        ? sanitizeText(body.wholesale_zone, 120)
        : existing.wholesale_zone;
      const validUntil = body.valid_until !== undefined ? sanitizeText(body.valid_until, 20) : existing.valid_until;
      const expectedBudget = body.expected_budget !== undefined
        ? roundMoney(Math.max(0, Number(body.expected_budget) || 0))
        : existing.expected_budget;
      const notes = body.notes !== undefined ? sanitizeText(body.notes, 600) : existing.notes;
      const nextStatus =
        body.status && ['draft', 'approved', 'cancelled'].includes(body.status)
          ? body.status
          : existing.status;

      db.prepare(
        `UPDATE custom_documents
         SET status = ?, template_id = ?, doc_lang = ?, show_tax_fields = ?,
             customer_id = ?, customer_name = ?, customer_phone = ?, customer_address = ?,
             supplier_id = ?, supplier_name = ?, wholesale_zone = ?, valid_until = ?, expected_budget = ?,
             subtotal = ?, discount_amount = ?, tax_rate = ?, tax_amount = ?, timbre_amount = ?,
             delivery_fee = ?, grand_total = ?, payment_method = ?, notes = ?,
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        nextStatus,
        templateId,
        docLang,
        calc.showTaxFields ? 1 : 0,
        customerRow ? customerRow.id : null,
        customerName,
        customerPhone,
        customerAddress,
        supplierRow ? supplierRow.id : null,
        supplierName,
        wholesaleZone,
        validUntil,
        expectedBudget,
        calc.subtotal,
        calc.discountAmount,
        calc.taxRate,
        calc.taxAmount,
        calc.timbreAmount,
        calc.deliveryFee,
        calc.grandTotal,
        calc.paymentMethod,
        notes,
        existing.id
      );

      db.prepare('DELETE FROM custom_document_items WHERE document_id = ?').run(existing.id);
      const insItem = db.prepare(
        `INSERT INTO custom_document_items (
           id, document_id, product_id, is_manual, item_name, unit, barcode_or_sku,
           quantity, unit_price, catalog_price_ref, line_total, checked, note, sort_order
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of calc.items) {
        insItem.run(
          it.id,
          existing.id,
          it.product_id,
          it.is_manual,
          it.item_name,
          it.unit,
          it.barcode_or_sku,
          it.quantity,
          it.unit_price,
          it.catalog_price_ref,
          it.line_total,
          it.checked,
          it.note,
          it.sort_order
        );
      }

      return hydrateDocument(db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(existing.id));
    })();

    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.updateStatus = (req, res) => {
  const existing = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'الوثيقة غير موجودة' });
  if (existing.status === 'converted') {
    return res.status(409).json({ error: 'لا يمكن تغيير حالة وثيقة محوّلة' });
  }
  const nextStatus = String(req.body?.status || '').trim();
  if (!['draft', 'approved', 'cancelled'].includes(nextStatus)) {
    return res.status(400).json({ error: 'الحالة المطلوبة غير صالحة' });
  }
  db.prepare("UPDATE custom_documents SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?")
    .run(nextStatus, existing.id);
  res.json(hydrateDocument(db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(existing.id)));
};

exports.toggleItemCheck = (req, res) => {
  const item = db
    .prepare('SELECT * FROM custom_document_items WHERE id = ? AND document_id = ?')
    .get(req.params.itemId, req.params.id);
  if (!item) return res.status(404).json({ error: 'السطر غير موجود' });

  const nextChecked = req.body?.checked !== undefined ? (req.body.checked ? 1 : 0) : (item.checked ? 0 : 1);
  db.prepare('UPDATE custom_document_items SET checked = ? WHERE id = ?').run(nextChecked, item.id);
  db.prepare("UPDATE custom_documents SET updated_at = datetime('now', 'localtime') WHERE id = ?").run(req.params.id);
  res.json({ id: item.id, checked: Boolean(nextChecked) });
};

exports.duplicate = (req, res) => {
  const orig = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(req.params.id);
  if (!orig) return res.status(404).json({ error: 'الوثيقة غير موجودة' });
  const origItems = db
    .prepare('SELECT * FROM custom_document_items WHERE document_id = ? ORDER BY sort_order ASC, rowid ASC')
    .all(orig.id);

  req.body = {
    doc_kind: orig.doc_kind,
    status: 'draft',
    template_id: orig.template_id,
    doc_lang: orig.doc_lang,
    show_tax_fields: Boolean(orig.show_tax_fields),
    customer_id: orig.customer_id,
    customer_name: orig.customer_name,
    customer_phone: orig.customer_phone,
    customer_address: orig.customer_address,
    supplier_id: orig.supplier_id,
    supplier_name: orig.supplier_name,
    wholesale_zone: orig.wholesale_zone,
    valid_until: orig.valid_until,
    expected_budget: orig.expected_budget,
    discount_amount: orig.discount_amount,
    tax_rate: orig.tax_rate,
    delivery_fee: orig.delivery_fee,
    payment_method: orig.payment_method,
    notes: orig.notes,
    items: origItems.map((it) => ({
      product_id: it.product_id,
      is_manual: Boolean(it.is_manual),
      item_name: it.item_name,
      unit: it.unit,
      barcode_or_sku: it.barcode_or_sku,
      quantity: it.quantity,
      unit_price: it.unit_price,
      catalog_price_ref: it.catalog_price_ref,
      checked: false,
      note: it.note,
    })),
  };
  return exports.create(req, res);
};

exports.remove = (req, res) => {
  const existing = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'الوثيقة غير موجودة' });
  if (existing.status === 'converted') {
    return res.status(409).json({ error: 'لا يمكن حذف وثيقة محوّلة حفاظاً على السجل المحاسبي' });
  }
  db.prepare('DELETE FROM custom_documents WHERE id = ?').run(existing.id);
  res.json({ success: true });
};

exports.convertToInvoice = (req, res) => {
  const doc = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(req.params.id);
  if (!doc) return res.status(404).json({ error: 'الوثيقة غير موجودة' });
  if (doc.doc_kind === 'wholesale_prep') {
    return res.status(400).json({ error: 'ورقة تجهيز الشراء تُحوّل إلى فاتورة شراء (توريد) وليس فاتورة بيع' });
  }
  if (doc.status === 'converted') {
    return res.status(409).json({
      error: 'تم تحويل هذه الوثيقة مسبقاً إلى فاتورة بيع',
      converted_invoice_id: doc.converted_invoice_id,
    });
  }

  const skipManual = Boolean(req.body?.skipManual);
  const paymentMethod = VALID_PAY_METHODS.has(req.body?.payment_method)
    ? req.body.payment_method
    : (VALID_PAY_METHODS.has(doc.payment_method) ? doc.payment_method : 'cash');
  const creditAmount = req.body?.credit_amount !== undefined ? req.body.credit_amount : null;
  const amountReceived = req.body?.amount_received !== undefined ? req.body.amount_received : null;

  const docItems = db
    .prepare('SELECT * FROM custom_document_items WHERE document_id = ? ORDER BY sort_order ASC, rowid ASC')
    .all(doc.id);

  const manualItems = docItems.filter((it) => it.is_manual || !it.product_id);
  if (manualItems.length > 0 && !skipManual) {
    return res.status(400).json({
      code: 'HAS_MANUAL_ITEMS',
      error: 'تحتوي هذه الوثيقة على أسطر يدوية غير موجودة في الكتالوج. أكّد تجاوزها أو اربطها بمنتجات قبل التحويل.',
      manualItems: manualItems.map((m) => ({ id: m.id, item_name: m.item_name, quantity: m.quantity })),
    });
  }

  const catalogItems = docItems.filter((it) => !it.is_manual && it.product_id);
  if (catalogItems.length === 0) {
    return res.status(400).json({ error: 'لا توجد أصناف من الكتالوج صالحة للتحويل إلى فاتورة بيع' });
  }

  const nonInt = catalogItems.find((it) => !Number.isInteger(Number(it.quantity)) || Number(it.quantity) < 1);
  if (nonInt) {
    return res.status(400).json({
      error: `كمية الصنف "${nonInt.item_name}" يجب أن تكون عدداً صحيحاً موجباً قبل التحويل إلى فاتورة بيع`,
    });
  }

  try {
    const result = db.transaction(() => {
      const invoiceType = doc.doc_kind === 'wholesale_client' ? 'wholesale_invoice' : 'customer_invoice';
      const createdInvoice = createInvoiceInTx({
        items: catalogItems.map((it) => ({
          product_id: it.product_id,
          quantity: Number(it.quantity),
          unit_sell_price: Number(it.unit_price),
        })),
        customer_id: doc.customer_id || null,
        customer_name: doc.customer_name || null,
        customer_phone: doc.customer_phone || null,
        shipping_address: doc.customer_address || null,
        delivery_fee: doc.delivery_fee > 0 ? doc.delivery_fee : null,
        payment_method: paymentMethod,
        discount: doc.discount_amount || 0,
        tax_rate: doc.show_tax_fields ? doc.tax_rate : 0,
        credit_amount: creditAmount,
        amount_received: amountReceived,
        notes: [doc.notes, `محوّلة من ${doc.doc_number}`].filter(Boolean).join(' · '),
        invoice_type: invoiceType,
      });

      db.prepare(
        `UPDATE custom_documents
         SET status = 'converted', converted_invoice_id = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(createdInvoice.id, doc.id);

      return {
        document: hydrateDocument(db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(doc.id)),
        invoice: createdInvoice,
      };
    })();

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.convertToPurchase = (req, res) => {
  const doc = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(req.params.id);
  if (!doc) return res.status(404).json({ error: 'الوثيقة غير موجودة' });
  if (doc.doc_kind !== 'wholesale_prep') {
    return res.status(400).json({ error: 'التحويل إلى توريد مخزون متاح فقط لأوراق تجهيز الجملة' });
  }
  if (doc.status === 'converted') {
    return res.status(409).json({
      error: 'تم تحويل ورقة التجهيز هذه مسبقاً إلى فاتورة شراء',
      converted_purchase_id: doc.converted_purchase_id,
    });
  }

  const createMissingProducts = Boolean(req.body?.createMissingProducts);
  const skipManual = Boolean(req.body?.skipManual);
  const onlyChecked = Boolean(req.body?.onlyChecked);
  const paidAmount = req.body?.paid_amount !== undefined ? req.body.paid_amount : null;
  const paymentMethod = VALID_PAY_METHODS.has(req.body?.payment_method) ? req.body.payment_method : 'cash';

  let docItems = db
    .prepare('SELECT * FROM custom_document_items WHERE document_id = ? ORDER BY sort_order ASC, rowid ASC')
    .all(doc.id);

  if (onlyChecked) {
    docItems = docItems.filter((it) => it.checked);
    if (docItems.length === 0) {
      return res.status(400).json({ error: 'لم يتم تحديد أي صنف كمُشترى (Check) بعد' });
    }
  }

  const manualItems = docItems.filter((it) => it.is_manual || !it.product_id);
  if (manualItems.length > 0 && !createMissingProducts && !skipManual) {
    return res.status(400).json({
      code: 'HAS_MANUAL_ITEMS',
      error: 'تحتوي ورقة التجهيز على أصناف جديدة غير مسجلة في الكتالوج. اختر إنشاءها تلقائياً في المنتجات أو تجاوزها.',
      manualItems: manualItems.map((m) => ({ id: m.id, item_name: m.item_name, quantity: m.quantity, unit_price: m.unit_price })),
    });
  }

  try {
    const result = db.transaction(() => {
      const insertProd = db.prepare(
        `INSERT INTO products (id, name, buy_price, sell_price, stock_quantity, unit, sku, barcode, category, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?, '', datetime('now', 'localtime'))`
      );
      const purchaseLines = [];

      for (const it of docItems) {
        let prodId = !it.is_manual && it.product_id ? it.product_id : null;
        if (!prodId) {
          if (createMissingProducts) {
            prodId = randomUUID();
            const sellFallback = roundMoney(Number(it.unit_price) * 1.25);
            insertProd.run(
              prodId,
              it.item_name,
              Number(it.unit_price) || 0,
              sellFallback,
              it.unit || 'قطعة',
              it.barcode_or_sku || '',
              it.barcode_or_sku || ''
            );
            db.prepare('UPDATE custom_document_items SET product_id = ?, is_manual = 0 WHERE id = ?').run(prodId, it.id);
          } else {
            continue;
          }
        }
        purchaseLines.push({
          product_id: prodId,
          quantity: Number(it.quantity),
          unit_cost: Number(it.unit_price) || 0,
        });
      }

      if (purchaseLines.length === 0) {
        throw new Error('لا توجد أصناف صالحة للتحويل إلى فاتورة شراء');
      }

      const createdPurchase = createPurchaseInTx({
        supplier_id: doc.supplier_id || null,
        supplier_name: doc.supplier_name || doc.wholesale_zone || 'سوق الجملة',
        items: purchaseLines,
        tax_amount: doc.show_tax_fields ? doc.tax_amount : 0,
        paid_amount: paidAmount,
        payment_method: paymentMethod,
        notes: [doc.wholesale_zone ? `منطقة الجملة: ${doc.wholesale_zone}` : '', doc.notes, `محوّلة من ${doc.doc_number}`]
          .filter(Boolean)
          .join(' · '),
      });

      db.prepare(
        `UPDATE custom_documents
         SET status = 'converted', converted_purchase_id = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(createdPurchase.id, doc.id);

      return {
        document: hydrateDocument(db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(doc.id)),
        purchase: createdPurchase,
      };
    })();

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};
