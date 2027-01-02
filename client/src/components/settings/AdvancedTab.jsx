import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  Download,
  HardDrive,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Monitor,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api } from '../../lib/api';
import { number } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  SECONDARY_BTN_CLS,
} from '../../lib/ui';
import GlowButton from '../GlowButton';
import ConfirmDialog from '../ConfirmDialog';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdvancedTab({
  draft,
  onUpdateSetting,
  onResetAll,
  showToast,
  refreshSettingsFromServer,
  t,
}) {
  const { user, updateUserHasPin } = useAuth();
  const [diag, setDiag] = useState(null);
  const [diagErr, setDiagErr] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');
  const [clearingCache, setClearingCache] = useState(false);

  // Credentials form state
  const [credForm, setCredForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
    new_pin: '',
  });
  const [credBusy, setCredBusy] = useState(false);
  const [credError, setCredError] = useState('');
  const [credSuccess, setCredSuccess] = useState('');

  // Backup restore
  const restoreInputRef = useRef(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState('');
  const [pendingRestore, setPendingRestore] = useState(null);
  const [downloadingSqlite, setDownloadingSqlite] = useState(false);
  const [updaterState, setUpdaterState] = useState(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const loadDiagnostics = async () => {
    setDiagErr('');
    try {
      setDiag(await api.settings.diagnostics());
    } catch (e) {
      setDiagErr(e.message);
    }
  };

  useEffect(() => {
    loadDiagnostics();
  }, []);

  useEffect(() => {
    const bridge = window.electronApp;
    if (!bridge?.getUpdaterState) return undefined;
    let active = true;
    bridge.getUpdaterState().then((s) => {
      if (active && s) setUpdaterState(s);
    }).catch(() => {});
    const unsubscribe = bridge.onUpdaterState?.((s) => {
      if (active && s) setUpdaterState(s);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const handleCheckUpdates = async () => {
    if (!window.electronApp?.checkForUpdates) return;
    setCheckingUpdate(true);
    try {
      const next = await window.electronApp.checkForUpdates();
      if (next) setUpdaterState(next);
    } catch (err) {
      showToast(err?.message || 'تعذر التحقق من التحديثات');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const copyLanUrl = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(''), 2000);
    } catch {
      showToast(url);
    }
  };

  const handleCredentialsSave = async (e, clearPin = false) => {
    e?.preventDefault();
    setCredError('');
    setCredSuccess('');

    if (!credForm.current_password) {
      setCredError('يرجى إدخال كلمة المرور الحالية أولاً');
      return;
    }
    if (!clearPin) {
      if (!credForm.new_password && !credForm.new_pin) {
        setCredError('أدخل كلمة مرور جديدة أو رمز PIN جديد للتحديث');
        return;
      }
      if (credForm.new_password && credForm.new_password.length < 4) {
        setCredError('كلمة المرور الجديدة يجب أن لا تقل عن 4 خانات');
        return;
      }
      if (credForm.new_password && credForm.new_password !== credForm.confirm_password) {
        setCredError('كلمتا المرور الجديدتان غير متطابقتين');
        return;
      }
      if (credForm.new_pin && !/^\d{4,8}$/.test(credForm.new_pin.trim())) {
        setCredError('رمز PIN السريع يجب أن يتكون من 4 إلى 8 أرقام');
        return;
      }
    }

    setCredBusy(true);
    try {
      const res = await api.auth.updateCredentials({
        current_password: credForm.current_password,
        ...(credForm.new_password ? { new_password: credForm.new_password } : {}),
        ...(clearPin ? { clear_pin: true } : credForm.new_pin ? { new_pin: credForm.new_pin.trim() } : {}),
      });
      updateUserHasPin(res.has_pin);
      setCredForm({ current_password: '', new_password: '', confirm_password: '', new_pin: '' });
      setCredSuccess(clearPin ? 'تم إلغاء رمز PIN السريع بنجاح' : 'تم تحديث بيانات الأمان بنجاح');
    } catch (err) {
      setCredError(err.message || 'تعذر تحديث بيانات الأمان');
    } finally {
      setCredBusy(false);
    }
  };

  const exportBackup = async () => {
    try {
      const backup = await api.settings.exportBackup();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = `erp-otts-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(t('settings.actions.backupExported'));
    } catch {
      showToast(t('settings.actions.backupFailed'));
    }
  };

  const downloadSqlite = async () => {
    setDownloadingSqlite(true);
    try {
      await api.settings.downloadSqliteBackup();
      showToast('تم تحميل نسخة قاعدة البيانات SQLite كاملة');
    } catch {
      showToast(t('settings.actions.backupFailed'));
    } finally {
      setDownloadingSqlite(false);
    }
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const prodCount = Array.isArray(parsed.products) ? parsed.products.length : 0;
      const invCount = Array.isArray(parsed.invoices) ? parsed.invoices.length : 0;
      const custCount = Array.isArray(parsed.customers) ? parsed.customers.length : 0;
      setPendingRestore({ parsed, prodCount, invCount, custCount });
    } catch (err) {
      setRestoreMsg(`خطأ في الاستعادة: ${err.message || 'تأكد من صحة ملف JSON'}`);
    }
  };

  const confirmRestore = async () => {
    if (!pendingRestore) return;
    const { parsed } = pendingRestore;
    setPendingRestore(null);
    setRestoring(true);
    setRestoreMsg('');
    try {
      const res = await api.settings.restoreBackup(parsed);
      await refreshSettingsFromServer?.();
      await loadDiagnostics();
      setRestoreMsg(
        `تمت الاستعادة بنجاح: ${number(res.restoredProducts)} منتج، ${number(res.restoredInvoices)} فاتورة، و${number(res.restoredCustomers || 0)} زبون.`
      );
    } catch (err) {
      setRestoreMsg(`خطأ في الاستعادة: ${err.message || 'تأكد من صحة ملف JSON'}`);
    } finally {
      setRestoring(false);
    }
  };

  const clearPrintsCache = async () => {
    setClearingCache(true);
    try {
      const res = await api.settings.clearPrintsCache();
      await loadDiagnostics();
      showToast(`تم حذف ${number(res.deletedFiles)} ملف PDF (${formatBytes(res.freedBytes)})`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setClearingCache(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Password & PIN Security */}
      <form onSubmit={(e) => handleCredentialsSave(e, false)} className={`${CARD_CLS} space-y-5 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <h3 className="font-semibold text-foreground">الأمان، كلمة المرور ورمز PIN السريع</h3>
          </div>
          <span className={user?.has_pin ? BADGE_SUCCESS_CLS : BADGE_NEUTRAL_CLS}>
            <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} />
            {user?.has_pin ? 'رمز PIN مفعّل' : 'رمز PIN غير مضبوط'}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLS}>كلمة المرور الحالية *</label>
            <input
              type="password"
              value={credForm.current_password}
              onChange={(e) => setCredForm({ ...credForm, current_password: e.target.value })}
              placeholder="••••••••"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>رمز PIN الجديد (4 إلى 8 أرقام، اختياري)</label>
            <input
              type="password"
              maxLength={8}
              value={credForm.new_pin}
              onChange={(e) => setCredForm({ ...credForm, new_pin: e.target.value })}
              placeholder="مثال: 1234"
              className={`${INPUT_CLS} num-tabular`}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>كلمة المرور الجديدة (اختياري)</label>
            <input
              type="password"
              value={credForm.new_password}
              onChange={(e) => setCredForm({ ...credForm, new_password: e.target.value })}
              placeholder="••••••••"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>تأكيد كلمة المرور الجديدة</label>
            <input
              type="password"
              value={credForm.confirm_password}
              onChange={(e) => setCredForm({ ...credForm, confirm_password: e.target.value })}
              placeholder="••••••••"
              className={INPUT_CLS}
            />
          </div>
        </div>

        {credError && (
          <div className={ALERT_ERROR_CLS}>
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{credError}</span>
          </div>
        )}
        {credSuccess && (
          <div className={ALERT_SUCCESS_CLS}>
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{credSuccess}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <GlowButton type="submit" disabled={credBusy}>
            {credBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            )}
            تحديث كلمة المرور / الـ PIN
          </GlowButton>
          {user?.has_pin && (
            <button
              type="button"
              disabled={credBusy}
              onClick={() => handleCredentialsSave(null, true)}
              className={SECONDARY_BTN_CLS}
            >
              <Trash2 className="h-4 w-4 text-destructive" strokeWidth={1.75} /> إلغاء رمز PIN
            </button>
          )}
        </div>
      </form>

      {/* LAN Wi-Fi Discovery for Phones/Tablets */}
      <div className={`${CARD_CLS} space-y-4 p-4`}>
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Wifi className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <div>
            <h3 className="font-semibold text-foreground">ربط الهاتف والتابلت عبر الشبكة المحلية (Wi-Fi)</h3>
            <p className="text-xs text-muted-foreground">
              افتح أحد العناوين التالية من متصفح أي جهاز متصل بنفس شبكة الـ Wi-Fi ليعمل مباشرة
            </p>
          </div>
        </div>

        {diagErr && <p className="text-xs text-destructive">{diagErr}</p>}

        {diag && diag.lanUrls.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            لم يتم رصد شبكة محلية متصلة حالياً — يعمل النظام محلياً على <code className="num-tabular font-mono">http://localhost:{diag.port}</code>
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {(diag?.lanUrls || []).map((url) => (
              <div
                key={url}
                className="flex min-w-0 items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-2.5"
              >
                <span dir="ltr" className="min-w-0 flex-1 truncate text-start font-mono text-sm font-semibold text-foreground">
                  {url}
                </span>
                <button
                  type="button"
                  onClick={() => copyLanUrl(url)}
                  className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                >
                  <Copy className="h-4 w-4" strokeWidth={1.75} />
                  {copiedUrl === url ? 'تم النسخ!' : 'نسخ'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Backup Export & Restore */}
      <div className={`${CARD_CLS} space-y-4 p-4`}>
        <div>
          <h3 className="font-semibold text-foreground">{t('settings.advanced.backupRestore')}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t('settings.advanced.backupDesc')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <GlowButton onClick={exportBackup}>
            <Download className="h-4 w-4" strokeWidth={1.75} /> {t('settings.advanced.exportBackup')}
          </GlowButton>

          <button
            type="button"
            disabled={downloadingSqlite}
            onClick={downloadSqlite}
            className={SECONDARY_BTN_CLS}
          >
            {downloadingSqlite ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <Database className="h-4 w-4" strokeWidth={1.75} />
            )}
            نسخة SQLite كاملة (.sqlite)
          </button>

          <label className={`${SECONDARY_BTN_CLS} cursor-pointer`}>
            {restoring ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <Upload className="h-4 w-4" strokeWidth={1.75} />
            )}
            {t('settings.advanced.importBackup')}
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleRestoreFile}
            />
          </label>
        </div>

        {restoreMsg && (
          <div className={restoreMsg.startsWith('خطأ') ? ALERT_ERROR_CLS : ALERT_SUCCESS_CLS}>
            <span>{restoreMsg}</span>
          </div>
        )}
      </div>

      {/* Database & Cache Diagnostics */}
      {diag && (
        <div className={`${CARD_CLS} space-y-4 p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-primary" strokeWidth={1.75} />
              <h3 className="font-semibold text-foreground">إحصائيات قاعدة البيانات والملفات</h3>
            </div>
            <button
              type="button"
              disabled={clearingCache || diag.storage.pdfCount === 0}
              onClick={clearPrintsCache}
              className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
            >
              {clearingCache ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              ) : (
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              )}
              مسح PDF المؤقتة ({number(diag.storage.pdfCount)})
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'المنتجات', value: number(diag.counts.products) },
              { label: 'الفواتير', value: number(diag.counts.invoices) },
              { label: 'الزبائن', value: number(diag.counts.customers) },
              { label: 'القوالب', value: number(diag.counts.templates) },
              { label: 'حجم القاعدة', value: formatBytes(diag.storage.dbBytes) },
              { label: 'ملفات PDF', value: formatBytes(diag.storage.pdfBytes) },
            ].map((item) => (
              <div key={item.label} className="rounded-[var(--radius-control)] border border-border bg-transparent p-3">
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="num-tabular mt-1 text-base font-bold text-foreground">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Danger Zone */}
      <div className={`${CARD_CLS} space-y-4 p-4`}>
        <div>
          <h3 className="font-semibold text-foreground">{t('settings.advanced.dangerZone')}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t('settings.advanced.dangerDesc')}</p>
        </div>
        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-4 py-2 text-sm font-medium text-destructive transition-colors hover:opacity-90"
        >
          <RotateCcw className="h-4 w-4" strokeWidth={1.75} /> {t('settings.advanced.resetSettings')}
        </button>
      </div>

      {/* Desktop / Electron Preferences */}
      <div className={`${CARD_CLS} space-y-4 p-4`}>
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Monitor className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <h3 className="font-semibold text-foreground">تفضيلات تطبيق سطح المكتب (Electron)</h3>
        </div>

        <div className="space-y-3">
          <label className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3.5 cursor-pointer">
            <div className="flex items-start gap-3">
              <Power className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
              <div>
                <p className="text-sm font-medium text-foreground">إبقاء الخادم نشطاً في صينية النظام (Tray) عند الإغلاق</p>
                <p className="text-xs text-muted-foreground">يسمح للهواتف المتصلة عبر الشبكة بالبقاء على اتصال حتى عند تصغير النافذة</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.closeToTray !== false}
              onChange={(e) => onUpdateSetting?.({ closeToTray: e.target.checked })}
              className="h-4 w-4 accent-primary"
            />
          </label>

          <label className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3.5 cursor-pointer">
            <div className="flex items-start gap-3">
              <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
              <div>
                <p className="text-sm font-medium text-foreground">دعم شاشة الزبون الثانية (Secondary Display)</p>
                <p className="text-xs text-muted-foreground">عرض سلة المشتريات والإجمالي تلقائياً على الشاشة الخارجية الموصولة بالحاسوب</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.enableCustomerDisplay !== false}
              onChange={(e) => onUpdateSetting?.({ enableCustomerDisplay: e.target.checked })}
              className="h-4 w-4 accent-primary"
            />
          </label>

          <div className="space-y-2 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3.5">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
                <div>
                  <p className="text-sm font-medium text-foreground">السماح بالوصول عبر الشبكة المحلية (LAN)</p>
                  <p className="text-xs text-muted-foreground">
                    الوضع الافتراضي آمن (محلي فقط <code dir="ltr">127.0.0.1</code>). فعّل هذا الخيار فقط إن كنت تربط أجهزة أخرى على نفس شبكة Wi-Fi/LAN. يتطلب إعادة تشغيل البرنامج.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.enableLanAccess === true}
                onChange={(e) => onUpdateSetting?.({ enableLanAccess: e.target.checked })}
                className="h-4 w-4 accent-primary"
              />
            </label>
            {draft.enableLanAccess === true && (
              <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2 text-xs text-warning">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>
                  تحذير أمني: الوصول عبر الشبكة المحلية يستخدم اتصال HTTP غير مشفّر. استخدمه فقط داخل شبكة موثوقة ومحميّة بكلمة مرور، وتأكد من تفعيل حسابات الكاشير ورمز PIN المدير.
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3.5">
            <div>
              <p className="text-sm font-medium text-foreground">الاحتفاظ بالنسخ التلقائية الدورية لقاعدة SQLite</p>
              <p className="text-xs text-muted-foreground">يتم أخذ نسخة احتياطية مضغوطة تلقائياً عند كل إغلاق للبرنامج</p>
            </div>
            <select
              value={String(draft.autoBackupCount ?? 7)}
              onChange={(e) => onUpdateSetting?.({ autoBackupCount: Number(e.target.value) })}
              className={`${INPUT_CLS} w-36`}
            >
              <option value="3">آخر 3 نسخ</option>
              <option value="7">آخر 7 نسخ</option>
              <option value="14">آخر 14 نسخة</option>
              <option value="30">آخر 30 نسخة</option>
            </select>
          </div>

          <div className="space-y-2 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3.5">
            <div>
              <p className="text-sm font-medium text-foreground">مجلد النسخ الاحتياطي الخارجي (قرص آخر أو USB)</p>
              <p className="text-xs text-muted-foreground">
                لحماية البيانات من تلف القرص الرئيسي، تُنسخ كل نسخة تلقائية (مع فحص سلامتها) إلى هذا المجلد مع الإبقاء على النسخة المحلية.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                dir="ltr"
                value={draft.externalBackupFolder || ''}
                onChange={(e) => onUpdateSetting?.({ externalBackupFolder: e.target.value })}
                placeholder="D:\ERP-OTTS-Backups"
                className={`${INPUT_CLS} min-w-0 flex-1 font-mono text-xs`}
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await api.settings.backupNow({
                      externalBackupFolder: draft.externalBackupFolder || '',
                    });
                    if (res.externalWarning) {
                      showToast?.(`نسخة محلية سليمة — تحذير: ${res.externalWarning}`);
                    } else {
                      showToast?.(
                        res.externalPath
                          ? 'تم إنشاء النسخة المحلية والخارجية والتحقق من سلامتهما'
                          : 'تم إنشاء النسخة المحلية والتحقق من سلامتها'
                      );
                    }
                  } catch (err) {
                    showToast?.(err.message || 'تعذر تنفيذ النسخ الاحتياطي');
                  }
                }}
                className={SECONDARY_BTN_CLS}
              >
                نسخ احتياطي الآن والتحقق
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                if (window.electronApp?.openCustomerDisplay) {
                  window.electronApp.openCustomerDisplay({ preview: true });
                } else {
                  window.open('/customer-display', '_blank', 'width=960,height=640');
                }
              }}
              className={SECONDARY_BTN_CLS}
            >
              <Monitor className="h-4 w-4" strokeWidth={1.75} />
              فتح / معاينة شاشة الزبون الثانية
            </button>
          </div>
        </div>
      </div>

      {/* Auto-Update (GitHub Releases / electron-updater) */}
      <div className={`${CARD_CLS} space-y-4 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <h3 className="font-semibold text-foreground">التحديثات التلقائية (Auto-Update)</h3>
          </div>
          <span
            className={
              updaterState?.status === 'downloaded' || updaterState?.status === 'up-to-date'
                ? BADGE_SUCCESS_CLS
                : BADGE_NEUTRAL_CLS
            }
          >
            {updaterState?.status === 'checking'
              ? 'جاري الفحص...'
              : updaterState?.status === 'available'
                ? `تحديث متوفر v${updaterState.availableVersion}`
                : updaterState?.status === 'downloading'
                  ? `جاري التنزيل ${updaterState.progress || 0}%`
                  : updaterState?.status === 'downloaded'
                    ? `جاهز للتثبيت v${updaterState.availableVersion}`
                    : updaterState?.status === 'up-to-date'
                      ? 'آخر إصدار مثبّت'
                      : updaterState?.status === 'offline'
                        ? 'غير متصل بالإنترنت'
                        : updaterState?.status === 'error'
                          ? 'تعذر التحقق'
                          : updaterState?.status === 'dev'
                            ? 'وضع التطوير'
                            : 'متصفح محلي'}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          يتحقق البرنامج تلقائياً عند توفر الإنترنت من قناة الإصدارات الرسمية (GitHub Releases) وينزّل التحديثات في الخلفية دون مقاطعة نقطة البيع. يتم التثبيت عند إغلاق البرنامج أو بالضغط على إعادة التشغيل.
        </p>

        {updaterState?.status === 'downloading' && (
          <div className="space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${Math.max(2, Math.min(100, updaterState.progress || 0))}%` }}
              />
            </div>
            <p className="num-tabular text-xs text-muted-foreground">
              {formatBytes(updaterState.transferredBytes)} / {formatBytes(updaterState.totalBytes)} ({updaterState.progress || 0}%)
            </p>
          </div>
        )}

        {updaterState?.error && (
          <p className="text-xs text-muted-foreground">{updaterState.error}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="num-tabular text-xs text-muted-foreground">
            الإصدار الحالي: <span className="font-mono font-semibold text-foreground">v{updaterState?.currentVersion || '1.0.4'}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {window.electronApp?.checkForUpdates && (
              <button
                type="button"
                disabled={checkingUpdate || updaterState?.status === 'checking' || updaterState?.status === 'downloading'}
                onClick={handleCheckUpdates}
                className={SECONDARY_BTN_CLS}
              >
                {checkingUpdate || updaterState?.status === 'checking' ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
                )}
                التحقق من التحديثات
              </button>
            )}
            {updaterState?.status === 'downloaded' && (
              <GlowButton
                type="button"
                onClick={() => window.electronApp?.installUpdate?.()}
              >
                <Download className="h-4 w-4" strokeWidth={1.75} />
                إعادة التشغيل والتثبيت الآن
              </GlowButton>
            )}
          </div>
        </div>
      </div>

      {/* System Runtime Info */}
      <div className={`${CARD_CLS} space-y-4 p-4`}>
        <div>
          <h3 className="font-semibold text-foreground">{t('settings.advanced.about')}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t('settings.advanced.aboutDesc')}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3">
            <HardDrive className="h-5 w-5 text-success" strokeWidth={1.75} />
            <div>
              <p className="text-sm font-semibold text-foreground">
                {t('app.name')} · {diag?.runtime === 'electron' ? 'بيئة سطح المكتب Electron' : 'وضع الخادم المحلي'}
              </p>
              <p className="num-tabular text-xs text-muted-foreground">
                {updaterState?.currentVersion ? `الإصدار ${updaterState.currentVersion}` : t('settings.advanced.version')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3">
            <WifiOff className="h-5 w-5 text-primary" strokeWidth={1.75} />
            <div>
              <p className="text-sm font-semibold text-foreground">
                {t('settings.advanced.offlineMode')}
              </p>
              <p className="text-xs text-muted-foreground">{t('settings.advanced.offlineDesc')}</p>
            </div>
          </div>
        </div>
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          {t('settings.advanced.printNote')}
        </p>
      </div>

      <ConfirmDialog
        open={!!pendingRestore}
        title="استعادة النسخة الاحتياطية"
        message={
          pendingRestore
            ? `سيتم استيراد ${number(pendingRestore.prodCount)} منتج، ${number(pendingRestore.invCount)} فاتورة، و${number(pendingRestore.custCount)} زبون وتطبيق الإعدادات مع الحفاظ على حسابات الدخول. هل تريد المتابعة؟`
            : ''
        }
        confirmLabel="متابعة الاستعادة"
        onCancel={() => setPendingRestore(null)}
        onConfirm={confirmRestore}
      />
    </div>
  );
}
