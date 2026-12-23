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
       WHERE created_at >= ? AND created_at <= ?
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

function buildCustomerStatementDocument(customerId, options = {}) {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
  if (!customer) throw new Error('Customer not found');
  const store = { ...getStoreProfile(), ...(options.storeOverride || {}) };

  const invoices = db
    .prepare(
      `SELECT id, invoice_number, doc_type, total_sell_amount, tax_amount, timbre_amount, delivery_fee, credit_amount, paid_amount, payment_method, created_at
       FROM invoices WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100`
    )
    .all(customerId);

  const payments = db
    .prepare(
      `SELECT id, amount, payment_method, note, created_at
       FROM customer_payments WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100`
    )
    .all(customerId);

  const creditTotal = roundMoney(invoices.reduce((s, i) => s + (Number(i.credit_amount) || 0), 0));
  const paidTotal = roundMoney(payments.reduce((s, p) => s + (Number(p.amount) || 0), 0));
  const balanceDue = roundMoney(Math.max(0, creditTotal - paidTotal));

  return {
    kind: 'customer_statement',
    title: `Account Statement — ${customer.name}`,
    paperSize: options.paperSize || 'a4',
    store,
    statement: {
      generatedAt: toLocalIsoDate(),
      customer: {
        name: customer.name,
        phone: customer.phone || '',
        address: [customer.address, customer.commune, customer.wilaya].filter(Boolean).join(', '),
        rc: customer.rc || '',
        nif: customer.nif || '',
        nis: customer.nis || '',
        loyaltyPoints: Number(customer.loyalty_points) || 0,
      },
      creditTotalFormatted: formatCurrency(creditTotal, store.currency),
      paidTotalFormatted: formatCurrency(paidTotal, store.currency),
      balanceDueFormatted: formatCurrency(balanceDue, store.currency),
      invoices: invoices.map((i) => {
        const gTotal = roundMoney(
          (Number(i.total_sell_amount) || 0) +
            (Number(i.tax_amount) || 0) +
            (Number(i.timbre_amount) || 0) +
            (Number(i.delivery_fee) || 0)
        );
        return {
          invoiceNumber: i.invoice_number,
          date: i.created_at,
          docType: i.doc_type,
          totalFormatted: formatCurrency(gTotal, store.currency),
          creditFormatted: formatCurrency(i.credit_amount || 0, store.currency),
        };
      }),
      payments: payments.map((p) => ({
        date: p.created_at,
        method: p.payment_method,
        note: p.note || '',
        amountFormatted: formatCurrency(p.amount, store.currency),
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
  buildInvoicesDocument,
  buildLabelsDocument,
  buildPromoPosterDocument,
  buildStockReportDocument,
  buildZReportDocument,
  buildTestDocument,
  formatCurrency,
  getStoreProfile,
};
