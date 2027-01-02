'use strict';

const db = require('../db');
const { randomUUID } = require('crypto');
const {
  calculateCashTimbre,
  roundMoney,
  sanitizeAppSettings,
  toLocalIsoDate,
  toLocalMonthPrefix,
} = require('../utils/fiscal');
const {
  allocateInvoiceIdentity,
  ensureCustomerFolder,
} = require('../utils/invoiceNaming');
const {
  getActivePromotion,
  resolveEffectivePrice,
  logStockMovement,
} = require('../utils/pricing');
const {
  appendHistoryEvent,
  getCustomerBalanceSummary,
  recomputeCustomerAllocations,
} = require('../utils/ledger');
const { verifyManagerConfirmation } = require('../middleware/auth');

function getAppConfig() {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    const parsed = row ? JSON.parse(row.config_json || '{}') : {};
    return sanitizeAppSettings(parsed);
  } catch {
    return sanitizeAppSettings({});
  }
}

function nextInvoiceNumber(customPrefix) {
  const cfg = getAppConfig();
  const code = customPrefix || cfg.invoicePrefix || 'INV';
  const today = toLocalIsoDate().replace(/-/g, '');
  const prefix = `${code}-${today}-`;
  const row = db
    .prepare(
      `SELECT invoice_number FROM invoices WHERE invoice_number LIKE ? ORDER BY invoice_number DESC LIMIT 1`
    )
    .get(`${prefix}%`);
  const seq = row ? Number(row.invoice_number.split('-').pop()) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

const PAYMENT_METHODS = ['cash', 'card', 'baridimob', 'cheque', 'credit'];

function resolveCustomerPrice(product, customer, qty) {
  const promo = !product.is_service ? getActivePromotion(db, product.id) : null;
  const effective = resolveEffectivePrice(product, promo);
  const base = effective.effective_price;
  if (product.is_service) return base;
  if (customer?.price_tier === 'wholesale' && Number(product.wholesale_price) > 0) {
    return Math.min(Number(product.wholesale_price), base);
  }
  if (customer?.price_tier === 'half_wholesale' && Number(product.half_wholesale_price) > 0) {
    return Math.min(Number(product.half_wholesale_price), base);
  }
  const minQty = Number(product.wholesale_min_qty) || 10;
  if (Number(product.wholesale_price) > 0 && qty >= minQty) {
    return Math.min(Number(product.wholesale_price), base);
  }
  return base;
}

function createInvoiceInTx(payload = {}, actorUser = null) {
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
    credit_amount = null,
    amount_received = null,
    shift_id = null,
    notes = '',
    invoice_type = null,
    type_name = '',
  } = payload || {};

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('يجب أن تحتوي الفاتورة على منتج واحد على الأقل');
  }
  if (!PAYMENT_METHODS.includes(payment_method)) {
    throw new Error('طريقة الدفع غير صالحة');
  }

  const cfg = getAppConfig();

  const exec = () => {
    let activeShiftId = shift_id ? String(shift_id) : null;
    const openShift = db
      .prepare("SELECT id FROM pos_shifts WHERE status = 'open' ORDER BY opened_at DESC LIMIT 1")
      .get();

    if (cfg.requireOpenShift && !openShift) {
      throw new Error('يجب فتح وردية صندوق قبل تسجيل أي عملية بيع');
    }
    if (!activeShiftId && openShift) activeShiftId = openShift.id;

    let customerRow = null;
    if (customer_id) {
      customerRow = db.prepare('SELECT * FROM customers WHERE id = ?').get(String(customer_id));
      if (!customerRow) throw new Error('الزبون المحدد غير موجود');
    }

    let totalSell = 0;
    let totalBuy = 0;
    const invoiceItems = [];
    const pendingMovements = [];

    const getProduct = db.prepare('SELECT * FROM products WHERE id = ?');
    const getRelations = db.prepare(
      `SELECT * FROM product_relations WHERE parent_product_id = ? AND relation_type = 'bundle_item'`
    );
    const decStrict = db.prepare(
      'UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?'
    );
    const decForce = db.prepare(
      'UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?'
    );

    for (const item of items) {
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 100000) {
        throw new Error('كمية المنتج يجب أن تكون عدداً صحيحاً موجباً');
      }
      if (!item.product_id) {
        throw new Error('يجب اختيار جميع الأصناف من الكتالوج (الأسطر اليدوية غير مسموحة هنا)');
      }

      const product = getProduct.get(item.product_id);
      if (!product) throw new Error(`المنتج غير موجود (${item.product_id})`);
      if (product.is_frozen) throw new Error(`المنتج "${product.name}" مجمد ولا يمكن بيعه`);

      let unitBuy = Number(product.buy_price);
      const allowCustomPrice = Boolean(product.is_service) || actorUser?.role === 'admin' || !actorUser;
      const customPrice =
        allowCustomPrice &&
        item.unit_sell_price != null &&
        Number.isFinite(Number(item.unit_sell_price)) &&
        Number(item.unit_sell_price) >= 0
          ? Number(item.unit_sell_price)
          : null;
      const unitSell = customPrice !== null ? customPrice : resolveCustomerPrice(product, customerRow, qty);
      const lineSell = roundMoney(unitSell * qty);

      if (product.is_service) {
        /* services carry no stock */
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
            const prevQty = Number(child.stock_quantity) || 0;
            if (cfg.allowNegativeStock) {
              decForce.run(needed, child.id);
            } else {
              const dec = decStrict.run(needed, child.id, needed);
              if (dec.changes === 0) {
                throw new Error(
                  `الكمية المتوفرة غير كافية للمكون "${child.name}" ضمن الحزمة "${product.name}"`
                );
              }
            }
            pendingMovements.push({
              product_id: child.id,
              delta: -needed,
              prev_qty: prevQty,
              new_qty: prevQty - needed,
              reason: 'sale',
              note: `بيع ضمن حزمة: ${product.name}`,
            });
          }
        }
      } else {
        const prevQty = Number(product.stock_quantity) || 0;
        if (cfg.allowNegativeStock) {
          decForce.run(qty, product.id);
        } else {
          const dec = decStrict.run(qty, product.id, qty);
          if (dec.changes === 0) {
            throw new Error(
              `الكمية المتوفرة غير كافية للمنتج "${product.name}" (المتاح: ${product.stock_quantity})`
            );
          }
        }
        pendingMovements.push({
          product_id: product.id,
          delta: -qty,
          prev_qty: prevQty,
          new_qty: prevQty - qty,
          reason: 'sale',
          note: '',
        });
      }

      totalSell = roundMoney(totalSell + lineSell);
      totalBuy = roundMoney(totalBuy + unitBuy * qty);

      invoiceItems.push({
        id: randomUUID(),
        product_id: product.id,
        product_name: product.name,
        unit_barcode: product.barcode || '',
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

    const maxPct = Number.isFinite(Number(cfg.maxDiscountPercent)) ? Number(cfg.maxDiscountPercent) : 10;
    const maxAllowedDiscount = roundMoney((totalSell * maxPct) / 100);
    let discountAmount = roundMoney(Math.min(Math.max(rawDiscount || 0, 0), totalSell));
    if (rawDiscount > maxAllowedDiscount + 0.01) {
      const mPin = payload?.manager_pin || '';
      const mPwd = payload?.manager_password || '';
      if (mPin || mPwd) {
        const check = verifyManagerConfirmation({ user: actorUser }, { pin: mPin, password: mPwd });
        if (!check.ok) {
          throw new Error(check.error || `التخفيض يتجاوز الحد الأقصى المسموح (${maxPct}%)`);
        }
      } else {
        throw new Error(`التخفيض يتجاوز الحد الأقصى المسموح (${maxPct}%) — يلزم رمز PIN المدير`);
      }
    } else {
      discountAmount = roundMoney(Math.min(Math.max(rawDiscount || 0, 0), maxAllowedDiscount, totalSell));
    }
    totalSell = roundMoney(totalSell - discountAmount);

    let effectiveTaxRate = 0;
    if (cfg.taxRegime !== 'ifu') {
      const requestedTax = tax_rate === null || tax_rate === undefined || tax_rate === '' ? cfg.taxRate : Number(tax_rate);
      if (!Number.isFinite(requestedTax) || requestedTax < 0 || requestedTax > 100) {
        throw new Error('نسبة الضريبة غير صالحة');
      }
      effectiveTaxRate = roundMoney(requestedTax);
    }

    const taxAmount = roundMoney(totalSell * (effectiveTaxRate / 100));
    const preTimbreTtc = roundMoney(totalSell + taxAmount + (fee || 0));
    const timbreAmount = calculateCashTimbre(preTimbreTtc, payment_method, cfg.enableTimbreFiscal);
    const grandTotal = roundMoney(preTimbreTtc + timbreAmount);

    let creditPart = 0;
    if (payment_method === 'credit') {
      if (!cfg.enableCustomerCredit) {
        throw new Error('البيع بالآجل (الكارني) معطّل في الإعدادات');
      }
      if (!customerRow) {
        throw new Error('يجب تحديد زبون مسجّل لإتمام عملية البيع بالآجل');
      }
      const requestedCredit =
        credit_amount === null || credit_amount === '' ? grandTotal : roundMoney(credit_amount);
      if (!Number.isFinite(requestedCredit) || requestedCredit <= 0 || requestedCredit > grandTotal) {
        throw new Error('قيمة الدين (الآجل) غير صالحة');
      }
      creditPart = requestedCredit;
    } else if (credit_amount !== null && Number(credit_amount) > 0) {
      if (!cfg.enableCustomerCredit || !customerRow) {
        throw new Error('يجب تحديد الزبون وتفعيل الآجل لتسجيل مبلغ متبقٍّ كدين');
      }
      const requestedCredit = roundMoney(credit_amount);
      if (requestedCredit > grandTotal) throw new Error('المبلغ الآجل يتجاوز الإجمالي');
      creditPart = requestedCredit;
    }

    let customerBalanceBefore = null;
    if (customerRow) {
      customerBalanceBefore = getCustomerBalanceSummary(db, customerRow.id);
    }

    if (creditPart > 0 && customerRow && Number(customerRow.credit_limit) > 0) {
      const nextDebt = roundMoney((customerBalanceBefore?.net_balance || 0) + creditPart);
      if (nextDebt > Number(customerRow.credit_limit) + 0.01) {
        throw new Error(
          `سقف الدين المسموح للزبون "${customerRow.name}" (${customerRow.credit_limit} دج) قد تم تجاوزه (الرصيد المتوقع: ${nextDebt} دج)`
        );
      }
    }

    const paidNow = roundMoney(grandTotal - creditPart);
    let received = null;
    let change = null;

    if (payment_method === 'cash' || (payment_method === 'credit' && paidNow > 0)) {
      const parsedReceived = amount_received === null || amount_received === '' ? null : Number(amount_received);
      if (parsedReceived !== null && (!Number.isFinite(parsedReceived) || parsedReceived < 0)) {
        throw new Error('المبلغ المستلم غير صالح');
      }
      received = parsedReceived === null ? paidNow : roundMoney(parsedReceived);
      if (received < paidNow - 0.01) {
        throw new Error('المبلغ المستلم يجب أن يغطي الجزء المدفوع حالياً');
      }
      change = roundMoney(Math.max(0, received - paidNow));
    }

    const hasDelivery = !!(shipping_address || delivery_company || tracking_number);
    const deliveryStatus = hasDelivery ? 'pending' : 'none';
    const invoiceId = randomUUID();
    const invoiceNumber = nextInvoiceNumber(invoice_type === 'wholesale_invoice' ? 'WHL' : undefined);
    const createdAt = db.prepare("SELECT datetime('now', 'localtime') AS ts").get().ts;

    const requestedType =
      invoice_type === 'customer_invoice' || invoice_type === 'quick_pos' || invoice_type === 'wholesale_invoice'
        ? invoice_type
        : null;
    const resolvedInvoiceType =
      requestedType === 'wholesale_invoice'
        ? 'wholesale_invoice'
        : requestedType === 'quick_pos'
          ? 'quick_pos'
          : customerRow && (requestedType === 'customer_invoice' || hasDelivery || creditPart > 0)
            ? 'customer_invoice'
            : requestedType === 'customer_invoice'
              ? 'customer_invoice'
              : 'quick_pos';

    const identity = allocateInvoiceIdentity(db, db.DATA_DIR, {
      id: invoiceId,
      invoiceNumber,
      totalSellAmount: totalSell,
      customerId: customerRow ? customerRow.id : null,
      customerName: customerRow?.name || customer_name || '',
      createdAt,
      invoiceType: resolvedInvoiceType,
      docType: 'sale',
      typeName:
        type_name ||
        (resolvedInvoiceType === 'wholesale_invoice'
          ? 'Wholesale'
          : resolvedInvoiceType === 'customer_invoice'
            ? 'Customer Invoice'
            : 'Quick POS'),
    });

    db.prepare(
      `INSERT INTO invoices (
         id, invoice_number, doc_type, parent_invoice_id, shift_id,
         total_sell_amount, total_buy_amount, customer_id, customer_name, customer_phone,
         shipping_address, delivery_company, tracking_number, delivery_fee, delivery_status,
         payment_method, discount_amount, tax_rate, tax_amount, timbre_amount,
         amount_received, change_due, paid_amount, credit_amount, notes,
         display_name, serial_code, integrity_code, invoice_type, created_at
       )
       VALUES (?, ?, 'sale', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      invoiceId,
      invoiceNumber,
      activeShiftId,
      totalSell,
      totalBuy,
      customerRow ? customerRow.id : null,
      customer_name ? String(customer_name).trim() : customerRow?.name || null,
      customer_phone ? String(customer_phone).trim() : customerRow?.phone || null,
      shipping_address ? String(shipping_address).trim() : null,
      delivery_company ? String(delivery_company).trim() : null,
      tracking_number ? String(tracking_number).trim() : null,
      fee,
      deliveryStatus,
      payment_method,
      discountAmount,
      effectiveTaxRate,
      taxAmount,
      timbreAmount,
      received,
      change,
      paidNow,
      creditPart,
      String(notes || '').trim(),
      identity.displayName,
      identity.serialCode,
      identity.integrityCode,
      identity.invoiceType,
      createdAt
    );

    if (customerRow) {
      try {
        ensureCustomerFolder(db, customerRow);
      } catch {
        /* fallback handled on export */
      }
    }

    const insertItem = db.prepare(
      `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, unit_barcode, quantity, unit_sell_price, unit_buy_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const ii of invoiceItems) {
      insertItem.run(
        ii.id,
        invoiceId,
        ii.product_id,
        ii.product_name,
        ii.unit_barcode,
        ii.quantity,
        ii.unit_sell_price,
        ii.unit_buy_price
      );
    }

    for (const mov of pendingMovements) {
      logStockMovement(db, {
        productId: mov.product_id,
        delta: mov.delta,
        prevQty: mov.prev_qty,
        newQty: mov.new_qty,
        reason: mov.reason,
        refId: invoiceNumber,
        note: mov.note,
        user: actorUser,
      });
    }

    if (customerRow && cfg.loyaltyPointsPerDzd > 0 && paidNow > 0) {
      const earned = Math.floor(paidNow / cfg.loyaltyPointsPerDzd);
      if (earned > 0) {
        db.prepare(
          "UPDATE customers SET loyalty_points = loyalty_points + ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
        ).run(earned, customerRow.id);
      }
    }

    if (customerRow) {
      recomputeCustomerAllocations(db, customerRow.id);
      const afterBal = getCustomerBalanceSummary(db, customerRow.id);
      const evtType = creditPart > 0 ? 'sale_credit' : `sale_${payment_method}`;
      appendHistoryEvent(db, 'customer', {
        entity_id: customerRow.id,
        event_type: evtType,
        ref_type: 'invoice',
        ref_id: invoiceId,
        ref_number: invoiceNumber,
        amount: grandTotal,
        debit: creditPart,
        credit: 0,
        balance_before: customerBalanceBefore?.net_balance || 0,
        balance_after: afterBal.net_balance,
        payment_method,
        note: String(notes || '').trim() || (creditPart > 0 ? `فاتورة بيع بالآجل (المدفوع: ${paidNow})` : `فاتورة بيع مدفوعة`),
        meta: { paid_now: paidNow, credit_part: creditPart, invoice_type: resolvedInvoiceType },
        created_by: actorUser?.full_name || actorUser?.username || '',
        created_at: createdAt,
      });
    }

    return db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  };

  return db.inTransaction ? exec() : db.transaction(exec)();
}

exports.createInvoiceInTx = createInvoiceInTx;

exports.create = (req, res) => {
  try {
    const created = createInvoiceInTx(req.body || {}, req.user || null);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.returnInvoice = (req, res) => {
  if (req.user?.role !== 'admin') {
    const check = verifyManagerConfirmation(req, {
      pin: req.body?.manager_pin,
      password: req.body?.manager_password,
    });
    if (!check.ok) {
      return res.status(403).json({
        error: check.error || 'عملية الإرجاع تتطلب رمز PIN المدير',
        code: 'MANAGER_PIN_REQUIRED',
      });
    }
  }

  const orig = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id);
  if (!orig) return res.status(404).json({ error: 'الفاتورة غير موجودة' });
  if (orig.doc_type === 'return') {
    return res.status(400).json({ error: 'لا يمكن إرجاع إشعار مرتجع' });
  }

  const { items = [], restock = true, refund_method = 'cash', reason = '' } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'حدد صنفاً واحداً على الأقل للإرجاع' });
  }
  const refundMethod = PAYMENT_METHODS.includes(refund_method) ? refund_method : 'cash';

  const run = db.transaction(() => {
    const origItems = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(orig.id);
    const prevReturns = db
      .prepare("SELECT id FROM invoices WHERE parent_invoice_id = ? AND doc_type = 'return'")
      .all(orig.id);

    const alreadyReturnedMap = new Map();
    if (prevReturns.length > 0) {
      const ph = prevReturns.map(() => '?').join(',');
      const retItems = db
        .prepare(`SELECT product_id, SUM(ABS(quantity)) AS q FROM invoice_items WHERE invoice_id IN (${ph}) GROUP BY product_id`)
        .all(...prevReturns.map((r) => r.id));
      for (const r of retItems) alreadyReturnedMap.set(r.product_id, Number(r.q) || 0);
    }

    const openShift = db
      .prepare("SELECT id FROM pos_shifts WHERE status = 'open' ORDER BY opened_at DESC LIMIT 1")
      .get();

    const origGrossItems = origItems.reduce(
      (s, it) => s + (Number(it.unit_sell_price) || 0) * (Number(it.quantity) || 0),
      0
    );
    const discountRatio =
      origGrossItems > 0 ? Math.min(1, (Number(orig.discount_amount) || 0) / origGrossItems) : 0;

    let retSell = 0;
    let retBuy = 0;
    const returnItems = [];
    const getProd = db.prepare('SELECT * FROM products WHERE id = ?');
    const getRels = db.prepare(
      `SELECT * FROM product_relations WHERE parent_product_id = ? AND relation_type = 'bundle_item'`
    );
    const incStock = db.prepare('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?');
    const actorId = req.user?.id || null;
    const actorName = req.user?.full_name || req.user?.username || '';
    const insertMov = db.prepare(
      `INSERT INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, user_id, user_name, created_at)
       VALUES (?, ?, ?, ?, ?, 'return', ?, ?, ?, ?, datetime('now', 'localtime'))`
    );

    const returnNumber = nextInvoiceNumber('RET');

    for (const reqItem of items) {
      const qty = Math.round(Number(reqItem.quantity) || 0);
      if (qty <= 0) continue;

      const origLine = origItems.find(
        (li) => li.id === reqItem.invoice_item_id || li.product_id === reqItem.product_id
      );
      if (!origLine) {
        throw new Error('أحد الأصناف المحددة غير موجود في الفاتورة الأصلية');
      }

      const prevRetQty = alreadyReturnedMap.get(origLine.product_id) || 0;
      const remaining = Number(origLine.quantity) - prevRetQty;
      if (qty > remaining) {
        throw new Error(
          `الكمية المطلوب إرجاعها تتجاوز المتاح للإرجاع للصنف "${origLine.product_name}" (المتاح: ${remaining})`
        );
      }
      alreadyReturnedMap.set(origLine.product_id, prevRetQty + qty);

      const lineUnitSell = roundMoney(Number(origLine.unit_sell_price) * (1 - discountRatio));
      const lineUnitBuy = Number(origLine.unit_buy_price) || 0;
      retSell = roundMoney(retSell + lineUnitSell * qty);
      retBuy = roundMoney(retBuy + lineUnitBuy * qty);

      if (restock) {
        const prod = getProd.get(origLine.product_id);
        if (prod && !prod.is_service) {
          if (prod.is_bundle) {
            const rels = getRels.all(prod.id);
            for (const rel of rels) {
              const child = getProd.get(rel.child_product_id);
              if (child && !child.is_service) {
                const addQty = Number(rel.quantity) * qty;
                const prevQty = Number(child.stock_quantity) || 0;
                incStock.run(addQty, child.id);
                insertMov.run(
                  randomUUID(),
                  child.id,
                  addQty,
                  prevQty,
                  prevQty + addQty,
                  returnNumber,
                  `مرتجع حزمة من ${orig.invoice_number}`,
                  actorId,
                  actorName
                );
              }
            }
          } else {
            const prevQty = Number(prod.stock_quantity) || 0;
            incStock.run(qty, prod.id);
            insertMov.run(
              randomUUID(),
              prod.id,
              qty,
              prevQty,
              prevQty + qty,
              returnNumber,
              `مرتجع من ${orig.invoice_number}`,
              actorId,
              actorName
            );
          }
        }
      }

      returnItems.push({
        id: randomUUID(),
        product_id: origLine.product_id,
        product_name: origLine.product_name,
        unit_barcode: origLine.unit_barcode || '',
        quantity: qty,
        unit_sell_price: -lineUnitSell,
        unit_buy_price: -lineUnitBuy,
      });
    }

    if (returnItems.length === 0) {
      throw new Error('لم يتم تحديد أي كمية صالحة للإرجاع');
    }

    const retTax = roundMoney(retSell * ((Number(orig.tax_rate) || 0) / 100));
    const retTotal = roundMoney(retSell + retTax);

    let retCredit = 0;
    let retPaid = -retTotal;
    if (orig.customer_id && refundMethod === 'credit') {
      retCredit = -retTotal;
      retPaid = 0;
    }

    const retId = randomUUID();
    const retCreatedAt = db.prepare("SELECT datetime('now', 'localtime') AS ts").get().ts;
    const retIdentity = allocateInvoiceIdentity(db, db.DATA_DIR, {
      id: retId,
      invoiceNumber: returnNumber,
      totalSellAmount: -retSell,
      customerId: orig.customer_id || null,
      customerName: orig.customer_name || '',
      createdAt: retCreatedAt,
      invoiceType: orig.customer_id && orig.invoice_type === 'customer_invoice' ? 'customer_invoice' : 'quick_pos',
      docType: 'return',
      typeName: orig.customer_id ? '' : 'Credit Note',
    });

    db.prepare(
      `INSERT INTO invoices (
         id, invoice_number, doc_type, parent_invoice_id, shift_id,
         total_sell_amount, total_buy_amount, customer_id, customer_name, customer_phone,
         payment_method, discount_amount, tax_rate, tax_amount, timbre_amount,
         paid_amount, credit_amount, notes,
         display_name, serial_code, integrity_code, invoice_type, created_at
       )
       VALUES (?, ?, 'return', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      retId,
      returnNumber,
      orig.id,
      openShift ? openShift.id : null,
      -retSell,
      -retBuy,
      orig.customer_id || null,
      orig.customer_name || null,
      orig.customer_phone || null,
      refundMethod,
      Number(orig.tax_rate) || 0,
      -retTax,
      retPaid,
      retCredit,
      String(reason || `مرتجع من الفاتورة ${orig.invoice_number}`).trim(),
      retIdentity.displayName,
      retIdentity.serialCode,
      retIdentity.integrityCode,
      retIdentity.invoiceType,
      retCreatedAt
    );

    const insItem = db.prepare(
      `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, unit_barcode, quantity, unit_sell_price, unit_buy_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const ri of returnItems) {
      insItem.run(
        ri.id,
        retId,
        ri.product_id,
        ri.product_name,
        ri.unit_barcode,
        ri.quantity,
        ri.unit_sell_price,
        ri.unit_buy_price
      );
    }

    if (orig.customer_id) {
      const custExists = db.prepare('SELECT id FROM customers WHERE id = ?').get(orig.customer_id);
      if (custExists) {
        const beforeBal = getCustomerBalanceSummary(db, orig.customer_id);
        recomputeCustomerAllocations(db, orig.customer_id);
        const afterBal = getCustomerBalanceSummary(db, orig.customer_id);
        // Note: retCredit is negative when refunded to credit; beforeBal already includes inserted return row.
        const adjustedBefore = roundMoney(afterBal.net_balance - retCredit);
        appendHistoryEvent(db, 'customer', {
          entity_id: orig.customer_id,
          event_type: 'return',
          ref_type: 'invoice',
          ref_id: retId,
          ref_number: returnNumber,
          amount: retTotal,
          debit: 0,
          credit: retCredit < 0 ? Math.abs(retCredit) : 0,
          balance_before: Number.isFinite(adjustedBefore) ? adjustedBefore : beforeBal.net_balance,
          balance_after: afterBal.net_balance,
          payment_method: refundMethod,
          note: String(reason || `مرتجع من الفاتورة ${orig.invoice_number}`).trim(),
          created_by: req.user?.full_name || req.user?.username || '',
          created_at: retCreatedAt,
        });
      }
    }

    return db.prepare('SELECT * FROM invoices WHERE id = ?').get(retId);
  });

  try {
    const retDoc = run();
    res.status(201).json(retDoc);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

exports.list = (req, res) => {
  const { from, to, payment_method, doc_type, invoice_type, limit = 200 } = req.query;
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
  if (payment_method && PAYMENT_METHODS.includes(payment_method)) {
    where.push('payment_method = ?');
    params.push(payment_method);
  }
  if (doc_type === 'sale' || doc_type === 'return') {
    where.push('doc_type = ?');
    params.push(doc_type);
  }
  if (invoice_type) {
    const allowed = ['quick_pos', 'customer_invoice', 'wholesale_invoice'];
    const types = String(invoice_type)
      .split(',')
      .map((s) => s.trim())
      .filter((t) => allowed.includes(t));
    if (types.length > 0) {
      where.push(`invoice_type IN (${types.map(() => '?').join(',')})`);
      params.push(...types);
    }
  }

  let sql = `SELECT * FROM invoices`;
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += ` ORDER BY created_at DESC, invoice_number DESC LIMIT ?`;
  params.push(Math.max(1, Math.min(2000, Number(limit) || 200)));

  const invoices = db.prepare(sql).all(...params);
  res.json(invoices);
};

exports.get = (req, res) => {
  const invoice = db
    .prepare(
      `SELECT i.*,
              c.rc AS customer_rc,
              c.nif AS customer_nif,
              c.nis AS customer_nis,
              c.ai AS customer_ai
       FROM invoices i
       LEFT JOIN customers c ON c.id = i.customer_id
       WHERE i.id = ?`
    )
    .get(req.params.id);
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const items = db
    .prepare(
      `SELECT ii.*, COALESCE(NULLIF(ii.product_name, ''), p.name, 'عنصر محذوف') AS product_name,
              p.brand_name, p.brand_logo, p.unit, p.sku
       FROM invoice_items ii
       LEFT JOIN products p ON p.id = ii.product_id
       WHERE ii.invoice_id = ?
       ORDER BY ii.id`
    )
    .all(invoice.id);

  const returns = db
    .prepare("SELECT id, invoice_number, total_sell_amount, tax_amount, created_at FROM invoices WHERE parent_invoice_id = ? AND doc_type = 'return'")
    .all(invoice.id);

  res.json({ ...invoice, items, returns });
};

exports.report = (req, res) => {
  const { type = 'daily', date, from: customFrom, to: customTo, payment_method } = req.query;
  const now = new Date();

  let from;
  let to;
  let label;

  if (customFrom && customTo) {
    from = customFrom;
    to = customTo;
    label = `${from} → ${to}`;
  } else if (type === 'monthly') {
    const monthPrefix = date ? String(date).slice(0, 7) : toLocalMonthPrefix(now);
    const [yr, mo] = monthPrefix.split('-').map(Number);
    const lastDay = new Date(yr, mo, 0).getDate();
    from = `${monthPrefix}-01`;
    to = `${monthPrefix}-${String(lastDay).padStart(2, '0')}`;
    label = monthPrefix;
  } else {
    from = date || toLocalIsoDate(now);
    to = from;
    label = from;
  }

  const where = ['created_at >= ?', 'created_at <= ?'];
  const params = [`${from} 00:00:00`, `${to} 23:59:59`];
  if (payment_method && PAYMENT_METHODS.includes(payment_method)) {
    where.push('payment_method = ?');
    params.push(payment_method);
  }

  const invoices = db
    .prepare(`SELECT * FROM invoices WHERE ${where.join(' AND ')} ORDER BY created_at DESC, invoice_number DESC`)
    .all(...params);

  const ids = invoices.map((i) => i.id);
  const items = ids.length
    ? db
        .prepare(
          `SELECT ii.*, COALESCE(NULLIF(ii.product_name, ''), p.name, 'عنصر محذوف') AS product_name, p.image_url AS product_image, p.brand_name, p.brand_logo
           FROM invoice_items ii
           LEFT JOIN products p ON p.id = ii.product_id
           WHERE ii.invoice_id IN (${ids.map(() => '?').join(',')})
           ORDER BY ii.invoice_id`
        )
        .all(...ids)
    : [];

  const totals = invoices.reduce(
    (acc, i) => {
      const sell = Number(i.total_sell_amount) || 0;
      const buy = Number(i.total_buy_amount) || 0;
      const tax = Number(i.tax_amount) || 0;
      const timbre = Number(i.timbre_amount) || 0;
      const del = Number(i.delivery_fee) || 0;
      const disc = Number(i.discount_amount) || 0;
      const cred = Number(i.credit_amount) || 0;
      const isRet = i.doc_type === 'return';
      return {
        total_sell: roundMoney(acc.total_sell + sell),
        total_buy: roundMoney(acc.total_buy + buy),
        profit: roundMoney(acc.profit + (sell - buy)),
        tax_total: roundMoney(acc.tax_total + tax),
        timbre_total: roundMoney(acc.timbre_total + timbre),
        delivery_total: roundMoney(acc.delivery_total + del),
        discount_total: roundMoney(acc.discount_total + disc),
        credit_total: roundMoney(acc.credit_total + cred),
        returns_total: roundMoney(acc.returns_total + (isRet ? Math.abs(sell + tax) : 0)),
        grand_total: roundMoney(acc.grand_total + sell + tax + timbre + del),
      };
    },
    {
      total_sell: 0,
      total_buy: 0,
      profit: 0,
      tax_total: 0,
      timbre_total: 0,
      delivery_total: 0,
      discount_total: 0,
      credit_total: 0,
      returns_total: 0,
      grand_total: 0,
    }
  );

  res.json({ type, label, from, to, totals, invoices, items });
};

exports.updateDelivery = (req, res) => {
  const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id);
  if (!inv) return res.status(404).json({ error: 'الفاتورة غير موجودة' });

  const { delivery_status, settled, restock = false } = req.body || {};
  const allowedStatuses = ['none', 'pending', 'shipped', 'delivered', 'returned_cod'];
  const nextStatus = allowedStatuses.includes(delivery_status) ? delivery_status : inv.delivery_status;

  const run = db.transaction(() => {
    let settledAt = inv.cod_settled_at || null;
    if (settled === true) {
      settledAt = db.prepare("SELECT datetime('now', 'localtime') AS ts").get().ts;
    } else if (settled === false) {
      settledAt = null;
    }

    if (
      restock &&
      nextStatus === 'returned_cod' &&
      inv.delivery_status !== 'returned_cod' &&
      inv.doc_type === 'sale'
    ) {
      const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(inv.id);
      const getProd = db.prepare('SELECT * FROM products WHERE id = ?');
      const incStock = db.prepare('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?');
      const insMov = db.prepare(
        `INSERT INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, created_at)
         VALUES (?, ?, ?, ?, ?, 'return', ?, ?, datetime('now', 'localtime'))`
      );
      for (const it of items) {
        const prod = getProd.get(it.product_id);
        if (prod && !prod.is_service && !prod.is_bundle) {
          const q = Number(it.quantity) || 0;
          const prevQ = Number(prod.stock_quantity) || 0;
          incStock.run(q, prod.id);
          insMov.run(randomUUID(), prod.id, q, prevQ, prevQ + q, inv.invoice_number, 'رجوع طرد COD');
        }
      }
    }

    db.prepare(
      'UPDATE invoices SET delivery_status = ?, cod_settled_at = ? WHERE id = ?'
    ).run(nextStatus, settledAt, inv.id);

    return db.prepare('SELECT * FROM invoices WHERE id = ?').get(inv.id);
  });

  res.json(run());
};

exports.accountantSummary = (req, res) => {
  const monthPrefix = req.query.month ? String(req.query.month).slice(0, 7) : toLocalMonthPrefix();
  const [yr, mo] = monthPrefix.split('-').map(Number);
  const lastDay = new Date(yr, mo, 0).getDate();
  const from = `${monthPrefix}-01`;
  const to = `${monthPrefix}-${String(lastDay).padStart(2, '0')}`;
  const fromTs = `${from} 00:00:00`;
  const toTs = `${to} 23:59:59`;

  const invoices = db
    .prepare('SELECT * FROM invoices WHERE created_at >= ? AND created_at <= ?')
    .all(fromTs, toTs);

  const purchases = db
    .prepare('SELECT * FROM purchases WHERE created_at >= ? AND created_at <= ?')
    .all(fromTs, toTs);

  const expenses = db
    .prepare('SELECT * FROM expenses WHERE expense_date >= ? AND expense_date <= ?')
    .all(from, to);

  let grossSalesHt = 0;
  let returnsHt = 0;
  let netSalesHt = 0;
  let tvaCollected = 0;
  let timbreTotal = 0;
  let cogs = 0;
  const byMethod = { cash: 0, card: 0, baridimob: 0, cheque: 0, credit: 0 };

  for (const inv of invoices) {
    const sell = Number(inv.total_sell_amount) || 0;
    const buy = Number(inv.total_buy_amount) || 0;
    const tax = Number(inv.tax_amount) || 0;
    const timbre = Number(inv.timbre_amount) || 0;
    netSalesHt = roundMoney(netSalesHt + sell);
    cogs = roundMoney(cogs + buy);
    tvaCollected = roundMoney(tvaCollected + tax);
    timbreTotal = roundMoney(timbreTotal + timbre);

    if (inv.doc_type === 'return') {
      returnsHt = roundMoney(returnsHt + Math.abs(sell));
    } else {
      grossSalesHt = roundMoney(grossSalesHt + sell);
    }

    const m = PAYMENT_METHODS.includes(inv.payment_method) ? inv.payment_method : 'cash';
    byMethod[m] = roundMoney((byMethod[m] || 0) + sell + tax + timbre + (Number(inv.delivery_fee) || 0));
  }

  const purchasesTotal = roundMoney(purchases.reduce((s, p) => s + (Number(p.total_amount) || 0), 0));
  const purchasesTva = roundMoney(purchases.reduce((s, p) => s + (Number(p.tax_amount) || 0), 0));
  const expensesTotal = roundMoney(expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));

  const expensesByCategory = {};
  for (const e of expenses) {
    const cat = e.category || 'أخرى';
    expensesByCategory[cat] = roundMoney((expensesByCategory[cat] || 0) + (Number(e.amount) || 0));
  }

  const grossProfit = roundMoney(netSalesHt - cogs);
  const netProfitAfterExpenses = roundMoney(grossProfit - expensesTotal);

  res.json({
    month: monthPrefix,
    from,
    to,
    invoiceCount: invoices.filter((i) => i.doc_type !== 'return').length,
    returnCount: invoices.filter((i) => i.doc_type === 'return').length,
    grossSalesHt,
    returnsHt,
    netSalesHt,
    tvaCollected,
    timbreTotal,
    ttcTotal: roundMoney(netSalesHt + tvaCollected + timbreTotal),
    cogs,
    grossProfit,
    purchasesTotal,
    purchasesTva,
    expensesTotal,
    expensesByCategory,
    netProfitAfterExpenses,
    byMethod,
  });
};
