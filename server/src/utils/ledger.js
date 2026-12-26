'use strict';

const { randomUUID } = require('crypto');
const { roundMoney, toLocalIsoDate } = require('./fiscal');

const ALLOWED_AVATAR_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_CHARS = 650 * 1024;
const MAX_THUMB_CHARS = 64 * 1024;
const HISTORY_SNAPSHOT_LIMIT = 20;

const VALID_PAY_METHODS = new Set(['cash', 'card', 'baridimob', 'cheque']);

function sanitizeAvatarDataUrl(raw, maxLen = MAX_AVATAR_CHARS) {
  if (raw === undefined || raw === null) return '';
  const str = String(raw).trim();
  if (!str) return '';
  if (str.length > maxLen) {
    throw new Error('حجم صورة البروفايل كبير جداً بعد الضغط');
  }
  if (!ALLOWED_AVATAR_RE.test(str)) {
    throw new Error('تنسيق صورة البروفايل غير مدعوم (المسموح فقط: JPG, PNG, WebP)');
  }
  return str;
}

function nowLocalTs(db) {
  return db.prepare("SELECT datetime('now', 'localtime') AS ts").get().ts;
}

function runImmediate(db, fn) {
  if (db.inTransaction) return fn();
  return db.transaction(fn).immediate();
}

function allocateCounter(db, counterKey) {
  db.prepare(
    `INSERT INTO invoice_counters (counter_key, last_seq, updated_at)
     VALUES (?, 1, datetime('now', 'localtime'))
     ON CONFLICT(counter_key) DO UPDATE SET
       last_seq = last_seq + 1,
       updated_at = datetime('now', 'localtime')`
  ).run(counterKey);
  return db.prepare('SELECT last_seq FROM invoice_counters WHERE counter_key = ?').get(counterKey).last_seq;
}

function nextEntityCode(db, entityType) {
  const isCust = entityType === 'customer';
  const counterKey = isCust ? 'customer_code' : 'supplier_code';
  const prefix = isCust ? 'CL' : 'FR';
  const table = isCust ? 'customers' : 'suppliers';

  // Ensure counter starts at least at existing max numeric code
  const existingCounter = db.prepare('SELECT last_seq FROM invoice_counters WHERE counter_key = ?').get(counterKey);
  if (!existingCounter) {
    const rows = db.prepare(`SELECT code FROM ${table} WHERE code LIKE ?`).all(`${prefix}-%`);
    let maxNum = 0;
    for (const r of rows) {
      const n = Number(String(r.code).slice(prefix.length + 1));
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
    if (maxNum > 0) {
      db.prepare(
        `INSERT OR IGNORE INTO invoice_counters (counter_key, last_seq, updated_at)
         VALUES (?, ?, datetime('now', 'localtime'))`
      ).run(counterKey, maxNum);
    }
  }

  let candidate;
  for (let i = 0; i < 20; i += 1) {
    const seq = allocateCounter(db, counterKey);
    candidate = `${prefix}-${String(seq).padStart(4, '0')}`;
    const exists = db.prepare(`SELECT 1 FROM ${table} WHERE code = ? LIMIT 1`).get(candidate);
    if (!exists) return candidate;
  }
  return `${prefix}-${Date.now().toString().slice(-6)}`;
}

function nextPaymentReceiptNumber(db, entityType) {
  const datePart = toLocalIsoDate().replace(/-/g, '');
  const prefix = entityType === 'customer' ? 'PAY' : 'SPAY';
  const counterKey = `${prefix.toLowerCase()}_${datePart}`;
  const seq = allocateCounter(db, counterKey);
  return `${prefix}-${datePart}-${String(seq).padStart(4, '0')}`;
}

function logAudit(db, action, entityType, entityId, actorUser, details = {}) {
  try {
    const enriched = {
      ...details,
      actor_id: actorUser?.id || '',
      actor_name: actorUser?.full_name || actorUser?.username || '',
      actor_role: actorUser?.role || '',
    };
    db.prepare(
      `INSERT INTO audit_logs (id, action, entity_type, entity_id, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))`
    ).run(randomUUID(), action, entityType, String(entityId || ''), JSON.stringify(enriched));
  } catch (err) {
    console.warn('Audit log write warning:', err.message);
  }
}

function syncHistorySnapshotColumn(db, entityType, entityId) {
  const isCust = entityType === 'customer';
  const historyTable = isCust ? 'client_history' : 'supplier_history';
  const fkCol = isCust ? 'customer_id' : 'supplier_id';
  const targetTable = isCust ? 'customers' : 'suppliers';
  const jsonCol = isCust ? 'client_history' : 'supplier_history';

  const recent = db
    .prepare(
      `SELECT id, event_type, ref_number, amount, debit, credit, balance_before, balance_after, payment_method, note, created_by, created_at
       FROM ${historyTable}
       WHERE ${fkCol} = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT ${HISTORY_SNAPSHOT_LIMIT}`
    )
    .all(entityId);

  db.prepare(`UPDATE ${targetTable} SET ${jsonCol} = ? WHERE id = ?`).run(
    JSON.stringify(recent),
    entityId
  );
}

function appendHistoryEvent(db, entityType, payload) {
  const isCust = entityType === 'customer';
  const historyTable = isCust ? 'client_history' : 'supplier_history';
  const fkCol = isCust ? 'customer_id' : 'supplier_id';
  const id = payload.id || randomUUID();
  const createdAt = payload.created_at || nowLocalTs(db);

  db.prepare(
    `INSERT INTO ${historyTable} (
       id, ${fkCol}, event_type, ref_type, ref_id, ref_number,
       amount, debit, credit, balance_before, balance_after,
       payment_method, note, meta_json, created_by, created_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    payload.entity_id,
    payload.event_type,
    payload.ref_type || '',
    payload.ref_id || '',
    payload.ref_number || '',
    roundMoney(payload.amount || 0),
    roundMoney(payload.debit || 0),
    roundMoney(payload.credit || 0),
    roundMoney(payload.balance_before || 0),
    roundMoney(payload.balance_after || 0),
    payload.payment_method || '',
    String(payload.note || '').trim(),
    JSON.stringify(payload.meta || {}),
    payload.created_by || '',
    createdAt
  );

  if (!payload.skipSnapshotSync) {
    syncHistorySnapshotColumn(db, entityType, payload.entity_id);
  }
  return id;
}

/**
 * Computes two-way customer balance:
 * net_balance > 0 => customer owes store (balance_due)
 * net_balance < 0 => store owes customer / advance deposit (advance_balance)
 */
function getCustomerBalanceSummary(db, customerId) {
  const invAgg = db
    .prepare(
      `SELECT
         COUNT(*) AS invoice_count,
         COALESCE(SUM(CASE WHEN doc_type = 'sale' THEN total_sell_amount + tax_amount + timbre_amount + COALESCE(delivery_fee, 0) ELSE 0 END), 0) AS total_spent,
         COALESCE(SUM(CASE WHEN credit_amount > 0 THEN credit_amount ELSE 0 END), 0) AS gross_credit_sales,
         COALESCE(SUM(CASE WHEN credit_amount < 0 THEN ABS(credit_amount) ELSE 0 END), 0) AS credit_returns,
         COALESCE(SUM(credit_amount), 0) AS credit_total
       FROM invoices
       WHERE customer_id = ?`
    )
    .get(customerId);

  const payAgg = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS paid_total, COUNT(*) AS payment_count
       FROM customer_payments
       WHERE customer_id = ? AND status = 'active'`
    )
    .get(customerId);

  const adjAgg = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount ELSE 0 END), 0) AS adj_debit,
         COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE 0 END), 0) AS adj_credit
       FROM ledger_adjustments
       WHERE entity_type = 'customer' AND entity_id = ? AND status = 'active'`
    )
    .get(customerId);

  const creditTotal = roundMoney(invAgg?.credit_total || 0);
  const grossCredit = roundMoney(invAgg?.gross_credit_sales || 0);
  const creditReturns = roundMoney(invAgg?.credit_returns || 0);
  const paidTotal = roundMoney(payAgg?.paid_total || 0);
  const adjDebit = roundMoney(adjAgg?.adj_debit || 0);
  const adjCredit = roundMoney(adjAgg?.adj_credit || 0);

  const netBalance = roundMoney(creditTotal + adjDebit - paidTotal - adjCredit);
  const balanceDue = netBalance > 0 ? netBalance : 0;
  const advanceBalance = netBalance < 0 ? roundMoney(Math.abs(netBalance)) : 0;

  return {
    invoice_count: Number(invAgg?.invoice_count) || 0,
    payment_count: Number(payAgg?.payment_count) || 0,
    total_spent: roundMoney(invAgg?.total_spent || 0),
    gross_credit_sales: grossCredit,
    credit_returns: creditReturns,
    credit_total: creditTotal,
    paid_total: paidTotal,
    adj_debit: adjDebit,
    adj_credit: adjCredit,
    net_balance: netBalance,
    balance_due: balanceDue,
    advance_balance: advanceBalance,
  };
}

/**
 * Computes two-way supplier balance:
 * net_balance > 0 => store owes supplier (debt_balance)
 * net_balance < 0 => supplier owes store / advance deposit (advance_balance)
 */
function getSupplierBalanceSummary(db, supplierId) {
  const purAgg = db
    .prepare(
      `SELECT
         COUNT(*) AS purchases_count,
         COALESCE(SUM(total_amount), 0) AS total_purchased,
         COALESCE(SUM(initial_paid_amount), 0) AS total_initial_paid,
         COALESCE(SUM(MAX(0, total_amount - initial_paid_amount)), 0) AS credit_purchased
       FROM purchases
       WHERE supplier_id = ?`
    )
    .get(supplierId);

  const payAgg = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total_settlements, COUNT(*) AS payment_count
       FROM supplier_payments
       WHERE supplier_id = ? AND status = 'active'`
    )
    .get(supplierId);

  const adjAgg = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount ELSE 0 END), 0) AS adj_debit,
         COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE 0 END), 0) AS adj_credit
       FROM ledger_adjustments
       WHERE entity_type = 'supplier' AND entity_id = ? AND status = 'active'`
    )
    .get(supplierId);

  const totalPurchased = roundMoney(purAgg?.total_purchased || 0);
  const totalInitialPaid = roundMoney(purAgg?.total_initial_paid || 0);
  const creditPurchased = roundMoney(purAgg?.credit_purchased || 0);
  const totalSettlements = roundMoney(payAgg?.total_settlements || 0);
  const adjDebit = roundMoney(adjAgg?.adj_debit || 0);
  const adjCredit = roundMoney(adjAgg?.adj_credit || 0);

  const totalPaid = roundMoney(totalInitialPaid + totalSettlements);
  const netBalance = roundMoney(creditPurchased + adjDebit - totalSettlements - adjCredit);
  const debtBalance = netBalance > 0 ? netBalance : 0;
  const advanceBalance = netBalance < 0 ? roundMoney(Math.abs(netBalance)) : 0;

  return {
    purchases_count: Number(purAgg?.purchases_count) || 0,
    payment_count: Number(payAgg?.payment_count) || 0,
    total_purchased: totalPurchased,
    total_initial_paid: totalInitialPaid,
    credit_purchased: creditPurchased,
    total_settlements: totalSettlements,
    total_paid: totalPaid,
    adj_debit: adjDebit,
    adj_credit: adjCredit,
    net_balance: netBalance,
    debt_balance: debtBalance,
    advance_balance: advanceBalance,
  };
}

/**
 * Recomputes invoices.credit_settled_amount for a customer purely from active sources:
 * Pool = active customer_payments + active credit adjustments + credit returns.
 * Honours explicit target invoice_id on payments first, then allocates remainder FIFO.
 */
function recomputeCustomerAllocations(db, customerId) {
  const creditInvoices = db
    .prepare(
      `SELECT id, invoice_number, credit_amount, created_at, rowid
       FROM invoices
       WHERE customer_id = ? AND doc_type = 'sale' AND credit_amount > 0
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(customerId);

  const settledMap = new Map();
  for (const inv of creditInvoices) settledMap.set(inv.id, 0);

  const returnsTotal = roundMoney(
    db
      .prepare(
        `SELECT COALESCE(SUM(ABS(credit_amount)), 0) AS t
         FROM invoices
         WHERE customer_id = ? AND credit_amount < 0`
      )
      .get(customerId).t
  );

  const adjCreditTotal = roundMoney(
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS t
         FROM ledger_adjustments
         WHERE entity_type = 'customer' AND entity_id = ? AND direction = 'credit' AND status = 'active'`
      )
      .get(customerId).t
  );

  const payments = db
    .prepare(
      `SELECT id, invoice_id, amount, created_at, rowid
       FROM customer_payments
       WHERE customer_id = ? AND status = 'active'
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(customerId);

  // First pass: apply targeted payments to their chosen invoice
  let generalPool = roundMoney(returnsTotal + adjCreditTotal);
  const paymentDeltaMap = new Map();

  for (const p of payments) {
    let amt = roundMoney(p.amount || 0);
    if (amt <= 0) continue;
    const allocs = [];
    if (p.invoice_id && settledMap.has(p.invoice_id)) {
      const inv = creditInvoices.find((i) => i.id === p.invoice_id);
      const current = settledMap.get(inv.id) || 0;
      const room = roundMoney(Math.max(0, Number(inv.credit_amount) - current));
      const applied = roundMoney(Math.min(room, amt));
      if (applied > 0) {
        settledMap.set(inv.id, roundMoney(current + applied));
        allocs.push({ invoice_id: inv.id, invoice_number: inv.invoice_number, amount: applied });
        amt = roundMoney(amt - applied);
      }
    }
    if (amt > 0) {
      generalPool = roundMoney(generalPool + amt);
    }
    paymentDeltaMap.set(p.id, { allocs, unallocated: amt });
  }

  // Second pass: allocate general pool FIFO across remaining invoice balances
  const poolAllocations = [];
  for (const inv of creditInvoices) {
    if (generalPool <= 0.001) break;
    const current = settledMap.get(inv.id) || 0;
    const room = roundMoney(Math.max(0, Number(inv.credit_amount) - current));
    if (room <= 0.001) continue;
    const applied = roundMoney(Math.min(room, generalPool));
    settledMap.set(inv.id, roundMoney(current + applied));
    poolAllocations.push({ invoice_id: inv.id, invoice_number: inv.invoice_number, amount: applied });
    generalPool = roundMoney(generalPool - applied);
  }

  const updInv = db.prepare('UPDATE invoices SET credit_settled_amount = ? WHERE id = ?');
  for (const inv of creditInvoices) {
    updInv.run(roundMoney(settledMap.get(inv.id) || 0), inv.id);
  }

  return {
    creditInvoices: creditInvoices.map((inv) => ({
      ...inv,
      credit_settled_amount: roundMoney(settledMap.get(inv.id) || 0),
      remaining: roundMoney(Math.max(0, Number(inv.credit_amount) - (settledMap.get(inv.id) || 0))),
    })),
    unallocatedAdvance: roundMoney(Math.max(0, generalPool)),
    poolAllocations,
    paymentDeltaMap,
  };
}

/**
 * Recomputes purchases.paid_amount for a supplier purely from initial_paid_amount + active supplier_payments + credit adjustments.
 */
function recomputeSupplierAllocations(db, supplierId) {
  const purchases = db
    .prepare(
      `SELECT id, purchase_number, total_amount, initial_paid_amount, created_at, rowid
       FROM purchases
       WHERE supplier_id = ?
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(supplierId);

  const settledMap = new Map();
  for (const pur of purchases) {
    settledMap.set(pur.id, 0);
  }

  const adjCreditTotal = roundMoney(
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS t
         FROM ledger_adjustments
         WHERE entity_type = 'supplier' AND entity_id = ? AND direction = 'credit' AND status = 'active'`
      )
      .get(supplierId).t
  );

  const payments = db
    .prepare(
      `SELECT id, purchase_id, amount, created_at, rowid
       FROM supplier_payments
       WHERE supplier_id = ? AND status = 'active'
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(supplierId);

  let generalPool = adjCreditTotal;

  for (const p of payments) {
    let amt = roundMoney(p.amount || 0);
    if (amt <= 0) continue;
    if (p.purchase_id && settledMap.has(p.purchase_id)) {
      const pur = purchases.find((x) => x.id === p.purchase_id);
      const debtCap = roundMoney(Math.max(0, Number(pur.total_amount) - Number(pur.initial_paid_amount || 0)));
      const current = settledMap.get(pur.id) || 0;
      const room = roundMoney(Math.max(0, debtCap - current));
      const applied = roundMoney(Math.min(room, amt));
      if (applied > 0) {
        settledMap.set(pur.id, roundMoney(current + applied));
        amt = roundMoney(amt - applied);
      }
    }
    if (amt > 0) generalPool = roundMoney(generalPool + amt);
  }

  for (const pur of purchases) {
    if (generalPool <= 0.001) break;
    const debtCap = roundMoney(Math.max(0, Number(pur.total_amount) - Number(pur.initial_paid_amount || 0)));
    const current = settledMap.get(pur.id) || 0;
    const room = roundMoney(Math.max(0, debtCap - current));
    if (room <= 0.001) continue;
    const applied = roundMoney(Math.min(room, generalPool));
    settledMap.set(pur.id, roundMoney(current + applied));
    generalPool = roundMoney(generalPool - applied);
  }

  const updPur = db.prepare('UPDATE purchases SET paid_amount = ? WHERE id = ?');
  for (const pur of purchases) {
    const nextPaid = roundMoney(
      Math.min(Number(pur.total_amount) || 0, (Number(pur.initial_paid_amount) || 0) + (settledMap.get(pur.id) || 0))
    );
    updPur.run(nextPaid, pur.id);
  }

  return {
    purchases: purchases.map((pur) => {
      const nextPaid = roundMoney(
        Math.min(Number(pur.total_amount) || 0, (Number(pur.initial_paid_amount) || 0) + (settledMap.get(pur.id) || 0))
      );
      return {
        ...pur,
        paid_amount: nextPaid,
        remaining: roundMoney(Math.max(0, Number(pur.total_amount) - nextPaid)),
      };
    }),
    unallocatedAdvance: roundMoney(Math.max(0, generalPool)),
  };
}

/**
 * Computes FIFO allocation breakdown specifically for a single new payment of `amount`.
 */
function previewFifoDelta(openDocs, amount, targetDocId = null, idKey = 'id', numKey = 'invoice_number') {
  let rem = roundMoney(amount);
  const allocations = [];

  if (targetDocId) {
    const hit = openDocs.find((d) => d[idKey] === targetDocId);
    if (hit && hit.remaining > 0.001) {
      const take = roundMoney(Math.min(hit.remaining, rem));
      if (take > 0) {
        allocations.push({ [idKey]: hit[idKey], [numKey]: hit[numKey], amount: take, mode: 'manual' });
        rem = roundMoney(rem - take);
      }
    }
  }

  for (const d of openDocs) {
    if (rem <= 0.001) break;
    if (targetDocId && d[idKey] === targetDocId) continue;
    if (d.remaining <= 0.001) continue;
    const take = roundMoney(Math.min(d.remaining, rem));
    if (take > 0) {
      allocations.push({ [idKey]: d[idKey], [numKey]: d[numKey], amount: take, mode: 'fifo' });
      rem = roundMoney(rem - take);
    }
  }

  return { allocations, advance_amount: roundMoney(Math.max(0, rem)) };
}

function recordCustomerPaymentInTx(db, customerId, payload = {}, actorUser = null) {
  return runImmediate(db, () => {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    if (!customer) {
      const e = new Error('الزبون غير موجود');
      e.status = 404;
      throw e;
    }

    const amount = roundMoney(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('مبلغ الدفعة يجب أن يكون أكبر من 0');
    }

    const paymentMethod = VALID_PAY_METHODS.has(payload.payment_method) ? payload.payment_method : 'cash';
    const note = String(payload.note || '').trim();
    const invoiceId = payload.invoice_id ? String(payload.invoice_id) : null;

    if (invoiceId) {
      const inv = db
        .prepare("SELECT id FROM invoices WHERE id = ? AND customer_id = ? AND doc_type = 'sale'")
        .get(invoiceId, customerId);
      if (!inv) throw new Error('الفاتورة المحددة غير تابعة لهذا الزبون');
    }

    const beforeAlloc = recomputeCustomerAllocations(db, customerId);
    const beforeSummary = getCustomerBalanceSummary(db, customerId);
    const { allocations, advance_amount } = previewFifoDelta(
      beforeAlloc.creditInvoices,
      amount,
      invoiceId,
      'id',
      'invoice_number'
    );

    const receiptNumber = nextPaymentReceiptNumber(db, 'customer');
    const balanceBefore = beforeSummary.net_balance;
    const balanceAfter = roundMoney(balanceBefore - amount);
    const createdAt = payload.created_at || nowLocalTs(db);
    const payId = randomUUID();
    const actorName = actorUser?.full_name || actorUser?.username || '';

    // Separate from POS cash shift per store policy (affects_shift = 0, shift_id = NULL)
    db.prepare(
      `INSERT INTO customer_payments (
         id, customer_id, invoice_id, shift_id, amount, payment_method, note,
         receipt_number, balance_before, balance_after, allocations_json,
         status, created_by, affects_shift, created_at
       )
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'active', ?, 0, ?)`
    ).run(
      payId,
      customerId,
      invoiceId,
      amount,
      paymentMethod,
      note,
      receiptNumber,
      balanceBefore,
      balanceAfter,
      JSON.stringify(allocations),
      actorName,
      createdAt
    );

    recomputeCustomerAllocations(db, customerId);

    const noteParts = [note];
    if (allocations.length > 0) {
      noteParts.push(`توزيع: ${allocations.map((a) => `${a.invoice_number} (${a.amount})`).join('، ')}`);
    }
    if (advance_amount > 0) {
      noteParts.push(`تسبيق/رصيد دائن: ${advance_amount}`);
    }

    appendHistoryEvent(db, 'customer', {
      entity_id: customerId,
      event_type: 'payment',
      ref_type: 'customer_payment',
      ref_id: payId,
      ref_number: receiptNumber,
      amount,
      debit: 0,
      credit: amount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      payment_method: paymentMethod,
      note: noteParts.filter(Boolean).join(' · '),
      meta: { allocations, advance_amount },
      created_by: actorName,
      created_at: createdAt,
    });

    logAudit(db, 'customer_payment_created', 'customer', customerId, actorUser, {
      payment_id: payId,
      receipt_number: receiptNumber,
      amount,
      payment_method: paymentMethod,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      advance_amount,
    });

    const payment = db.prepare('SELECT * FROM customer_payments WHERE id = ?').get(payId);
    const afterSummary = getCustomerBalanceSummary(db, customerId);
    return { payment, summary: afterSummary, allocations, advance_amount };
  });
}

function recordSupplierPaymentInTx(db, supplierId, payload = {}, actorUser = null) {
  return runImmediate(db, () => {
    const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplierId);
    if (!supplier) {
      const e = new Error('المورد غير موجود');
      e.status = 404;
      throw e;
    }

    const amount = roundMoney(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('مبلغ الدفعة يجب أن يكون أكبر من 0');
    }

    const paymentMethod = VALID_PAY_METHODS.has(payload.payment_method) ? payload.payment_method : 'cash';
    const note = String(payload.note || '').trim();
    const purchaseId = payload.purchase_id ? String(payload.purchase_id) : null;

    if (purchaseId) {
      const pur = db
        .prepare('SELECT id FROM purchases WHERE id = ? AND supplier_id = ?')
        .get(purchaseId, supplierId);
      if (!pur) throw new Error('فاتورة الشراء المحددة غير تابعة لهذا المورد');
    }

    const beforeAlloc = recomputeSupplierAllocations(db, supplierId);
    const beforeSummary = getSupplierBalanceSummary(db, supplierId);
    const { allocations, advance_amount } = previewFifoDelta(
      beforeAlloc.purchases,
      amount,
      purchaseId,
      'id',
      'purchase_number'
    );

    const receiptNumber = nextPaymentReceiptNumber(db, 'supplier');
    const balanceBefore = beforeSummary.net_balance;
    const balanceAfter = roundMoney(balanceBefore - amount);
    const createdAt = payload.created_at || nowLocalTs(db);
    const payId = randomUUID();
    const actorName = actorUser?.full_name || actorUser?.username || '';

    db.prepare(
      `INSERT INTO supplier_payments (
         id, supplier_id, purchase_id, amount, payment_method, note,
         receipt_number, balance_before, balance_after, allocations_json,
         status, created_by, affects_shift, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, 0, ?)`
    ).run(
      payId,
      supplierId,
      purchaseId,
      amount,
      paymentMethod,
      note,
      receiptNumber,
      balanceBefore,
      balanceAfter,
      JSON.stringify(allocations),
      actorName,
      createdAt
    );

    recomputeSupplierAllocations(db, supplierId);

    const noteParts = [note];
    if (allocations.length > 0) {
      noteParts.push(`توزيع: ${allocations.map((a) => `${a.purchase_number} (${a.amount})`).join('، ')}`);
    }
    if (advance_amount > 0) {
      noteParts.push(`تسبيق لدى المورد: ${advance_amount}`);
    }

    appendHistoryEvent(db, 'supplier', {
      entity_id: supplierId,
      event_type: 'payment',
      ref_type: 'supplier_payment',
      ref_id: payId,
      ref_number: receiptNumber,
      amount,
      debit: 0,
      credit: amount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      payment_method: paymentMethod,
      note: noteParts.filter(Boolean).join(' · '),
      meta: { allocations, advance_amount },
      created_by: actorName,
      created_at: createdAt,
    });

    logAudit(db, 'supplier_payment_created', 'supplier', supplierId, actorUser, {
      payment_id: payId,
      receipt_number: receiptNumber,
      amount,
      payment_method: paymentMethod,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      advance_amount,
    });

    const payment = db.prepare('SELECT * FROM supplier_payments WHERE id = ?').get(payId);
    const afterSummary = getSupplierBalanceSummary(db, supplierId);
    return { payment, summary: afterSummary, allocations, advance_amount };
  });
}

function voidPaymentInTx(db, entityType, entityId, paymentId, reason, actorUser) {
  return runImmediate(db, () => {
    const isCust = entityType === 'customer';
    const table = isCust ? 'customer_payments' : 'supplier_payments';
    const fkCol = isCust ? 'customer_id' : 'supplier_id';

    const pay = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND ${fkCol} = ?`).get(paymentId, entityId);
    if (!pay) {
      const e = new Error('الدفعة غير موجودة');
      e.status = 404;
      throw e;
    }
    if (pay.status === 'voided') {
      throw new Error('تم إلغاء هذه الدفعة مسبقاً');
    }

    const beforeSummary = isCust
      ? getCustomerBalanceSummary(db, entityId)
      : getSupplierBalanceSummary(db, entityId);
    const cleanReason = String(reason || '').trim() || 'إلغاء دفعة بتأكيد المدير';
    const actorName = actorUser?.full_name || actorUser?.username || '';
    const ts = nowLocalTs(db);

    db.prepare(
      `UPDATE ${table}
       SET status = 'voided', void_reason = ?, voided_at = ?, voided_by = ?
       WHERE id = ?`
    ).run(cleanReason, ts, actorName, paymentId);

    if (isCust) recomputeCustomerAllocations(db, entityId);
    else recomputeSupplierAllocations(db, entityId);

    const afterSummary = isCust
      ? getCustomerBalanceSummary(db, entityId)
      : getSupplierBalanceSummary(db, entityId);

    appendHistoryEvent(db, entityType, {
      entity_id: entityId,
      event_type: 'payment_void',
      ref_type: isCust ? 'customer_payment' : 'supplier_payment',
      ref_id: paymentId,
      ref_number: pay.receipt_number || paymentId.slice(0, 8),
      amount: pay.amount,
      debit: pay.amount,
      credit: 0,
      balance_before: beforeSummary.net_balance,
      balance_after: afterSummary.net_balance,
      payment_method: pay.payment_method,
      note: `إلغاء دفعة ${pay.receipt_number || ''}: ${cleanReason}`.trim(),
      created_by: actorName,
      created_at: ts,
    });

    logAudit(db, `${entityType}_payment_voided`, entityType, entityId, actorUser, {
      payment_id: paymentId,
      receipt_number: pay.receipt_number,
      amount: pay.amount,
      reason: cleanReason,
      balance_before: beforeSummary.net_balance,
      balance_after: afterSummary.net_balance,
    });

    return { payment: db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(paymentId), summary: afterSummary };
  });
}

function editPaymentInTx(db, entityType, entityId, paymentId, payload, actorUser) {
  return runImmediate(db, () => {
    const isCust = entityType === 'customer';
    const table = isCust ? 'customer_payments' : 'supplier_payments';
    const fkCol = isCust ? 'customer_id' : 'supplier_id';

    const pay = db.prepare(`SELECT * FROM ${table} WHERE id = ? AND ${fkCol} = ?`).get(paymentId, entityId);
    if (!pay) {
      const e = new Error('الدفعة غير موجودة');
      e.status = 404;
      throw e;
    }
    if (pay.status === 'voided') {
      throw new Error('لا يمكن تعديل دفعة ملغاة');
    }

    const nextAmount = payload.amount !== undefined ? roundMoney(payload.amount) : roundMoney(pay.amount);
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      throw new Error('مبلغ الدفعة يجب أن يكون أكبر من 0');
    }
    const nextMethod = VALID_PAY_METHODS.has(payload.payment_method) ? payload.payment_method : pay.payment_method;
    const nextNote = payload.note !== undefined ? String(payload.note || '').trim() : pay.note;
    const editReason = String(payload.reason || '').trim() || 'تعديل دفعة بتأكيد المدير';

    const beforeSummary = isCust
      ? getCustomerBalanceSummary(db, entityId)
      : getSupplierBalanceSummary(db, entityId);
    const delta = roundMoney(nextAmount - Number(pay.amount));
    const actorName = actorUser?.full_name || actorUser?.username || '';
    const ts = nowLocalTs(db);

    db.prepare(
      `UPDATE ${table}
       SET amount = ?, payment_method = ?, note = ?, balance_after = ?
       WHERE id = ?`
    ).run(nextAmount, nextMethod, nextNote, roundMoney(Number(pay.balance_before || 0) - nextAmount), paymentId);

    if (isCust) recomputeCustomerAllocations(db, entityId);
    else recomputeSupplierAllocations(db, entityId);

    const afterSummary = isCust
      ? getCustomerBalanceSummary(db, entityId)
      : getSupplierBalanceSummary(db, entityId);

    appendHistoryEvent(db, entityType, {
      entity_id: entityId,
      event_type: 'payment_edit',
      ref_type: isCust ? 'customer_payment' : 'supplier_payment',
      ref_id: paymentId,
      ref_number: pay.receipt_number || paymentId.slice(0, 8),
      amount: nextAmount,
      debit: delta < 0 ? Math.abs(delta) : 0,
      credit: delta > 0 ? delta : 0,
      balance_before: beforeSummary.net_balance,
      balance_after: afterSummary.net_balance,
      payment_method: nextMethod,
      note: `تعديل دفعة (${pay.amount} ← ${nextAmount}): ${editReason}`,
      meta: { old_amount: pay.amount, new_amount: nextAmount, old_method: pay.payment_method, new_method: nextMethod },
      created_by: actorName,
      created_at: ts,
    });

    logAudit(db, `${entityType}_payment_edited`, entityType, entityId, actorUser, {
      payment_id: paymentId,
      receipt_number: pay.receipt_number,
      old_amount: pay.amount,
      new_amount: nextAmount,
      reason: editReason,
    });

    return { payment: db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(paymentId), summary: afterSummary };
  });
}

function recordAdjustmentInTx(db, entityType, entityId, payload, actorUser) {
  return runImmediate(db, () => {
    const isCust = entityType === 'customer';
    const table = isCust ? 'customers' : 'suppliers';
    const entity = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(entityId);
    if (!entity) {
      const e = new Error(isCust ? 'الزبون غير موجود' : 'المورد غير موجود');
      e.status = 404;
      throw e;
    }

    const direction = payload.direction === 'credit' ? 'credit' : payload.direction === 'debit' ? 'debit' : null;
    if (!direction) throw new Error('نوع التعديل يجب أن يكون مدين (زيادة دين) أو دائن (تخفيض/تسبيق)');

    const amount = roundMoney(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('مبلغ التسوية اليدوية يجب أن يكون أكبر من 0');
    }

    const reason = String(payload.reason || '').trim();
    if (!reason) throw new Error('سبب التسوية اليدوية مطلوب للتدقيق');

    const beforeSummary = isCust
      ? getCustomerBalanceSummary(db, entityId)
      : getSupplierBalanceSummary(db, entityId);
    const id = randomUUID();
    const ts = nowLocalTs(db);
    const actorName = actorUser?.full_name || actorUser?.username || '';
    const refNumber = `ADJ-${toLocalIsoDate().replace(/-/g, '')}-${id.slice(0, 4).toUpperCase()}`;

    db.prepare(
      `INSERT INTO ledger_adjustments (
         id, entity_type, entity_id, direction, amount, reason, note, status,
         balance_before, balance_after, created_by, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`
    ).run(
      id,
      entityType,
      entityId,
      direction,
      amount,
      reason,
      String(payload.note || '').trim(),
      beforeSummary.net_balance,
      roundMoney(beforeSummary.net_balance + (direction === 'debit' ? amount : -amount)),
      actorName,
      ts
    );

    if (isCust) recomputeCustomerAllocations(db, entityId);
    else recomputeSupplierAllocations(db, entityId);

    const afterSummary = isCust
      ? getCustomerBalanceSummary(db, entityId)
      : getSupplierBalanceSummary(db, entityId);

    appendHistoryEvent(db, entityType, {
      entity_id: entityId,
      event_type: direction === 'debit' ? 'adjustment_debit' : 'adjustment_credit',
      ref_type: 'ledger_adjustment',
      ref_id: id,
      ref_number: refNumber,
      amount,
      debit: direction === 'debit' ? amount : 0,
      credit: direction === 'credit' ? amount : 0,
      balance_before: beforeSummary.net_balance,
      balance_after: afterSummary.net_balance,
      note: `${direction === 'debit' ? 'زيادة رصيد مدين' : 'تخفيض / رصيد دائن'}: ${reason}${payload.note ? ` · ${payload.note}` : ''}`,
      created_by: actorName,
      created_at: ts,
    });

    logAudit(db, `${entityType}_balance_adjusted`, entityType, entityId, actorUser, {
      adjustment_id: id,
      direction,
      amount,
      reason,
      balance_before: beforeSummary.net_balance,
      balance_after: afterSummary.net_balance,
    });

    return {
      adjustment: db.prepare('SELECT * FROM ledger_adjustments WHERE id = ?').get(id),
      summary: afterSummary,
    };
  });
}

/**
 * Idempotent startup backfill for legacy customers, suppliers, invoices, payments & purchases.
 */
function backfillLedgerData(db) {
  // 1. Backfill missing customer & supplier codes
  const custNoCode = db.prepare("SELECT id FROM customers WHERE code IS NULL OR code = '' ORDER BY created_at ASC, rowid ASC").all();
  for (const c of custNoCode) {
    db.prepare('UPDATE customers SET code = ? WHERE id = ?').run(nextEntityCode(db, 'customer'), c.id);
  }
  const supNoCode = db.prepare("SELECT id FROM suppliers WHERE code IS NULL OR code = '' ORDER BY created_at ASC, rowid ASC").all();
  for (const s of supNoCode) {
    db.prepare('UPDATE suppliers SET code = ? WHERE id = ?').run(nextEntityCode(db, 'supplier'), s.id);
  }

  // 2. Backfill receipt numbers on legacy customer_payments
  const payNoNum = db.prepare("SELECT id, created_at FROM customer_payments WHERE receipt_number IS NULL OR receipt_number = '' ORDER BY created_at ASC").all();
  for (const p of payNoNum) {
    const rn = nextPaymentReceiptNumber(db, 'customer');
    db.prepare('UPDATE customer_payments SET receipt_number = ?, affects_shift = COALESCE(affects_shift, 0) WHERE id = ?').run(rn, p.id);
  }

  // 3. Backfill initial_paid_amount on legacy purchases (only rows not yet initialized with supplier_payments)
  const uninitPurchases = db
    .prepare(
      `SELECT id, paid_amount FROM purchases
       WHERE initial_paid_amount IS NULL
          OR (initial_paid_amount = 0 AND paid_amount > 0
              AND NOT EXISTS (SELECT 1 FROM supplier_payments sp WHERE sp.purchase_id = purchases.id OR sp.supplier_id = purchases.supplier_id))`
    )
    .all();
  if (uninitPurchases.length > 0) {
    const upd = db.prepare('UPDATE purchases SET initial_paid_amount = ? WHERE id = ?');
    for (const p of uninitPurchases) {
      upd.run(roundMoney(p.paid_amount || 0), p.id);
    }
  }

  // 4. Backfill client_history from invoices + customer_payments when missing
  const customers = db.prepare('SELECT id FROM customers').all();
  for (const c of customers) {
    const hasHist = db.prepare('SELECT COUNT(*) AS cnt FROM client_history WHERE customer_id = ?').get(c.id).cnt;
    if (hasHist === 0) {
      const invs = db.prepare('SELECT * FROM invoices WHERE customer_id = ? ORDER BY created_at ASC, rowid ASC').all(c.id);
      const pays = db.prepare('SELECT * FROM customer_payments WHERE customer_id = ? ORDER BY created_at ASC, rowid ASC').all(c.id);
      const events = [];
      for (const i of invs) {
        const gross = roundMoney(
          (Number(i.total_sell_amount) || 0) +
            (Number(i.tax_amount) || 0) +
            (Number(i.timbre_amount) || 0) +
            (Number(i.delivery_fee) || 0)
        );
        const cred = roundMoney(i.credit_amount || 0);
        const isRet = i.doc_type === 'return';
        events.push({
          ts: i.created_at || '',
          event_type: isRet ? 'return' : cred > 0 ? 'sale_credit' : `sale_${i.payment_method || 'cash'}`,
          ref_type: 'invoice',
          ref_id: i.id,
          ref_number: i.invoice_number,
          amount: Math.abs(gross),
          debit: cred > 0 ? cred : 0,
          credit: cred < 0 ? Math.abs(cred) : 0,
          payment_method: i.payment_method || 'cash',
          note: i.notes || (isRet ? 'مرتجع فاتورة' : cred > 0 ? 'بيع بالآجل (كارني)' : 'مشتريات مدفوعة'),
        });
      }
      for (const p of pays) {
        if (p.status === 'voided') continue;
        events.push({
          ts: p.created_at || '',
          event_type: 'payment',
          ref_type: 'customer_payment',
          ref_id: p.id,
          ref_number: p.receipt_number || '',
          amount: roundMoney(p.amount || 0),
          debit: 0,
          credit: roundMoney(p.amount || 0),
          payment_method: p.payment_method || 'cash',
          note: p.note || 'دفعة تسديد',
        });
      }
      events.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
      let running = 0;
      for (const ev of events) {
        const before = running;
        running = roundMoney(running + ev.debit - ev.credit);
        appendHistoryEvent(db, 'customer', {
          entity_id: c.id,
          event_type: ev.event_type,
          ref_type: ev.ref_type,
          ref_id: ev.ref_id,
          ref_number: ev.ref_number,
          amount: ev.amount,
          debit: ev.debit,
          credit: ev.credit,
          balance_before: before,
          balance_after: running,
          payment_method: ev.payment_method,
          note: ev.note,
          created_at: ev.ts,
          skipSnapshotSync: true,
        });
      }
      syncHistorySnapshotColumn(db, 'customer', c.id);
    }
    recomputeCustomerAllocations(db, c.id);
  }

  // 5. Backfill supplier_history from purchases + supplier_payments when missing
  const suppliers = db.prepare('SELECT id FROM suppliers').all();
  for (const s of suppliers) {
    const hasHist = db.prepare('SELECT COUNT(*) AS cnt FROM supplier_history WHERE supplier_id = ?').get(s.id).cnt;
    if (hasHist === 0) {
      const purs = db.prepare('SELECT * FROM purchases WHERE supplier_id = ? ORDER BY created_at ASC, rowid ASC').all(s.id);
      const pays = db.prepare('SELECT * FROM supplier_payments WHERE supplier_id = ? ORDER BY created_at ASC, rowid ASC').all(s.id);
      const events = [];
      for (const p of purs) {
        const debtAdded = roundMoney(Math.max(0, (Number(p.total_amount) || 0) - (Number(p.initial_paid_amount) || 0)));
        events.push({
          ts: p.created_at || '',
          event_type: debtAdded > 0 ? 'purchase_credit' : 'purchase_cash',
          ref_type: 'purchase',
          ref_id: p.id,
          ref_number: p.purchase_number,
          amount: roundMoney(p.total_amount || 0),
          debit: debtAdded,
          credit: 0,
          payment_method: p.payment_method || 'cash',
          note: p.notes || (debtAdded > 0 ? 'فاتورة توريد بالآجل' : 'فاتورة توريد مدفوعة'),
        });
      }
      for (const p of pays) {
        if (p.status === 'voided') continue;
        events.push({
          ts: p.created_at || '',
          event_type: 'payment',
          ref_type: 'supplier_payment',
          ref_id: p.id,
          ref_number: p.receipt_number || '',
          amount: roundMoney(p.amount || 0),
          debit: 0,
          credit: roundMoney(p.amount || 0),
          payment_method: p.payment_method || 'cash',
          note: p.note || 'دفعة تسديد للمورد',
        });
      }
      events.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
      let running = 0;
      for (const ev of events) {
        const before = running;
        running = roundMoney(running + ev.debit - ev.credit);
        appendHistoryEvent(db, 'supplier', {
          entity_id: s.id,
          event_type: ev.event_type,
          ref_type: ev.ref_type,
          ref_id: ev.ref_id,
          ref_number: ev.ref_number,
          amount: ev.amount,
          debit: ev.debit,
          credit: ev.credit,
          balance_before: before,
          balance_after: running,
          payment_method: ev.payment_method,
          note: ev.note,
          created_at: ev.ts,
          skipSnapshotSync: true,
        });
      }
      syncHistorySnapshotColumn(db, 'supplier', s.id);
    }
    recomputeSupplierAllocations(db, s.id);
  }
}

module.exports = {
  MAX_AVATAR_CHARS,
  MAX_THUMB_CHARS,
  VALID_PAY_METHODS,
  sanitizeAvatarDataUrl,
  nowLocalTs,
  nextEntityCode,
  nextPaymentReceiptNumber,
  logAudit,
  syncHistorySnapshotColumn,
  appendHistoryEvent,
  getCustomerBalanceSummary,
  getSupplierBalanceSummary,
  recomputeCustomerAllocations,
  recomputeSupplierAllocations,
  previewFifoDelta,
  recordCustomerPaymentInTx,
  recordSupplierPaymentInTx,
  voidPaymentInTx,
  editPaymentInTx,
  recordAdjustmentInTx,
  backfillLedgerData,
};
