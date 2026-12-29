import { useState } from 'react';
import { Loader2, ShieldCheck, X } from 'lucide-react';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../../lib/ui';
import GlowButton from '../GlowButton';

export default function ManagerConfirmModal({
  open,
  title = 'تأكيد المدير',
  message = 'أدخل رمز PIN السريع أو كلمة مرور المدير للمتابعة.',
  confirmLabel = 'تأكيد وتنفيذ',
  onCancel,
  onConfirm,
}) {
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState('pin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (mode === 'pin' && !pin.trim()) {
      setError('أدخل رمز PIN أو انتقل لخيار كلمة المرور');
      return;
    }
    if (mode === 'password' && !password) {
      setError('أدخل كلمة مرور المدير');
      return;
    }
    setBusy(true);
    try {
      await onConfirm(mode === 'pin' ? { pin: pin.trim() } : { password });
      setPin('');
      setPassword('');
    } catch (err) {
      setError(err.message || 'فشل التحقق من الصلاحية');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onCancel?.()}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md ${MODAL_PANEL_CLS}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="manager-confirm-title"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" strokeWidth={1.75} />
            <h3 id="manager-confirm-title" className="text-base font-bold text-foreground">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="إغلاق"
            className="rounded-[var(--radius-control)] p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-sm leading-relaxed text-muted-foreground">{message}</p>
          {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setMode('pin'); setError(''); }}
              className={`flex-1 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold transition-colors ${
                mode === 'pin'
                  ? 'border-primary bg-accent text-accent-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              رمز PIN السريع
            </button>
            <button
              type="button"
              onClick={() => { setMode('password'); setError(''); }}
              className={`flex-1 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold transition-colors ${
                mode === 'password'
                  ? 'border-primary bg-accent text-accent-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              كلمة المرور
            </button>
          </div>

          {mode === 'pin' ? (
            <div>
              <label className={LABEL_CLS}>رمز PIN المدير</label>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                autoComplete="off"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className={`${INPUT_CLS} num-tabular text-center tracking-widest`}
              />
            </div>
          ) : (
            <div>
              <label className={LABEL_CLS}>كلمة مرور المدير</label>
              <input
                type="password"
                autoFocus
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={INPUT_CLS}
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-4 py-3">
          <button type="button" disabled={busy} onClick={onCancel} className={SECONDARY_BTN_CLS}>
            إلغاء
          </button>
          <GlowButton type="submit" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />}
            {confirmLabel}
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
