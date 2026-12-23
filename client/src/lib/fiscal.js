export function roundMoney(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Mirrors backend Algerian cash Timbre Fiscal rules for instant POS preview.
 * Verify rates against current Finance Law with an accountant.
 */
export function calculateCashTimbre(ttcAmount, paymentMethod, enabled) {
  if (!enabled || paymentMethod !== 'cash') return 0;
  const ttc = Number(ttcAmount) || 0;
  if (ttc <= 300) return 0;
  const slices = Math.ceil(ttc / 100);
  let rate = 1;
  if (ttc > 100000) rate = 2;
  else if (ttc > 30000) rate = 1.5;
  return Math.max(5, roundMoney(slices * rate));
}

export function resolveUnitPrice(product, customer, qty) {
  const base =
    product.effective_sell_price !== undefined && product.effective_sell_price !== null
      ? Number(product.effective_sell_price)
      : Number(product.sell_price) || 0;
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

export const PAYMENT_LABELS = {
  cash: 'نقداً',
  card: 'بطاقة بنكية (CIB/الذهبية)',
  baridimob: 'بريدي موب',
  cheque: 'شيك',
  credit: 'آجل (كارني)',
};
