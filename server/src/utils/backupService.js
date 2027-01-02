'use strict';

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function verifySqliteBackup(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, error: 'ملف النسخة الاحتياطية غير موجود' };
  }
  let tmpDb = null;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size === 0) {
      return { ok: false, error: 'ملف النسخة الاحتياطية فارغ' };
    }
    tmpDb = new Database(filePath, { readonly: true, fileMustExist: true });
    const result = tmpDb.pragma('integrity_check', { simple: true });
    if (result !== 'ok') {
      return { ok: false, error: `فشل فحص سلامة القاعدة: ${result}` };
    }
    return { ok: true, sizeBytes: stat.size };
  } catch (err) {
    return { ok: false, error: err.message || 'تعذر قراءة ملف النسخة الاحتياطية' };
  } finally {
    try {
      if (tmpDb) tmpDb.close();
    } catch {
      /* ignore close error */
    }
  }
}

function rotateBackupFiles(dirPath, keepCount) {
  if (!keepCount || keepCount <= 0) return;
  try {
    const autoFiles = fs
      .readdirSync(dirPath)
      .filter((name) => name.startsWith('auto-') && name.endsWith('.sqlite'))
      .sort()
      .reverse();

    for (const stale of autoFiles.slice(keepCount)) {
      try {
        fs.unlinkSync(path.join(dirPath, stale));
      } catch {
        /* ignore stale cleanup error */
      }
    }
  } catch {
    /* ignore readdir error */
  }
}

function checkExternalBackupFolder(folderPath) {
  const clean = String(folderPath || '').trim();
  if (!clean) {
    return {
      configured: false,
      available: false,
      writable: false,
      path: '',
      warning: '',
    };
  }
  try {
    if (!fs.existsSync(clean) || !fs.statSync(clean).isDirectory()) {
      return {
        configured: true,
        available: false,
        writable: false,
        path: clean,
        warning: `مجلد النسخ الاحتياطي الخارجي غير متاح: ${clean}`,
      };
    }
    fs.accessSync(clean, fs.constants.W_OK);
    return {
      configured: true,
      available: true,
      writable: true,
      path: clean,
      warning: '',
    };
  } catch {
    return {
      configured: true,
      available: false,
      writable: false,
      path: clean,
      warning: `لا توجد صلاحية كتابة في مجلد النسخ الاحتياطي الخارجي: ${clean}`,
    };
  }
}

function runBackup(db, { keepCount = 7, externalBackupFolder = '' } = {}) {
  if (!db || !db.open) {
    throw new Error('قاعدة البيانات غير متاحة للنسخ الاحتياطي');
  }
  const safeKeep = Math.min(30, Math.max(1, Number(keepCount) || 7));
  const localDir = path.join(db.DATA_DIR, 'backups');
  fs.mkdirSync(localDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `auto-${stamp}.sqlite`;
  const localPath = path.join(localDir, fileName);

  db.exec(`VACUUM INTO '${localPath.replace(/'/g, "''")}'`);
  const localCheck = verifySqliteBackup(localPath);
  if (!localCheck.ok) {
    try { fs.unlinkSync(localPath); } catch { /* ignore */ }
    throw new Error(`فشل التحقق من النسخة المحلية: ${localCheck.error}`);
  }
  rotateBackupFiles(localDir, safeKeep);

  const extStatus = checkExternalBackupFolder(externalBackupFolder);
  let externalPath = '';
  let externalIntegrity = null;
  let externalWarning = extStatus.warning;

  if (extStatus.configured && extStatus.available && extStatus.writable) {
    try {
      externalPath = path.join(extStatus.path, fileName);
      fs.copyFileSync(localPath, externalPath);
      const extCheck = verifySqliteBackup(externalPath);
      externalIntegrity = extCheck.ok ? 'ok' : extCheck.error;
      if (!extCheck.ok) {
        try { fs.unlinkSync(externalPath); } catch { /* ignore */ }
        externalPath = '';
        externalWarning = `فشل التحقق من النسخة الخارجية: ${extCheck.error}`;
      } else {
        rotateBackupFiles(extStatus.path, safeKeep);
      }
    } catch (err) {
      externalPath = '';
      externalWarning = `تعذر نسخ القاعدة إلى المجلد الخارجي: ${err.message}`;
    }
  }

  return {
    ok: true,
    fileName,
    localPath,
    localSizeBytes: localCheck.sizeBytes,
    localIntegrity: 'ok',
    externalConfigured: extStatus.configured,
    externalAvailable: extStatus.available && extStatus.writable,
    externalPath,
    externalIntegrity,
    externalWarning,
    createdAt: new Date().toISOString(),
  };
}

module.exports = {
  verifySqliteBackup,
  checkExternalBackupFolder,
  runBackup,
};
