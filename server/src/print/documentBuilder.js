const db = require('../db');
const { roundMoney, toLocalIsoDate } = require('../utils/fiscal');
const { numberToArabicDzd, numberToFrenchDzd } = require('../utils/numberToWords');
const { resolveTemplateById } = require('../utils/invoiceTemplates');

function getAppConfig() {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    return row ? JSON.parse(row.config_json || '{}') : {};
  } catch {
    return {};
  }
}

function getStoreProfile() {
  const row = db.prepare('SELECT * FROM store_profile LIMIT 1').get();
  const cfg = getAppConfig();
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
    legalForm: row?.legal_form || '',
    capitalSocial: row?.capital_social || '',
    email: row?.email || '',
    website: row?.website || '',
    receiptFooter: row?.receipt_footer || '',
    currency: cfg.currency || row?.currency || 'dzd-ar',
    taxRegime: cfg.taxRegime || 'reel',
    invoiceDocLang: cfg.invoiceDocLang || 'ar',
    storeLogo: row?.store_logo || '',
  };
}

function formatCurrency(amount, currencyCode = 'dzd-ar') {
  const num = Number(amount) || 0;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const suffix =
    currencyCode === 'dzd-code' || currencyCode === 'DZD' ? 'DZD' : 'د.ج';
  return `${formatted} ${suffix}`;
}

function buildInvoiceEntry(invoiceId, currencyCode) {
  const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  if (!invoice) throw new Error(`Invoice ${invoiceId} not found`);

  const items = db
    .prepare(
      `SELECT ii.*, COALESCE(NULLIF(ii.product_name, ''), p.name, 'عنصر محذوف') AS resolved_name, p.brand_name, p.brand_logo, p.unit, p.sku
       FROM invoice_items ii
       LEFT JOIN products p ON p.id = ii.product_id
       WHERE ii.invoice_id = ?
       ORDER BY ii.id`
    )
    .all(invoice.id);

  const isReturn = invoice.doc_type === 'return';
  const isOrder = !!(invoice.shipping_address || invoice.delivery_company || invoice.tracking_number);
  const deliveryFee = Number(invoice.delivery_fee) || 0;
  const goodsTotal = Number(invoice.total_sell_amount) || 0;
  const discount = Number(invoice.discount_amount) || 0;
  const taxAmount = Number(invoice.tax_amount) || 0;
  const timbreAmount = Number(invoice.timbre_amount) || 0;
  const creditAmount = Number(invoice.credit_amount) || 0;
  const grandTotal = roundMoney(goodsTotal + taxAmount + timbreAmount + deliveryFee);

  const brandLogos = [...new Set(items.map((it) => it.brand_logo).filter(Boolean))];
  const singleBrandLogo = brandLogos.length === 1 ? brandLogos[0] : null;
  const singleBrandName = singleBrandLogo
    ? items.find((it) => it.brand_logo === singleBrandLogo)?.brand_name || null
    : null;

  let b2bCustomer = null;
  if (invoice.customer_id) {
    b2bCustomer = db
      .prepare('SELECT name, phone, address, wilaya, commune, rc, nif, nis, ai FROM customers WHERE id = ?')
      .get(invoice.customer_id);
  }

  return {
    id: invoice.id,
    invoiceNumber: invoice.invoice_number,
    displayName: invoice.display_name || invoice.invoice_number,
    serialCode: invoice.serial_code || '',
    integrityCode: invoice.integrity_code || '',
    invoiceType: invoice.invoice_type || 'quick_pos',
    docType: invoice.doc_type || 'sale',
    docKind: invoice.invoice_type === 'wholesale_invoice' ? 'wholesale_client' : invoice.invoice_type === 'customer_invoice' ? 'customer_invoice' : 'sale',
    showTaxFields: true,
    parentInvoiceId: invoice.parent_invoice_id || null,
    createdAt: invoice.created_at,
    notes: invoice.notes || '',
    typeLabel: isReturn
      ? 'Credit Note / Return'
      : invoice.invoice_type === 'wholesale_invoice'
        ? 'Wholesale Invoice'
        : isOrder
          ? 'Delivery Order'
          : creditAmount > 0
            ? 'Credit Sale'
            : 'Sales Receipt',
    isOrder,
    isReturn,
    customer:
      invoice.customer_name || b2bCustomer
        ? {
            name: invoice.customer_name || b2bCustomer?.name || '',
            phone: invoice.customer_phone || b2bCustomer?.phone || '',
            address:
              invoice.shipping_address ||
              [b2bCustomer?.address, b2bCustomer?.commune, b2bCustomer?.wilaya].filter(Boolean).join(', '),
            company: invoice.delivery_company || '',
            trackingNumber: invoice.tracking_number || '',
            rc: b2bCustomer?.rc || '',
            nif: b2bCustomer?.nif || '',
            nis: b2bCustomer?.nis || '',
            ai: b2bCustomer?.ai || '',
          }
        : null,
    singleBrandLogo,
    singleBrandName,
    mixedBrands: items.length > 0 && brandLogos.length > 1,
    items: items.map((it, idx) => ({
      index: idx + 1,
      name: it.resolved_name || 'Deleted item',
      unit: it.unit || 'قطعة',
      sku: it.sku || it.unit_barcode || '',
      brandName: it.brand_name || '',
      brandLogo: it.brand_logo || '',
      quantity: Number(it.quantity) || 0,
      unitPrice: Number(it.unit_sell_price) || 0,
      lineTotal: roundMoney((Number(it.unit_sell_price) || 0) * (Number(it.quantity) || 0)),
      unitPriceFormatted: formatCurrency(it.unit_sell_price, currencyCode),
      lineTotalFormatted: formatCurrency(
        (Number(it.unit_sell_price) || 0) * (Number(it.quantity) || 0),
        currencyCode
      ),
      checked: false,
    })),
    totals: {
      goodsTotal,
      discount,
      taxRate: Number(invoice.tax_rate) || 0,
      taxAmount,
      timbreAmount,
      deliveryFee,
      grandTotal,
      creditAmount,
      paidAmount:
        invoice.paid_amount != null
          ? Number(invoice.paid_amount)
          : roundMoney(Math.max(0, grandTotal - creditAmount)),
      buyTotal: Number(invoice.total_buy_amount) || 0,
      profit: roundMoney(goodsTotal - (Number(invoice.total_buy_amount) || 0)),
      paymentMethod: invoice.payment_method || 'cash',
      amountReceived: invoice.amount_received != null ? Number(invoice.amount_received) : null,
      changeDue: invoice.change_due != null ? Number(invoice.change_due) : null,
      goodsTotalFormatted: formatCurrency(goodsTotal, currencyCode),
      discountFormatted: formatCurrency(discount, currencyCode),
      taxAmountFormatted: formatCurrency(taxAmount, currencyCode),
      timbreAmountFormatted: formatCurrency(timbreAmount, currencyCode),
      deliveryFeeFormatted: formatCurrency(deliveryFee, currencyCode),
      grandTotalFormatted: formatCurrency(grandTotal, currencyCode),
      creditAmountFormatted: formatCurrency(creditAmount, currencyCode),
      paidAmountFormatted: formatCurrency(
        invoice.paid_amount != null ? invoice.paid_amount : Math.max(0, grandTotal - creditAmount),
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

function defaultKeyForInvoice(inv, paperSize) {
  if (paperSize === 'thermal_80' || paperSize === 'thermal_58') return 'pos';
  if (inv?.invoiceType === 'wholesale_invoice') return 'wholesale_client';
  if (inv?.invoiceType === 'customer_invoice') return 'customer_invoice';
  return 'daily';
}

function buildInvoicesDocument(invoiceIds, options = {}) {
  if (!Array.isArray(invoiceIds) || invoiceIds.length === 0) {
    throw new Error('At least one invoice id is required');
  }
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };
  const invoices = invoiceIds.map((id) => buildInvoiceEntry(id, store.currency));
  const paperSize = options.paperSize || 'thermal_80';
  const defaultTypeKey = defaultKeyForInvoice(invoices[0], paperSize);
  const template = resolveTemplateById(db, options.templateId, defaultTypeKey);

  return {
    kind: 'invoices',
    docLang: options.lang || store.invoiceDocLang || 'ar',
    title: options.title || (invoices.length === 1 ? (invoices[0].displayName || `Invoice ${invoices[0].invoiceNumber}`) : `Report (${invoices.length} invoices)`),
    paperSize,
    orientation: options.orientation === 'landscape' ? 'landscape' : 'portrait',
    margins: options.margins || null,
    scale: options.scale || null,
    template,
    store,
    invoices: invoices.map((inv) => ({
      ...inv,
      totals: {
        ...inv.totals,
        amountInWordsAr: numberToArabicDzd(inv.totals.grandTotal),
        amountInWordsFr: numberToFrenchDzd(inv.totals.grandTotal),
      },
    })),
  };
}

function buildCustomDocumentModel(documentId, options = {}) {
  const row = db.prepare('SELECT * FROM custom_documents WHERE id = ?').get(documentId);
  if (!row) throw new Error(`Custom document ${documentId} not found`);

  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };
  const items = db
    .prepare(
      `SELECT cdi.*, p.brand_name, p.brand_logo
       FROM custom_document_items cdi
       LEFT JOIN products p ON p.id = cdi.product_id
       WHERE cdi.document_id = ?
       ORDER BY cdi.sort_order ASC, cdi.rowid ASC`
    )
    .all(row.id);

  let b2bCustomer = null;
  if (row.customer_id) {
    b2bCustomer = db
      .prepare('SELECT name, phone, address, wilaya, commune, rc, nif, nis, ai FROM customers WHERE id = ?')
      .get(row.customer_id);
  }

  const template = resolveTemplateById(db, options.templateId || row.template_id, row.doc_kind);
  const paperSize = options.paperSize || template?.config?.defaultPaper || 'a4';
  const showTaxFields = Boolean(row.show_tax_fields);
  const goodsTotal = Number(row.subtotal) || 0;
  const discount = Number(row.discount_amount) || 0;
  const netSubtotal = roundMoney(goodsTotal - discount);
  const taxAmount = Number(row.tax_amount) || 0;
  const timbreAmount = Number(row.timbre_amount) || 0;
  const deliveryFee = Number(row.delivery_fee) || 0;
  const grandTotal = Number(row.grand_total) || roundMoney(netSubtotal + taxAmount + timbreAmount + deliveryFee);
  const expectedBudget = Number(row.expected_budget) || 0;

  const entry = {
    id: row.id,
    invoiceNumber: row.doc_number,
    displayName: row.display_name || row.doc_number,
    serialCode: row.serial_code || '',
    integrityCode: row.integrity_code || '',
    invoiceType: row.doc_kind,
    docType: row.doc_kind,
    docKind: row.doc_kind,
    status: row.status,
    showTaxFields,
    validUntil: row.valid_until || '',
    wholesaleZone: row.wholesale_zone || '',
    supplierName: row.supplier_name || '',
    expectedBudget,
    expectedBudgetFormatted: formatCurrency(expectedBudget, store.currency),
    budgetRemainingFormatted: formatCurrency(roundMoney(expectedBudget - grandTotal), store.currency),
    notes: row.notes || '',
    createdAt: row.created_at,
    typeLabel:
      row.doc_kind === 'devis'
        ? 'DEVIS / PROFORMA'
        : row.doc_kind === 'wholesale_prep'
          ? 'WHOLESALE PREP'
          : 'WHOLESALE INVOICE',
    isOrder: deliveryFee > 0,
    isReturn: false,
    customer:
      row.customer_name || b2bCustomer || row.supplier_name
        ? {
            name: row.customer_name || b2bCustomer?.name || row.supplier_name || '',
            phone: row.customer_phone || b2bCustomer?.phone || '',
            address:
              row.customer_address ||
              [b2bCustomer?.address, b2bCustomer?.commune, b2bCustomer?.wilaya].filter(Boolean).join(', '),
            rc: b2bCustomer?.rc || '',
            nif: b2bCustomer?.nif || '',
            nis: b2bCustomer?.nis || '',
            ai: b2bCustomer?.ai || '',
          }
        : null,
    singleBrandLogo: null,
    singleBrandName: null,
    mixedBrands: false,
    items: items.map((it, idx) => ({
      index: idx + 1,
      name: it.item_name || 'Item',
      unit: it.unit || 'قطعة',
      sku: it.barcode_or_sku || '',
      brandName: it.brand_name || '',
      brandLogo: it.brand_logo || '',
      quantity: Number(it.quantity) || 0,
      unitPrice: Number(it.unit_price) || 0,
      lineTotal: Number(it.line_total) || roundMoney((Number(it.unit_price) || 0) * (Number(it.quantity) || 0)),
      unitPriceFormatted: formatCurrency(it.unit_price, store.currency),
      lineTotalFormatted: formatCurrency(it.line_total, store.currency),
      checked: Boolean(it.checked),
      isManual: Boolean(it.is_manual),
      note: it.note || '',
    })),
    totals: {
      goodsTotal: netSubtotal,
      grossSubtotal: goodsTotal,
      discount,
      taxRate: Number(row.tax_rate) || 0,
      taxAmount,
      timbreAmount,
      deliveryFee,
      grandTotal,
      creditAmount: 0,
      paidAmount: 0,
      paymentMethod: row.payment_method || 'cash',
      amountReceived: null,
      changeDue: null,
      goodsTotalFormatted: formatCurrency(goodsTotal, store.currency),
      discountFormatted: formatCurrency(discount, store.currency),
      taxAmountFormatted: formatCurrency(taxAmount, store.currency),
      timbreAmountFormatted: formatCurrency(timbreAmount, store.currency),
      deliveryFeeFormatted: formatCurrency(deliveryFee, store.currency),
      grandTotalFormatted: formatCurrency(grandTotal, store.currency),
      creditAmountFormatted: formatCurrency(0, store.currency),
      paidAmountFormatted: formatCurrency(0, store.currency),
      amountInWordsAr: numberToArabicDzd(grandTotal),
      amountInWordsFr: numberToFrenchDzd(grandTotal),
    },
  };

  return {
    kind: 'invoices',
    docSource: 'custom',
    docLang: options.lang || row.doc_lang || store.invoiceDocLang || 'ar',
    title: options.title || entry.displayName || row.doc_number,
    paperSize,
    orientation: options.orientation === 'landscape' ? 'landscape' : 'portrait',
    margins: options.margins || null,
    scale: options.scale || null,
    template,
    store,
    invoices: [entry],
  };
}

function buildLabelsDocument(labelSpecs = [], options = {}) {
  const { getActivePromotion, resolveEffectivePrice } = require('../utils/pricing');
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };
  const getProd = db.prepare('SELECT id, name, barcode, sku, sell_price, unit, is_service FROM products WHERE id = ?');
  const labels = [];

  for (const spec of labelSpecs) {
    const prod = getProd.get(spec.product_id || spec.id);
    if (!prod) continue;
    const copies = Math.min(200, Math.max(1, Math.round(Number(spec.quantity || spec.qty) || 1)));
    const code = String(prod.barcode || prod.sku || prod.id.slice(0, 8).toUpperCase()).trim();
    const promo = !prod.is_service ? getActivePromotion(db, prod.id) : null;
    const pricing = resolveEffectivePrice(prod, promo);
    for (let i = 0; i < copies; i += 1) {
      labels.push({
        name: prod.name,
        code,
        price: pricing.effective_price,
        priceFormatted: formatCurrency(pricing.effective_price, store.currency),
        oldPriceFormatted: pricing.has_promo ? formatCurrency(pricing.regular_price, store.currency) : '',
        hasPromo: pricing.has_promo,
        discountPercent: pricing.discount_percent,
      });
    }
  }

  if (labels.length === 0) {
    throw new Error('لا توجد ملصقات صالحة للطباعة');
  }

  const allowedPapers = ['label_40x30', 'label_50x30', 'label_58x30', 'label_58x40', 'custom', 'a4'];
  const paperSize = allowedPapers.includes(options.paperSize) ? options.paperSize : 'label_58x30';
  const customWidthMm = Math.min(150, Math.max(20, Number(options.widthMm) || 50));
  const customHeightMm = Math.min(150, Math.max(15, Number(options.heightMm) || 30));

  return {
    kind: 'labels',
    title: `Barcode Labels (${labels.length})`,
    paperSize,
    customWidthMm,
    customHeightMm,
    store,
    labels,
  };
}

function buildPromoPosterDocument(productId, options = {}) {
  const { getActivePromotion, resolveEffectivePrice } = require('../utils/pricing');
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };
  const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(String(productId || ''));
  if (!prod) throw new Error('المنتج غير موجود');

  const promo = !prod.is_service ? getActivePromotion(db, prod.id) : null;
  const pricing = resolveEffectivePrice(prod, promo);

  const regularPrice = pricing.regular_price;
  const newPrice = pricing.has_promo ? pricing.effective_price : Number(options.promoPrice || prod.sell_price);
  const effectiveOldPrice = regularPrice > newPrice ? regularPrice : Number(options.oldPrice || regularPrice);
  const discountPercent =
    effectiveOldPrice > newPrice && effectiveOldPrice > 0
      ? Math.round(((effectiveOldPrice - newPrice) / effectiveOldPrice) * 100)
      : pricing.discount_percent || 0;

  return {
    kind: 'promo_poster',
    title: `Promo Poster — ${prod.name}`,
    paperSize: options.paperSize === 'a5' ? 'a5' : 'a4',
    template: options.template || 'otts',
    store,
    poster: {
      headline: String(options.headline || promo?.title || 'عرض خاص لفترة محدودة').trim(),
      productName: prod.name,
      category: prod.category || '',
      barcode: String(prod.barcode || prod.sku || '').trim(),
      unit: prod.unit || 'قطعة',
      oldPrice: effectiveOldPrice,
      newPrice,
      oldPriceFormatted: effectiveOldPrice > newPrice ? formatCurrency(effectiveOldPrice, store.currency) : '',
      newPriceFormatted: formatCurrency(newPrice, store.currency),
      discountPercent,
      endsAt: String(options.endsAt || promo?.ends_at || '').trim(),
    },
  };
}

function buildStockReportDocument(scope = 'all', options = {}) {
  const { buildStockReportData } = require('../controllers/inventoryController');
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };
  const data = buildStockReportData(scope);
  return {
    kind: 'stock_report',
    title: `Stock Report (${scope})`,
    paperSize: 'a4',
    store,
    report: {
      ...data,
      scopeLabel:
        scope === 'out'
          ? 'تقرير المنتجات النافدة من المخزون'
          : scope === 'low'
            ? 'تقرير تنبيهات انخفاض المخزون'
            : 'تقرير المخزون الشامل',
      totalCostFormatted: formatCurrency(data.summary.totalCostValue, store.currency),
      totalRetailFormatted: formatCurrency(data.summary.totalRetailValue, store.currency),
      potentialProfitFormatted: formatCurrency(data.summary.potentialProfit, store.currency),
      items: data.items.map((it) => ({
        ...it,
        buyFormatted: formatCurrency(it.buy_price, store.currency),
        sellFormatted: formatCurrency(it.effective_sell_price, store.currency),
        costValueFormatted: formatCurrency(it.cost_value, store.currency),
      })),
    },
  };
}

function buildZReportDocument(date, options = {}) {
  const targetDate = date || toLocalIsoDate();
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
    credit: { count: 0, total: 0, received: 0, change: 0 },
  };

  const totals = {
    sell: 0,
    buy: 0,
    discount: 0,
    tax: 0,
    timbre: 0,
    delivery: 0,
    credit: 0,
    returns: 0,
    collected: 0,
    items: 0,
    invoices: invoices.length,
  };

  for (const inv of invoices) {
    const invSell = Number(inv.total_sell_amount) || 0;
    const invTax = Number(inv.tax_amount) || 0;
    const invTimbre = Number(inv.timbre_amount) || 0;
    const invDel = Number(inv.delivery_fee) || 0;
    const invTotal = roundMoney(invSell + invTax + invTimbre + invDel);
    const invCredit = Number(inv.credit_amount) || 0;
    const paidPart = roundMoney(invTotal - invCredit);

    if (inv.doc_type === 'return') {
      totals.returns = roundMoney(totals.returns + Math.abs(invTotal));
    }

    const mKey = methods[inv.payment_method] ? inv.payment_method : 'cash';
    methods[mKey].count += 1;
    methods[mKey].total = roundMoney(methods[mKey].total + paidPart);
    methods[mKey].received = roundMoney(methods[mKey].received + (Number(inv.amount_received) || 0));
    methods[mKey].change = roundMoney(methods[mKey].change + (Number(inv.change_due) || 0));

    if (invCredit !== 0) {
      methods.credit.total = roundMoney(methods.credit.total + invCredit);
      if (mKey !== 'credit') methods.credit.count += 1;
    }

    totals.sell = roundMoney(totals.sell + invSell);
    totals.buy = roundMoney(totals.buy + (Number(inv.total_buy_amount) || 0));
    totals.discount = roundMoney(totals.discount + (Number(inv.discount_amount) || 0));
    totals.tax = roundMoney(totals.tax + invTax);
    totals.timbre = roundMoney(totals.timbre + invTimbre);
    totals.delivery = roundMoney(totals.delivery + invDel);
    totals.credit = roundMoney(totals.credit + invCredit);
    totals.collected = roundMoney(totals.collected + paidPart);
  }

  const debtCashRows = db
    .prepare(
      `SELECT payment_method, COALESCE(SUM(amount), 0) AS total
       FROM customer_payments
       WHERE status = 'active'
         AND affects_shift = 1
         AND created_at >= ? AND created_at <= ?
       GROUP BY payment_method`
    )
    .all(`${targetDate} 00:00:00`, `${targetDate} 23:59:59`);

  let debtCashCollected = 0;
  for (const r of debtCashRows) {
    if (r.payment_method === 'cash') debtCashCollected += Number(r.total) || 0;
  }

  const itemRows = db
    .prepare(
      `SELECT COALESCE(SUM(ii.quantity), 0) AS c FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.created_at >= ? AND i.created_at <= ?`
    )
    .get(`${targetDate} 00:00:00`, `${targetDate} 23:59:59`);

  totals.items = Number(itemRows?.c) || 0;
  totals.profit = roundMoney(totals.sell - totals.buy);
  const netCashInDrawer = roundMoney(methods.cash.total + debtCashCollected);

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
      taxFormatted: formatCurrency(totals.tax, store.currency),
      timbreFormatted: formatCurrency(totals.timbre, store.currency),
      deliveryFormatted: formatCurrency(totals.delivery, store.currency),
      returnsFormatted: formatCurrency(totals.returns, store.currency),
      creditFormatted: formatCurrency(totals.credit, store.currency),
      collectedFormatted: formatCurrency(totals.collected, store.currency),
      buyFormatted: formatCurrency(totals.buy, store.currency),
      profitFormatted: formatCurrency(totals.profit, store.currency),
      cashInvoices: methods.cash.count,
      cashTotalFormatted: formatCurrency(methods.cash.total, store.currency),
      cardTotalFormatted: formatCurrency(methods.card.total, store.currency),
      baridimobTotalFormatted: formatCurrency(methods.baridimob.total, store.currency),
      chequeTotalFormatted: formatCurrency(methods.cheque.total, store.currency),
      debtCashFormatted: formatCurrency(debtCashCollected, store.currency),
      cashReceivedFormatted: formatCurrency(methods.cash.received, store.currency),
      cashChangeFormatted: formatCurrency(methods.cash.change, store.currency),
      cashDrawerFormatted: formatCurrency(Math.max(0, netCashInDrawer), store.currency),
    },
  };
}

const EVENT_TYPE_LABELS_AR = {
  sale_cash: 'بيع نقداً',
  sale_card: 'بيع بطاقة',
  sale_baridimob: 'بيع بريدي موب',
  sale_cheque: 'بيع شيك',
  sale_credit: 'بيع بالآجل',
  return: 'مرتجع',
  purchase_cash: 'توريد نقداً',
  purchase_credit: 'توريد بالآجل',
  payment: 'دفعة تسديد',
  payment_void: 'إلغاء دفعة',
  payment_edit: 'تعديل دفعة',
  adjustment_debit: 'تسوية مدينة (+)',
  adjustment_credit: 'تسوية دائنة (-)',
  profile_updated: 'تعديل الملف',
  loyalty_redeem: 'استبدال نقاط',
};

const PAY_METHOD_LABELS_AR = {
  cash: 'نقداً',
  card: 'بطاقة بنكية',
  baridimob: 'بريدي موب',
  cheque: 'شيك',
  credit: 'آجل',
};

function buildEntityLedgerStatement(entityType, entityId, options = {}) {
  const isCust = entityType === 'customer';
  const table = isCust ? 'customers' : 'suppliers';
  const histTable = isCust ? 'client_history' : 'supplier_history';
  const fkCol = isCust ? 'customer_id' : 'supplier_id';
  const { getCustomerBalanceSummary, getSupplierBalanceSummary } = require('../utils/ledger');

  const entity = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(entityId);
  if (!entity) throw new Error(isCust ? 'Customer not found' : 'Supplier not found');
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };
  const bal = isCust ? getCustomerBalanceSummary(db, entity.id) : getSupplierBalanceSummary(db, entity.id);

  const where = [`${fkCol} = ?`];
  const params = [entity.id];
  if (options.from) {
    where.push('created_at >= ?');
    params.push(`${options.from} 00:00:00`);
  }
  if (options.to) {
    where.push('created_at <= ?');
    params.push(`${options.to} 23:59:59`);
  }

  const ledgerRows = db
    .prepare(
      `SELECT * FROM ${histTable}
       WHERE ${where.join(' AND ')}
       ORDER BY created_at ASC, rowid ASC
       LIMIT 300`
    )
    .all(...params);

  const ledger = ledgerRows.map((h) => ({
    date: String(h.created_at || '').slice(0, 16),
    typeLabel: EVENT_TYPE_LABELS_AR[h.event_type] || h.event_type,
    refNumber: h.ref_number || '—',
    debit: Number(h.debit) || 0,
    credit: Number(h.credit) || 0,
    debitFormatted: Number(h.debit) > 0 ? formatCurrency(h.debit, store.currency) : '—',
    creditFormatted: Number(h.credit) > 0 ? formatCurrency(h.credit, store.currency) : '—',
    balanceBeforeFormatted: formatCurrency(h.balance_before || 0, store.currency),
    balanceAfterFormatted: formatCurrency(h.balance_after || 0, store.currency),
    note: h.note || '',
  }));

  const due = isCust ? bal.balance_due : bal.debt_balance;
  const totalVolume = isCust ? bal.total_spent : bal.total_purchased;
  const totalCredit = isCust ? bal.credit_total : bal.credit_purchased;
  const totalPaid = isCust ? bal.paid_total : bal.total_settlements;

  return {
    kind: isCust ? 'customer_statement' : 'supplier_statement',
    title: `${isCust ? 'كشف حساب زبون' : 'كشف حساب مورد'} — ${entity.name}`,
    paperSize: options.paperSize || 'a4',
    store,
    statement: {
      entityType,
      generatedAt: toLocalIsoDate(),
      dateRange: options.from || options.to ? `${options.from || '…'} ← ${options.to || '…'}` : 'كل الحركات',
      entity: {
        code: entity.code || '',
        name: entity.name,
        phone: [entity.phone, entity.phone2].filter(Boolean).join(' / '),
        contactPerson: entity.contact_person || '',
        bankAccount: entity.bank_account || '',
        address: [entity.address, entity.commune, entity.wilaya].filter(Boolean).join(', '),
        rc: entity.rc || '',
        nif: entity.nif || '',
        nis: entity.nis || '',
        ai: entity.ai || '',
        loyaltyPoints: Number(entity.loyalty_points) || 0,
      },
      // Legacy alias preserved for any existing code paths
      customer: {
        name: entity.name,
        phone: entity.phone || '',
        address: [entity.address, entity.commune, entity.wilaya].filter(Boolean).join(', '),
        rc: entity.rc || '',
        nif: entity.nif || '',
        nis: entity.nis || '',
        loyaltyPoints: Number(entity.loyalty_points) || 0,
      },
      totalVolumeFormatted: formatCurrency(totalVolume, store.currency),
      creditTotalFormatted: formatCurrency(totalCredit, store.currency),
      paidTotalFormatted: formatCurrency(totalPaid, store.currency),
      balanceDueFormatted: formatCurrency(due, store.currency),
      advanceBalanceFormatted: formatCurrency(bal.advance_balance, store.currency),
      netBalance: bal.net_balance,
      netBalanceLabel:
        bal.net_balance > 0
          ? isCust
            ? 'دين مستحق على الزبون'
            : 'دين مستحق للمورد'
          : bal.net_balance < 0
            ? isCust
              ? 'رصيد دائن / تسبيق للزبون'
              : 'رصيد تسبيق لنا لدى المورد'
            : 'الحساب مصفّى (0 دج)',
      netBalanceAbsFormatted: formatCurrency(Math.abs(bal.net_balance), store.currency),
      ledger,
    },
  };
}

function buildCustomerStatementDocument(customerId, options = {}) {
  return buildEntityLedgerStatement('customer', customerId, options);
}

function buildSupplierStatementDocument(supplierId, options = {}) {
  return buildEntityLedgerStatement('supplier', supplierId, options);
}

function buildPaymentReceiptDocument(entityType, paymentId, options = {}) {
  const isCust = entityType === 'customer';
  const payTable = isCust ? 'customer_payments' : 'supplier_payments';
  const entTable = isCust ? 'customers' : 'suppliers';
  const fkCol = isCust ? 'customer_id' : 'supplier_id';
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };

  const pay = db.prepare(`SELECT * FROM ${payTable} WHERE id = ?`).get(paymentId);
  if (!pay) throw new Error('Payment receipt not found');
  const entity = db.prepare(`SELECT * FROM ${entTable} WHERE id = ?`).get(pay[fkCol]);
  if (!entity) throw new Error(isCust ? 'Customer not found' : 'Supplier not found');

  let allocations = [];
  try {
    allocations = JSON.parse(pay.allocations_json || '[]');
  } catch {
    allocations = [];
  }

  const balBefore = Number(pay.balance_before) || 0;
  const balAfter = Number(pay.balance_after) || 0;

  return {
    kind: 'payment_receipt',
    title: `${isCust ? 'وصل استلام دفعة' : 'وصل تسديد مورد'} — ${pay.receipt_number || pay.id.slice(0, 8)}`,
    paperSize: options.paperSize || 'thermal_80',
    store,
    receipt: {
      entityType,
      titleAr: isCust ? 'وصل استلام دفعة (تسوية حساب)' : 'وصل تسديد لمورد',
      receiptNumber: pay.receipt_number || pay.id.slice(0, 8).toUpperCase(),
      status: pay.status || 'active',
      voidReason: pay.void_reason || '',
      date: pay.created_at || toLocalIsoDate(),
      entityCode: entity.code || '',
      entityName: entity.name,
      entityPhone: entity.phone || '',
      amountFormatted: formatCurrency(pay.amount || 0, store.currency),
      methodLabel: PAY_METHOD_LABELS_AR[pay.payment_method] || pay.payment_method,
      balanceBeforeFormatted: formatCurrency(balBefore, store.currency),
      balanceAfterFormatted:
        balAfter < 0
          ? `${formatCurrency(Math.abs(balAfter), store.currency)} (تسبيق)`
          : formatCurrency(balAfter, store.currency),
      note: pay.note || '',
      createdBy: pay.created_by || '',
      allocations: allocations.map((a) => ({
        docNumber: a.invoice_number || a.purchase_number || '—',
        amountFormatted: formatCurrency(a.amount || 0, store.currency),
        modeLabel: a.mode === 'manual' ? 'محدد' : 'FIFO',
      })),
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
  buildCustomDocumentModel,
  buildCustomerStatementDocument,
  buildSupplierStatementDocument,
  buildPaymentReceiptDocument,
  buildInvoicesDocument,
  buildLabelsDocument,
  buildPromoPosterDocument,
  buildStockReportDocument,
  buildZReportDocument,
  buildTestDocument,
  formatCurrency,
  getStoreProfile,
};
