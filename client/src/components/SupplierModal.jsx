import { useState } from 'react';
import { AlertTriangle, Building2, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import GlowButton from './GlowButton';
import AvatarPicker from './AvatarPicker';

const EMPTY = {
  name: '',
  phone: '',
  phone2: '',
  email: '',
  contact_person: '',
  wilaya: '',
  commune: '',
  address: '',
  bank_account: '',
  rc: '',
  nif: '',
  nis: '',
  ai: '',
  credit_limit: 0,
  payment_terms_days: 0,
  avatar_url: '',
  avatar_thumb: '',
  notes: '',
};

export default function SupplierModal({ supplier, onClose, onSaved }) {
  const [form, setForm] = useState({ ...EMPTY, ...supplier });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('اسم المورد مطلوب');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = {
        ...form,
        credit_limit: Number(form.credit_limit) || 0,
        payment_terms_days: Number(form.payment_terms_days) || 0,
      };
      const saved = supplier?.id
        ? await api.suppliers.update(supplier.id, payload)
        : await api.suppliers.create(payload);
      onSaved?.(saved);
    } catch (err) {
      setError(err.message || 'تعذر حفظ بيانات المورد');
      setBusy(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full max-w-2xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-primary" strokeWidth={1.75} />
            <h2 className="text-base font-bold text-foreground">
              {supplier?.id ? 'تعديل بيانات المورد' : 'إضافة مورد جديد'}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {error && (
            <div className={ALERT_ERROR_CLS}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <AvatarPicker
            name={form.name}
            value={form.avatar_url || form.avatar_thumb}
            onChange={({ avatar_url, avatar_thumb }) => setForm((f) => ({ ...f, avatar_url, avatar_thumb }))}
            onError={setError}
            size="lg"
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>اسم المورد / الشركة *</label>
              <input required autoFocus value={form.name} onChange={set('name')} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>رقم الهاتف الرئيسي</label>
              <input dir="ltr" value={form.phone} onChange={set('phone')} placeholder="05XX XX XX XX" className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div>
              <label className={LABEL_CLS}>هاتف ثانوي / واتساب</label>
              <input dir="ltr" value={form.phone2} onChange={set('phone2')} placeholder="اختياري" className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div>
              <label className={LABEL_CLS}>اسم الشخص المسؤول</label>
              <input value={form.contact_person} onChange={set('contact_person')} placeholder="اختياري" className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>الولاية</label>
              <input value={form.wilaya} onChange={set('wilaya')} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>البلدية</label>
              <input value={form.commune} onChange={set('commune')} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>البريد الإلكتروني</label>
              <input dir="ltr" type="email" value={form.email} onChange={set('email')} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>حساب CCP / BaridiMob / RIB</label>
              <input dir="ltr" value={form.bank_account} onChange={set('bank_account')} className={`${INPUT_CLS} num-tabular font-mono`} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label className={LABEL_CLS}>سقف التعامل / الدين</label>
              <input type="number" min="0" step="100" value={form.credit_limit} onChange={set('credit_limit')} className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div className="sm:col-span-1">
              <label className={LABEL_CLS}>مهلة السداد (أيام)</label>
              <input type="number" min="0" max="365" value={form.payment_terms_days} onChange={set('payment_terms_days')} className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div className="sm:col-span-1">
              <label className={LABEL_CLS}>العنوان</label>
              <input value={form.address} onChange={set('address')} className={INPUT_CLS} />
            </div>
          </div>

          <div className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-transparent p-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>السجل التجاري (RC)</label>
              <input dir="ltr" value={form.rc} onChange={set('rc')} className={`${INPUT_CLS} num-tabular font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>الرقم الجبائي (NIF)</label>
              <input dir="ltr" value={form.nif} onChange={set('nif')} className={`${INPUT_CLS} num-tabular font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>الإحصائي (NIS)</label>
              <input dir="ltr" value={form.nis} onChange={set('nis')} className={`${INPUT_CLS} num-tabular font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>المادة الضريبية (AI)</label>
              <input dir="ltr" value={form.ai} onChange={set('ai')} className={`${INPUT_CLS} num-tabular font-mono`} />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>ملاحظات</label>
            <input value={form.notes} onChange={set('notes')} className={INPUT_CLS} />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-4 py-3">
          <button type="button" disabled={busy} onClick={onClose} className={SECONDARY_BTN_CLS}>إلغاء</button>
          <GlowButton type="submit" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />}
            {busy ? 'جارٍ الحفظ…' : supplier?.id ? 'حفظ التعديلات' : 'إضافة المورد'}
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
