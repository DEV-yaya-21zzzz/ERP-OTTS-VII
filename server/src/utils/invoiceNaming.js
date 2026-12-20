'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const ILLEGAL_WIN_CHARS_RE = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;

function getAppSecret(dataDir) {
  const envSecret = (process.env.AUTH_SECRET || '').trim();
  if (envSecret.length >= 32) {
    return envSecret;
  }

  const secretPath = path.join(dataDir, '.auth_secret');
  if (fs.existsSync(secretPath)) {
    const fileSecret = fs.readFileSync(secretPath, 'utf8').trim();
    if (fileSecret.length >= 32) {
      return fileSecret;
    }
  }

  fs.mkdirSync(dataDir, { recursive: true });
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretPath, `${generated}\n`, { mode: 0o600, encoding: 'utf8' });
  return generated;
}

function computeInvoiceIntegrityCode(dataDir, fields) {
  const secret = getAppSecret(dataDir);
  const canonical = [
    fields.id || '',
    fields.invoiceNumber || fields.invoice_number || '',
    fields.displayName || fields.display_name || '',
    fields.serialCode || fields.serial_code || '',
    Number(fields.totalSellAmount ?? fields.total_sell_amount ?? 0).toFixed(2),
    fields.customerId || fields.customer_id || '',
    fields.createdAt || fields.created_at || '',
  ].join('|');

  return crypto
    .createHmac('sha256', secret)
    .update(canonical, 'utf8')
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
}

function formatSequenceNumber(seq) {
  const num = Math.max(1, Math.floor(Number(seq) || 1));
  return num < 100 ? String(num).padStart(2, '0') : String(num);
}

/**
 * Sanitizes a Windows file stem or folder name per Microsoft naming rules:
 * removes < > : " / \ | ? * and ASCII 0-31, keeps UTF-8 accents/Arabic,
 * trims trailing spaces and dots, guards DOS device names, caps at maxLen.
 */
function sanitizeWindowsSegment(raw, fallback = 'Untitled', maxLen = 120) {
  let clean = String(raw ?? '')
    .normalize('NFC')
    .replace(ILLEGAL_WIN_CHARS_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');

  if (!clean || clean === '.' || clean === '..') {
    clean = fallback;
  }

  const stemBeforeDot = clean.split('.')[0];
  if (RESERVED_WINDOWS_NAMES.test(stemBeforeDot)) {
    clean = `_${clean}`;
  }

  if (clean.length > maxLen) {
    clean = clean.slice(0, maxLen).replace(/[. ]+$/g, '');
  }

  if (!clean || clean === '.' || clean === '..') {
    clean = fallback;
  }

  const finalStem = clean.split('.')[0];
  if (RESERVED_WINDOWS_NAMES.test(finalStem)) {
    clean = `_${clean}`.slice(0, maxLen).replace(/[. ]+$/g, '');
  }

  return clean || fallback;
}

function buildSafeFilename(displayName, ext = '.pdf') {
  const cleanExt = ext.startsWith('.') ? ext.toLowerCase() : `.${String(ext || 'pdf').toLowerCase()}`;
  const maxStem = Math.max(16, 120 - cleanExt.length);
  const safeStem = sanitizeWindowsSegment(displayName, 'Invoice', maxStem);
  return `${safeStem}${cleanExt}`;
}

function resolveDocumentsDir() {
  const envDocs = (process.env.ERP_DOCUMENTS_DIR || '').trim();
  if (envDocs) return envDocs;
  return path.join(os.homedir(), 'Documents');
}

function getDefaultInvoicesRoot() {
  return path.join(resolveDocumentsDir(), 'ERP-OTTS', 'Invoices');
}

function isOutsideUserProfile(targetPath) {
  if (!targetPath || !String(targetPath).trim()) return false;
  const resolvedTarget = path.resolve(String(targetPath).trim());
  const resolvedHome = path.resolve(os.homedir());
  if (process.platform === 'win32') {
    const t = resolvedTarget.toLowerCase();
    const h = resolvedHome.toLowerCase();
    return t !== h && !t.startsWith(`${h}${path.sep}`);
  }
  return resolvedTarget !== resolvedHome && !resolvedTarget.startsWith(`${resolvedHome}${path.sep}`);
}

function ensureWritableDirectory(dirPath) {
  const resolved = path.resolve(String(dirPath || '').trim() || getDefaultInvoicesRoot());
  const probeFile = path.join(resolved, `.erp-write-probe-${process.pid}-${crypto.randomUUID().slice(0, 8)}.tmp`);
  try {
    fs.mkdirSync(resolved, { recursive: true });
    fs.writeFileSync(probeFile, 'ok', { flag: 'wx', encoding: 'utf8' });
    fs.unlinkSync(probeFile);
    return { writable: true, path: resolved, error: '' };
  } catch (err) {
    try {
      if (fs.existsSync(probeFile)) fs.unlinkSync(probeFile);
    } catch {
      // Ignore cleanup failure on failed write probe
    }
    return {
      writable: false,
      path: resolved,
      error: err?.message || 'Directory is not writable',
    };
  }
}

function getConfiguredInvoicesRoot(db) {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    const cfg = row ? JSON.parse(row.config_json || '{}') : {};
    return typeof cfg.invoicesFolder === 'string' ? cfg.invoicesFolder.trim() : '';
  } catch {
    return '';
  }
}

function resolveActiveInvoicesRoot(configuredPath) {
  const defaultPath = path.resolve(getDefaultInvoicesRoot());
  const trimmed = String(configuredPath || '').trim();
  const preferred = trimmed ? path.resolve(trimmed) : defaultPath;

  const preferredCheck = ensureWritableDirectory(preferred);
  if (preferredCheck.writable) {
    return {
      rootPath: preferredCheck.path,
      defaultPath,
      configuredPath: trimmed,
      usedFallback: false,
      fallbackReason: '',
    };
  }

  if (preferred !== defaultPath) {
    const fallbackCheck = ensureWritableDirectory(defaultPath);
    if (fallbackCheck.writable) {
      return {
        rootPath: fallbackCheck.path,
        defaultPath,
        configuredPath: trimmed,
        usedFallback: true,
        fallbackReason: preferredCheck.error || 'Configured folder is unavailable or not writable',
      };
    }
  }

  throw new Error(preferredCheck.error || 'Unable to access writable invoices folder');
}

function runInImmediateTransaction(db, fn) {
  if (db.inTransaction) return fn();
  return db.transaction(fn).immediate();
}

function resolveUniqueCustomerFolderName(db, customersDir, customerName, excludeCustomerId = null) {
  const base = sanitizeWindowsSegment(customerName, 'Customer', 85);

  const takenRows = db
    .prepare("SELECT id, folder_name FROM customers WHERE folder_name IS NOT NULL AND folder_name <> ''")
    .all();
  const takenLower = new Set(
    takenRows
      .filter((r) => !excludeCustomerId || r.id !== excludeCustomerId)
      .map((r) => String(r.folder_name).toLowerCase())
  );

  let diskLower = new Set();
  if (customersDir && fs.existsSync(customersDir)) {
    try {
      const entries = fs.readdirSync(customersDir, { withFileTypes: true });
      diskLower = new Set(entries.map((e) => e.name.toLowerCase()));
    } catch {
      diskLower = new Set();
    }
  }

  const ownRow = excludeCustomerId
    ? takenRows.find((r) => r.id === excludeCustomerId)
    : null;
  const ownLower = ownRow?.folder_name ? String(ownRow.folder_name).toLowerCase() : '';

  let suffix = 1;
  while (suffix < 10000) {
    const candidate = suffix === 1
      ? base
      : `${base.slice(0, Math.max(20, 85 - ` (${suffix})`.length)).replace(/[. ]+$/g, '')} (${suffix})`;
    const lower = candidate.toLowerCase();
    const takenByOtherRow = takenLower.has(lower);
    const takenOnDiskByOther = diskLower.has(lower) && lower !== ownLower;
    if (!takenByOtherRow && !takenOnDiskByOther) {
      return candidate;
    }
    suffix += 1;
  }

  return `${base.slice(0, 60)}-${crypto.randomUUID().slice(0, 6)}`;
}

function ensureCustomerFolder(db, customer, configuredRootOverride = null) {
  if (!customer || !customer.id) return null;
  const configured = configuredRootOverride !== null
    ? configuredRootOverride
    : getConfiguredInvoicesRoot(db);
  const rootInfo = resolveActiveInvoicesRoot(configured);
  const customersDir = path.join(rootInfo.rootPath, 'Customers');
  ensureWritableDirectory(customersDir);

  let folderName = customer.folder_name ? sanitizeWindowsSegment(customer.folder_name, 'Customer', 85) : '';
  if (!folderName) {
    folderName = resolveUniqueCustomerFolderName(db, customersDir, customer.name, customer.id);
    db.prepare('UPDATE customers SET folder_name = ? WHERE id = ?').run(folderName, customer.id);
  }

  const folderPath = path.join(customersDir, folderName);
  const dirCheck = ensureWritableDirectory(folderPath);
  return {
    folderName,
    folderPath,
    usedFallback: rootInfo.usedFallback,
    fallbackReason: rootInfo.fallbackReason,
    writable: dirCheck.writable,
  };
}

function renameCustomerFolder(db, customerId, oldFolderName, newName) {
  const configured = getConfiguredInvoicesRoot(db);
  let rootInfo;
  try {
    rootInfo = resolveActiveInvoicesRoot(configured);
  } catch {
    const fallbackName = resolveUniqueCustomerFolderName(db, null, newName, customerId);
    db.prepare('UPDATE customers SET folder_name = ? WHERE id = ?').run(fallbackName, customerId);
    return { folderName: fallbackName, folderPath: '', renamed: false };
  }

  const customersDir = path.join(rootInfo.rootPath, 'Customers');
  fs.mkdirSync(customersDir, { recursive: true });

  const oldClean = String(oldFolderName || '').trim();
  const nextFolderName = resolveUniqueCustomerFolderName(db, customersDir, newName, customerId);
  const nextPath = path.join(customersDir, nextFolderName);
  const oldPath = oldClean ? path.join(customersDir, oldClean) : '';

  let renamed = false;
  if (oldClean && oldClean.toLowerCase() === nextFolderName.toLowerCase()) {
    if (oldClean !== nextFolderName && fs.existsSync(oldPath)) {
      const tempPath = path.join(customersDir, `.__tmp_rename_${crypto.randomUUID().slice(0, 8)}`);
      fs.renameSync(oldPath, tempPath);
      fs.renameSync(tempPath, nextPath);
      renamed = true;
    } else {
      fs.mkdirSync(nextPath, { recursive: true });
    }
  } else if (oldClean && fs.existsSync(oldPath)) {
    fs.renameSync(oldPath, nextPath);
    renamed = true;
  } else {
    fs.mkdirSync(nextPath, { recursive: true });
  }

  db.prepare('UPDATE customers SET folder_name = ? WHERE id = ?').run(nextFolderName, customerId);
  return {
    folderName: nextFolderName,
    folderPath: nextPath,
    renamed,
    usedFallback: rootInfo.usedFallback,
    fallbackReason: rootInfo.fallbackReason,
  };
}

function resolveTypeNameAndKey({ invoiceType = 'quick_pos', docType = 'sale', hasCustomer = false, customTypeName = '' }) {
  if (invoiceType === 'devis') {
    return { normalizedType: 'devis', typeLabel: customTypeName || 'Devis', typeFolder: 'Devis' };
  }
  if (invoiceType === 'wholesale_prep') {
    return { normalizedType: 'wholesale_prep', typeLabel: customTypeName || 'Wholesale Prep', typeFolder: 'Wholesale' };
  }
  if (invoiceType === 'wholesale_client' || invoiceType === 'wholesale_invoice') {
    return {
      normalizedType: invoiceType,
      typeLabel: customTypeName || 'Wholesale',
      typeFolder: 'Wholesale',
    };
  }
  if (invoiceType === 'customer_invoice' && hasCustomer) {
    return { normalizedType: 'customer_invoice', typeLabel: 'Customer Invoice', typeFolder: 'Customers' };
  }
  if (invoiceType === 'customer_invoice') {
    return { normalizedType: 'customer_invoice', typeLabel: customTypeName || 'Customer Invoice', typeFolder: 'Customers' };
  }
  if (docType === 'return' && invoiceType !== 'quick_pos') {
    return {
      normalizedType: 'return',
      typeLabel: customTypeName || 'Credit Note',
      typeFolder: sanitizeWindowsSegment(customTypeName || 'Credit Note', 'Credit Note', 80),
    };
  }
  const cleanLabel = String(customTypeName || '').trim() || 'Quick POS';
  return {
    normalizedType: 'quick_pos',
    typeLabel: cleanLabel,
    typeFolder: sanitizeWindowsSegment(cleanLabel, 'Quick POS', 80),
  };
}

/**
 * Atomically allocates the human display name ("Ahmed Ali 01" or "Quick POS 01")
 * alongside an unguessable UUIDv4 internal serial and HMAC integrity code.
 */
function allocateInvoiceIdentity(db, dataDir, options = {}) {
  const {
    id,
    invoiceNumber,
    totalSellAmount = 0,
    customerId = null,
    customerName = '',
    createdAt = '',
    invoiceType = 'quick_pos',
    docType = 'sale',
    typeName = '',
  } = options;

  return runInImmediateTransaction(db, () => {
    let resolvedCustomerName = String(customerName || '').trim();
    if (customerId && !resolvedCustomerName) {
      const cust = db.prepare('SELECT name FROM customers WHERE id = ?').get(customerId);
      resolvedCustomerName = cust?.name ? String(cust.name).trim() : '';
    }

    const useCustomerCounter = invoiceType === 'customer_invoice' && Boolean(customerId) && Boolean(resolvedCustomerName);
    const { normalizedType, typeLabel } = resolveTypeNameAndKey({
      invoiceType,
      docType,
      hasCustomer: Boolean(customerId),
      customTypeName: typeName,
    });

    const counterKey = useCustomerCounter
      ? `customer:${customerId}`
      : `type:${normalizedType}`;
    const baseDisplay = useCustomerCounter ? resolvedCustomerName : typeLabel;

    const existing = db
      .prepare('SELECT last_seq FROM invoice_counters WHERE counter_key = ?')
      .get(counterKey);
    const nextSeq = (existing?.last_seq || 0) + 1;

    db.prepare(
      `INSERT INTO invoice_counters (counter_key, last_seq, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(counter_key) DO UPDATE SET
         last_seq = MAX(invoice_counters.last_seq, excluded.last_seq),
         updated_at = excluded.updated_at`
    ).run(counterKey, nextSeq);

    const suffix = formatSequenceNumber(nextSeq);
    const safePrefix = sanitizeWindowsSegment(baseDisplay, 'Invoice', 100);
    const displayName = `${safePrefix} ${suffix}`;
    const serialCode = crypto.randomUUID();
    const integrityCode = computeInvoiceIntegrityCode(dataDir, {
      id,
      invoiceNumber,
      displayName,
      serialCode,
      totalSellAmount,
      customerId,
      createdAt,
    });

    return {
      displayName,
      serialCode,
      integrityCode,
      invoiceType: normalizedType,
      counterKey,
      seq: nextSeq,
    };
  });
}

function previewExpectedDisplayFilename(db, { invoiceType = 'quick_pos', customerId = null, customerName = '', docType = 'sale', ext = '.pdf' }) {
  const useCustomerCounter = invoiceType === 'customer_invoice' && Boolean(customerId);
  const { normalizedType, typeLabel } = resolveTypeNameAndKey({
    invoiceType,
    docType,
    hasCustomer: Boolean(customerId),
  });
  let baseDisplay = typeLabel;
  if (useCustomerCounter) {
    let resolved = String(customerName || '').trim();
    if (!resolved && customerId) {
      resolved = db.prepare('SELECT name FROM customers WHERE id = ?').get(customerId)?.name || 'Customer';
    }
    baseDisplay = resolved || 'Customer';
  }
  const counterKey = useCustomerCounter ? `customer:${customerId}` : `type:${normalizedType}`;
  const row = db.prepare('SELECT last_seq FROM invoice_counters WHERE counter_key = ?').get(counterKey);
  const nextSeq = (row?.last_seq || 0) + 1;
  const displayName = `${sanitizeWindowsSegment(baseDisplay, 'Invoice', 100)} ${formatSequenceNumber(nextSeq)}`;
  return buildSafeFilename(displayName, ext);
}

function resolveInvoiceSaveTarget(db, invoices, { ext = '.pdf', reportLabel = '', folderOverride = null } = {}) {
  const configured = folderOverride !== null && folderOverride !== undefined
    ? String(folderOverride).trim()
    : getConfiguredInvoicesRoot(db);
  const rootInfo = resolveActiveInvoicesRoot(configured);

  let subfolder = 'Quick POS';
  let stem = 'Quick POS';

  if (Array.isArray(invoices) && invoices.length > 1) {
    subfolder = 'Reports';
    stem = String(reportLabel || '').trim() || `Report ${new Date().toISOString().slice(0, 10)}`;
  } else {
    const inv = Array.isArray(invoices) ? invoices[0] : invoices;
    if (!inv) {
      throw new Error('Invoice not found');
    }

    stem = inv.display_name || inv.invoice_number || 'Invoice';
    if (inv.invoice_type === 'wholesale_invoice') {
      subfolder = 'Wholesale';
    } else if (inv.customer_id) {
      const cust = db.prepare('SELECT id, name, folder_name FROM customers WHERE id = ?').get(inv.customer_id);
      if (cust) {
        const ensured = ensureCustomerFolder(db, cust, configured);
        subfolder = path.join('Customers', ensured.folderName);
      } else {
        const fallbackCustomerFolder = sanitizeWindowsSegment(inv.customer_name || 'Customer', 'Customer', 85);
        subfolder = path.join('Customers', fallbackCustomerFolder);
      }
    } else {
      const { typeFolder } = resolveTypeNameAndKey({
        invoiceType: inv.invoice_type || 'quick_pos',
        docType: inv.doc_type || 'sale',
        hasCustomer: false,
      });
      subfolder = typeFolder;
    }
  }

  const targetDir = path.join(rootInfo.rootPath, subfolder);
  const dirWriteCheck = ensureWritableDirectory(targetDir);
  if (!dirWriteCheck.writable) {
    const fallbackDir = path.join(rootInfo.defaultPath, subfolder);
    const fallbackDirCheck = ensureWritableDirectory(fallbackDir);
    if (!fallbackDirCheck.writable) {
      throw new Error(fallbackDirCheck.error || 'Unable to write to destination folder');
    }
    rootInfo.rootPath = rootInfo.defaultPath;
    rootInfo.usedFallback = true;
    rootInfo.fallbackReason = dirWriteCheck.error || 'Destination subfolder is not writable';
  }

  const resolvedTargetDir = path.join(rootInfo.rootPath, subfolder);
  const fileName = buildSafeFilename(stem, ext);
  const filePath = path.join(resolvedTargetDir, fileName);

  return {
    rootPath: rootInfo.rootPath,
    defaultPath: rootInfo.defaultPath,
    configuredPath: rootInfo.configuredPath,
    usedFallback: rootInfo.usedFallback,
    fallbackReason: rootInfo.fallbackReason,
    targetDir: resolvedTargetDir,
    relativeSubfolder: subfolder,
    fileName,
    filePath,
    exists: fs.existsSync(filePath),
  };
}

function previewInvoiceSaveTarget(db, invoices, { ext = '.pdf', reportLabel = '', folderOverride = null } = {}) {
  const defaultPath = path.resolve(getDefaultInvoicesRoot());
  const configured = folderOverride !== null && folderOverride !== undefined
    ? String(folderOverride).trim()
    : getConfiguredInvoicesRoot(db);
  const rootPath = configured ? path.resolve(configured) : defaultPath;

  let subfolder = 'Quick POS';
  let stem = 'Quick POS';

  if (Array.isArray(invoices) && invoices.length > 1) {
    subfolder = 'Reports';
    stem = String(reportLabel || '').trim() || `Report ${new Date().toISOString().slice(0, 10)}`;
  } else {
    const inv = Array.isArray(invoices) ? invoices[0] : invoices;
    if (inv) {
      stem = inv.display_name || inv.invoice_number || 'Invoice';
      if (inv.invoice_type === 'wholesale_invoice') {
        subfolder = 'Wholesale';
      } else if (inv.customer_id) {
        const cust = db.prepare('SELECT id, name, folder_name FROM customers WHERE id = ?').get(inv.customer_id);
        const custFolder = cust?.folder_name
          ? sanitizeWindowsSegment(cust.folder_name, 'Customer', 85)
          : sanitizeWindowsSegment(cust?.name || inv.customer_name || 'Customer', 'Customer', 85);
        subfolder = path.join('Customers', custFolder);
      } else {
        const { typeFolder } = resolveTypeNameAndKey({
          invoiceType: inv.invoice_type || 'quick_pos',
          docType: inv.doc_type || 'sale',
          hasCustomer: false,
        });
        subfolder = typeFolder;
      }
    }
  }

  const targetDir = path.join(rootPath, subfolder);
  const fileName = buildSafeFilename(stem, ext);
  const filePath = path.join(targetDir, fileName);

  return {
    rootPath,
    defaultPath,
    configuredPath: configured,
    targetDir,
    relativeSubfolder: subfolder,
    fileName,
    filePath,
    outsideProfile: isOutsideUserProfile(rootPath),
    exists: fs.existsSync(filePath),
  };
}

function allocateCustomDocumentIdentity(db, dataDir, options = {}) {
  const {
    id,
    docNumber,
    docKind = 'devis',
    grandTotal = 0,
    customerId = null,
    createdAt = '',
  } = options;

  return runInImmediateTransaction(db, () => {
    const { normalizedType, typeLabel } = resolveTypeNameAndKey({
      invoiceType: docKind,
      docType: docKind,
      hasCustomer: Boolean(customerId),
    });
    const counterKey = `custom:${normalizedType}`;
    const existing = db
      .prepare('SELECT last_seq FROM invoice_counters WHERE counter_key = ?')
      .get(counterKey);
    const nextSeq = (existing?.last_seq || 0) + 1;

    db.prepare(
      `INSERT INTO invoice_counters (counter_key, last_seq, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(counter_key) DO UPDATE SET
         last_seq = MAX(invoice_counters.last_seq, excluded.last_seq),
         updated_at = excluded.updated_at`
    ).run(counterKey, nextSeq);

    const suffix = formatSequenceNumber(nextSeq);
    const displayName = `${sanitizeWindowsSegment(typeLabel, 'Document', 100)} ${suffix}`;
    const serialCode = crypto.randomUUID();
    const integrityCode = computeInvoiceIntegrityCode(dataDir, {
      id,
      invoiceNumber: docNumber,
      displayName,
      serialCode,
      totalSellAmount: grandTotal,
      customerId: customerId || '',
      createdAt,
    });
    return { displayName, serialCode, integrityCode, seq: nextSeq };
  });
}

function getCustomDocSubfolder(docKind) {
  return docKind === 'devis' ? 'Devis' : 'Wholesale';
}

function previewCustomDocumentSaveTarget(db, customDoc, { ext = '.pdf', folderOverride = null } = {}) {
  const defaultPath = path.resolve(getDefaultInvoicesRoot());
  const configured = folderOverride !== null && folderOverride !== undefined
    ? String(folderOverride).trim()
    : getConfiguredInvoicesRoot(db);
  const rootPath = configured ? path.resolve(configured) : defaultPath;
  const subfolder = getCustomDocSubfolder(customDoc?.doc_kind);
  const stem = customDoc?.display_name || customDoc?.doc_number || 'Document';
  const targetDir = path.join(rootPath, subfolder);
  const fileName = buildSafeFilename(stem, ext);
  const filePath = path.join(targetDir, fileName);

  return {
    rootPath,
    defaultPath,
    configuredPath: configured,
    targetDir,
    relativeSubfolder: subfolder,
    fileName,
    filePath,
    outsideProfile: isOutsideUserProfile(rootPath),
    exists: fs.existsSync(filePath),
  };
}

function resolveCustomDocumentSaveTarget(db, customDoc, { ext = '.pdf', folderOverride = null } = {}) {
  const configured = folderOverride !== null && folderOverride !== undefined
    ? String(folderOverride).trim()
    : getConfiguredInvoicesRoot(db);
  const rootInfo = resolveActiveInvoicesRoot(configured);
  const subfolder = getCustomDocSubfolder(customDoc?.doc_kind);
  const stem = customDoc?.display_name || customDoc?.doc_number || 'Document';

  const targetDir = path.join(rootInfo.rootPath, subfolder);
  const dirCheck = ensureWritableDirectory(targetDir);
  if (!dirCheck.writable) {
    const fallbackDir = path.join(rootInfo.defaultPath, subfolder);
    const fallbackCheck = ensureWritableDirectory(fallbackDir);
    if (!fallbackCheck.writable) {
      throw new Error(fallbackCheck.error || 'Unable to write to destination folder');
    }
    rootInfo.rootPath = rootInfo.defaultPath;
    rootInfo.usedFallback = true;
    rootInfo.fallbackReason = dirCheck.error || 'Destination subfolder is not writable';
  }

  const resolvedTargetDir = path.join(rootInfo.rootPath, subfolder);
  const fileName = buildSafeFilename(stem, ext);
  const filePath = path.join(resolvedTargetDir, fileName);
  return {
    rootPath: rootInfo.rootPath,
    defaultPath: rootInfo.defaultPath,
    configuredPath: rootInfo.configuredPath,
    usedFallback: rootInfo.usedFallback,
    fallbackReason: rootInfo.fallbackReason,
    targetDir: resolvedTargetDir,
    relativeSubfolder: subfolder,
    fileName,
    filePath,
    exists: fs.existsSync(filePath),
  };
}

function writeBufferSafelyExclusive(filePath, buffer) {
  if (fs.existsSync(filePath)) {
    const err = new Error(`File already exists: ${filePath}`);
    err.code = 'FILE_EXISTS';
    throw err;
  }
  try {
    fs.writeFileSync(filePath, buffer, { flag: 'wx' });
  } catch (err) {
    if (err?.code === 'EEXIST') {
      err.code = 'FILE_EXISTS';
    }
    throw err;
  }
}

function backfillExistingInvoicesAndCustomers(db, dataDir) {
  runInImmediateTransaction(db, () => {
    const customersMissingFolder = db
      .prepare("SELECT id, name, folder_name FROM customers WHERE folder_name IS NULL OR folder_name = '' ORDER BY created_at ASC, rowid ASC")
      .all();

    if (customersMissingFolder.length > 0) {
      const updateCustFolder = db.prepare('UPDATE customers SET folder_name = ? WHERE id = ?');
      let customersDir = null;
      try {
        const root = resolveActiveInvoicesRoot(getConfiguredInvoicesRoot(db));
        customersDir = path.join(root.rootPath, 'Customers');
        fs.mkdirSync(customersDir, { recursive: true });
      } catch {
        customersDir = null;
      }

      for (const cust of customersMissingFolder) {
        const folderName = resolveUniqueCustomerFolderName(db, customersDir, cust.name, cust.id);
        updateCustFolder.run(folderName, cust.id);
        if (customersDir) {
          try {
            fs.mkdirSync(path.join(customersDir, folderName), { recursive: true });
          } catch {
            // Skip physical folder creation if root is temporarily offline during boot
          }
        }
      }
    }

    const invoicesToBackfill = db
      .prepare(
        `SELECT id, invoice_number, doc_type, invoice_type, customer_id, customer_name,
                shipping_address, delivery_company, tracking_number, credit_amount,
                total_sell_amount, created_at, display_name, serial_code, integrity_code
         FROM invoices
         WHERE display_name IS NULL OR display_name = ''
            OR serial_code IS NULL OR serial_code = ''
            OR integrity_code IS NULL OR integrity_code = ''
         ORDER BY created_at ASC, rowid ASC`
      )
      .all();

    if (invoicesToBackfill.length > 0) {
      const updateInv = db.prepare(
        `UPDATE invoices
         SET display_name = ?, serial_code = ?, integrity_code = ?, invoice_type = ?
         WHERE id = ?`
      );

      for (const inv of invoicesToBackfill) {
        let invoiceType = inv.invoice_type;
        if (!invoiceType || (invoiceType !== 'quick_pos' && invoiceType !== 'customer_invoice')) {
          const isFormalOrder = Boolean(
            inv.customer_id &&
              (inv.doc_type !== 'sale' ||
                inv.shipping_address ||
                inv.delivery_company ||
                inv.tracking_number ||
                Number(inv.credit_amount || 0) > 0)
          );
          invoiceType = isFormalOrder ? 'customer_invoice' : 'quick_pos';
        }

        let displayName = inv.display_name ? String(inv.display_name).trim() : '';
        let serialCode = inv.serial_code ? String(inv.serial_code).trim() : '';
        if (!displayName) {
          const allocated = allocateInvoiceIdentity(db, dataDir, {
            id: inv.id,
            invoiceNumber: inv.invoice_number,
            totalSellAmount: inv.total_sell_amount,
            customerId: inv.customer_id,
            customerName: inv.customer_name,
            createdAt: inv.created_at,
            invoiceType,
            docType: inv.doc_type,
          });
          displayName = allocated.displayName;
          serialCode = serialCode || allocated.serialCode;
        }
        if (!serialCode) {
          serialCode = crypto.randomUUID();
        }
        const integrityCode = computeInvoiceIntegrityCode(dataDir, {
          id: inv.id,
          invoiceNumber: inv.invoice_number,
          displayName,
          serialCode,
          totalSellAmount: inv.total_sell_amount,
          customerId: inv.customer_id,
          createdAt: inv.created_at,
        });

        updateInv.run(displayName, serialCode, integrityCode, invoiceType, inv.id);
      }
    }
  });
}

module.exports = {
  allocateCustomDocumentIdentity,
  allocateInvoiceIdentity,
  backfillExistingInvoicesAndCustomers,
  buildSafeFilename,
  computeInvoiceIntegrityCode,
  ensureCustomerFolder,
  ensureWritableDirectory,
  formatSequenceNumber,
  getAppSecret,
  getConfiguredInvoicesRoot,
  getCustomDocSubfolder,
  getDefaultInvoicesRoot,
  isOutsideUserProfile,
  previewCustomDocumentSaveTarget,
  previewExpectedDisplayFilename,
  previewInvoiceSaveTarget,
  renameCustomerFolder,
  resolveActiveInvoicesRoot,
  resolveCustomDocumentSaveTarget,
  resolveDocumentsDir,
  resolveInvoiceSaveTarget,
  resolveUniqueCustomerFolderName,
  sanitizeWindowsSegment,
  writeBufferSafelyExclusive,
};
