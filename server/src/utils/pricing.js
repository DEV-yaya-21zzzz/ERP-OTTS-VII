'use strict';

const { randomUUID } = require('crypto');
const { centimesToMoney, moneyToCentimes, toLocalIsoDate } = require('./fiscal');

/**
 * Single source of truth for effective pricing, active promotions, stock movement auditing,
 * and label reprint tracking across Products, POS, Labels, and Promo Posters.
 */

function getLocalDateStr(date = new Date()) {
  return toLocalIsoDate(date);
}

function getActivePromotion(db, productId, atDate = null) {
  if (!productId) return null;
  const today = atDate || getLocalDateStr();
  return (
    db
      .prepare(
        `SELECT *
         FROM promotions
         WHERE product_id = ?
           AND is_active = 1
           AND starts_at <= ?
           AND ends_at >= ?
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .get(productId, today, today) || null
  );
}

function getActivePromotionsMap(db, productIds = null, atDate = null) {
  const today = atDate || getLocalDateStr();
  let rows;
  if (Array.isArray(productIds) && productIds.length > 0 && productIds.length <= 500) {
    const ph = productIds.map(() => '?').join(',');
    rows = db
      .prepare(
        `SELECT * FROM promotions
         WHERE is_active = 1
           AND starts_at <= ?
           AND ends_at >= ?
           AND product_id IN (${ph})
         ORDER BY created_at DESC`
      )
      .all(today, today, ...productIds);
  } else {
    rows = db
      .prepare(
        `SELECT * FROM promotions
         WHERE is_active = 1
           AND starts_at <= ?
           AND ends_at >= ?
         ORDER BY created_at DESC`
      )
      .all(today, today);
  }

  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.product_id)) map.set(r.product_id, r);
  }
  return map;
}

function resolveEffectivePrice(product, promo = null) {
  const regularCent = moneyToCentimes(product?.sell_price || 0);
  if (promo && Number(promo.promo_price_cent) > 0 && Number(promo.promo_price_cent) < regularCent) {
    const promoCent = Math.round(Number(promo.promo_price_cent));
    const discountPct =
      regularCent > 0 ? Math.round(((regularCent - promoCent) / regularCent) * 1000) / 10 : 0;
    return {
      has_promo: true,
      regular_price: centimesToMoney(regularCent),
      regular_price_cent: regularCent,
      effective_price: centimesToMoney(promoCent),
      effective_price_cent: promoCent,
      discount_percent: promo.discount_percent > 0 ? Number(promo.discount_percent) : discountPct,
      promo_id: promo.id,
      promo_title: promo.title || '',
      promo_starts_at: promo.starts_at,
      promo_ends_at: promo.ends_at,
    };
  }
  return {
    has_promo: false,
    regular_price: centimesToMoney(regularCent),
    regular_price_cent: regularCent,
    effective_price: centimesToMoney(regularCent),
    effective_price_cent: regularCent,
    discount_percent: 0,
    promo_id: null,
    promo_title: '',
    promo_starts_at: '',
    promo_ends_at: '',
  };
}

function enrichProductWithPromo(product, promoMapOrRow) {
  if (!product) return product;
  const promo =
    promoMapOrRow instanceof Map ? promoMapOrRow.get(product.id) || null : promoMapOrRow || null;
  const pricing = resolveEffectivePrice(product, promo);
  return {
    ...product,
    active_promo: pricing.has_promo
      ? {
          id: pricing.promo_id,
          title: pricing.promo_title,
          original_price: pricing.regular_price,
          promo_price: pricing.effective_price,
          original_price_cent: pricing.regular_price_cent,
          promo_price_cent: pricing.effective_price_cent,
          discount_percent: pricing.discount_percent,
          starts_at: pricing.promo_starts_at,
          ends_at: pricing.promo_ends_at,
        }
      : null,
    effective_sell_price: pricing.effective_price,
    effective_sell_price_cent: pricing.effective_price_cent,
    sell_price_cent: pricing.regular_price_cent,
    buy_price_cent: moneyToCentimes(product.buy_price || 0),
  };
}

function logStockMovement(db, { productId, delta, prevQty, newQty, reason, refId = '', note = '', user = null }) {
  const userId = user?.id || '';
  const userName = user?.full_name || user?.username || '';
  db.prepare(
    `INSERT INTO stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, user_id, user_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`
  ).run(
    randomUUID(),
    productId,
    Number(delta) || 0,
    Number(prevQty) || 0,
    Number(newQty) || 0,
    String(reason || 'adjustment'),
    String(refId || ''),
    String(note || '').trim(),
    userId,
    userName
  );
}

function queueLabelReprintIfPriceChanged(db, { productId, oldPrice, newPrice, reason = 'price_change', user = null }) {
  const oldCent = moneyToCentimes(oldPrice);
  const newCent = moneyToCentimes(newPrice);
  if (oldCent === newCent) return false;

  // Deduplicate pending entry for the same product by updating it to latest price
  const existing = db
    .prepare("SELECT id, old_price_cent FROM label_reprint_queue WHERE product_id = ? AND status = 'pending' LIMIT 1")
    .get(productId);
  const changedBy = user?.full_name || user?.username || '';
  if (existing) {
    if (Number(existing.old_price_cent) === newCent) {
      db.prepare("UPDATE label_reprint_queue SET status = 'dismissed' WHERE id = ?").run(existing.id);
      return false;
    }
    db.prepare(
      `UPDATE label_reprint_queue
       SET new_price_cent = ?, reason = ?, changed_by = ?, created_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(newCent, reason, changedBy, existing.id);
  } else {
    db.prepare(
      `INSERT INTO label_reprint_queue (id, product_id, old_price_cent, new_price_cent, reason, changed_by, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', datetime('now', 'localtime'))`
    ).run(randomUUID(), productId, oldCent, newCent, reason, changedBy);
  }
  db.prepare("UPDATE products SET price_updated_at = datetime('now', 'localtime') WHERE id = ?").run(productId);
  return true;
}

module.exports = {
  getLocalDateStr,
  getActivePromotion,
  getActivePromotionsMap,
  resolveEffectivePrice,
  enrichProductWithPromo,
  logStockMovement,
  queueLabelReprintIfPriceChanged,
};
