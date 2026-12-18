const db = require('../db');

function getStoreProfile() {
  const row = db.prepare('SELECT * FROM store_profile LIMIT 1').get();
  return {
    storeName: row?.store_name || 'ERP-OTTS',
    phone: row?.phone || '',
    address: row?.address || '',
    wilaya: row?.wilaya || '',
    commune: row?.commune || '',
    taxId: row?.tax_id || '',
    rc: row?.rc || '',
    nis: row?.nis || '',
    ai: row?.ai || '',
    email: row?.email || '',
    website: row?.website || '',
    receiptFooter: row?.receipt_footer || '',
    currency: row?.currency || 'DZD',
    storeLogo: row?.store_logo || '',
  };
}

function formatCurrency(amount, currencyCode = 'DZD') {
  const num = Number(amount) || 0;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${currencyCode === 'dzd-ar' ? 'د.ج' : currencyCode === 'dzd-suffix' ? 'DZD' : currencyCode || 'DZD'}`;
}

function buildInvoiceEntry(invoiceId, currencyCode) {
  const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  if (!invoice) throw new Error(`Invoice ${invoiceId} not found`);

  const items = db
    .prepare(
      `SELECT ii.*, p.name AS product_name, p.brand_name, p.brand_logo
       FROM invoice_items ii
       LEFT JOIN products p ON p.id = ii.product_id
       WHERE ii.invoice_id = ?
       ORDER BY ii.id`
    )
    .all(invoice.id);

  const isOrder = !!(invoice.customer_name || invoice.shipping_address);
  const deliveryFee = Number(invoice.delivery_fee) || 0;
  const goodsTotal = Number(invoice.total_sell_amount) || 0;
  const discount = Number(invoice.discount_amount) || 0;
  const brandLogos = [...new Set(items.map((it) => it.brand_logo).filter(Boolean))];
  const singleBrandLogo = brandLogos.length === 1 ? brandLogos[0] : null;
  const singleBrandName = singleBrandLogo
    ? items.find((it) => it.brand_logo === singleBrandLogo)?.brand_name || null
    : null;

  return {
    id: invoice.id,
    invoiceNumber: invoice.invoice_number,
    createdAt: invoice.created_at,
    typeLabel: isOrder ? 'Delivery Order' : 'Sales Receipt',
    isOrder,
    customer: isOrder
      ? {
          name: invoice.customer_name || '',
          phone: invoice.customer_phone || '',
          address: invoice.shipping_address || '',
          company: invoice.delivery_company || '',
          trackingNumber: invoice.tracking_number || '',
        }
      : null,
    singleBrandLogo,
    singleBrandName,
    mixedBrands: items.length > 0 && brandLogos.length > 1,
    items: items.map((it, idx) => ({
      index: idx + 1,
      name: it.product_name || 'Deleted item',
      brandName: it.brand_name || '',
      brandLogo: it.brand_logo || '',
      quantity: Number(it.quantity) || 0,
      unitPrice: Number(it.unit_sell_price) || 0,
      lineTotal: (Number(it.unit_sell_price) || 0) * (Number(it.quantity) || 0),
      unitPriceFormatted: formatCurrency(it.unit_sell_price, currencyCode),
      lineTotalFormatted: formatCurrency(
        (Number(it.unit_sell_price) || 0) * (Number(it.quantity) || 0),
        currencyCode
      ),
    })),
    totals: {
      goodsTotal,
      discount,
      taxRate: Number(invoice.tax_rate) || 0,
      taxAmount: Number(invoice.tax_amount) || 0,
      deliveryFee,
      grandTotal: goodsTotal + (Number(invoice.tax_amount) || 0) + deliveryFee,
      buyTotal: Number(invoice.total_buy_amount) || 0,
      profit: goodsTotal - (Number(invoice.total_buy_amount) || 0),
      paymentMethod: invoice.payment_method || 'cash',
      amountReceived: invoice.amount_received != null ? Number(invoice.amount_received) : null,
      changeDue: invoice.change_due != null ? Number(invoice.change_due) : null,
      goodsTotalFormatted: formatCurrency(goodsTotal, currencyCode),
      discountFormatted: formatCurrency(discount, currencyCode),
      taxAmountFormatted: formatCurrency(invoice.tax_amount || 0, currencyCode),
      deliveryFeeFormatted: formatCurrency(deliveryFee, currencyCode),
      grandTotalFormatted: formatCurrency(
        goodsTotal + (Number(invoice.tax_amount) || 0) + deliveryFee,
        currencyCode
      ),
      buyTotalFormatted: formatCurrency(invoice.total_buy_amount, currencyCode),
      profitFormatted: formatCurrency(goodsTotal - (Number(invoice.total_buy_amount) || 0), currencyCode),
      amountReceivedFormatted:
        invoice.amount_received != null ? formatCurrency(invoice.amount_received, currencyCode) : null,
      changeDueFormatted:
        invoice.change_due != null ? formatCurrency(invoice.change_due, currencyCode) : null,
    },
  };
}

function buildInvoicesDocument(invoiceIds, options = {}) {
  if (!Array.isArray(invoiceIds) || invoiceIds.length === 0) {
    throw new Error('At least one invoice id is required');
  }
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };
  const invoices = invoiceIds.map((id) => buildInvoiceEntry(id, store.currency));

  return {
    kind: 'invoices',
    title: options.title || (invoices.length === 1 ? `Invoice ${invoices[0].invoiceNumber}` : `Report (${invoices.length} invoices)`),
    paperSize: options.paperSize || 'thermal_80',
    store,
    invoices,
  };
}

function buildZReportDocument(date, options = {}) {
  const targetDate = date || new Date().toISOString().slice(0, 10);
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };

  const invoices = db
    .prepare(
      `SELECT * FROM invoices
       WHERE created_at >= ? AND created_at <= ?
       ORDER BY created_at, invoice_number`
    )
    .all(`${targetDate} 00:00:00`, `${targetDate} 23:59:59`);

  const methods = {
    cash: { count: 0, total: 0, received: 0, change: 0 },
    card: { count: 0, total: 0, received: 0, change: 0 },
    baridimob: { count: 0, total: 0, received: 0, change: 0 },
    cheque: { count: 0, total: 0, received: 0, change: 0 },
  };

  const totals = { sell: 0, buy: 0, discount: 0, delivery: 0, items: 0, invoices: invoices.length };
  for (const inv of invoices) {
    const m = methods[inv.payment_method] || methods.cash;
    m.count += 1;
    m.total += Number(inv.total_sell_amount) || 0;
    m.received += Number(inv.amount_received) || 0;
    m.change += Number(inv.change_due) || 0;
    totals.sell += Number(inv.total_sell_amount) || 0;
    totals.buy += Number(inv.total_buy_amount) || 0;
    totals.discount += Number(inv.discount_amount) || 0;
    totals.delivery += Number(inv.delivery_fee) || 0;
  }

  const itemRows = db
    .prepare(
      `SELECT COALESCE(SUM(ii.quantity), 0) AS c FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.created_at >= ? AND i.created_at <= ?`
    )
    .get(`${targetDate} 00:00:00`, `${targetDate} 23:59:59`);

  totals.items = Number(itemRows?.c) || 0;
  totals.profit = Math.round((totals.sell - totals.buy) * 100) / 100;
  const cashInDrawer = Math.max(methods.cash.received - methods.cash.change, 0);

  return {
    kind: 'zreport',
    title: `Daily Close Report (Z) — ${targetDate}`,
    paperSize: options.paperSize || 'thermal_80',
    store,
    zreport: {
      date: targetDate,
      invoiceCount: totals.invoices,
      itemsCount: totals.items,
      sellFormatted: formatCurrency(totals.sell, store.currency),
      discountFormatted: formatCurrency(totals.discount, store.currency),
      deliveryFormatted: formatCurrency(totals.delivery, store.currency),
      buyFormatted: formatCurrency(totals.buy, store.currency),
      profitFormatted: formatCurrency(totals.profit, store.currency),
      cashInvoices: methods.cash.count,
      cashReceivedFormatted: formatCurrency(methods.cash.received, store.currency),
      cashChangeFormatted: formatCurrency(methods.cash.change, store.currency),
      cashDrawerFormatted: formatCurrency(cashInDrawer, store.currency),
    },
  };
}

function buildTestDocument(options = {}) {
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

  return {
    kind: 'test',
    title: 'ERP-OTTS Print Engine Test',
    paperSize: options.paperSize || 'thermal_80',
    store,
    test: {
      printedAt: now,
      messageAr: 'اختبار الطباعة المستقلة باللغة العربية بنجاح',
      messageEn: 'Standalone Print Engine (No Chromium) — Alignment OK',
      sampleItems: [
        { name: 'تجربة منتج عربي', qty: 2, total: formatCurrency(1500, store.currency) },
        { name: 'Thermal Paper Check', qty: 1, total: formatCurrency(850, store.currency) },
      ],
      totalFormatted: formatCurrency(2350, store.currency),
    },
  };
}

module.exports = {
  buildInvoicesDocument,
  buildZReportDocument,
  buildTestDocument,
  formatCurrency,
  getStoreProfile,
};
