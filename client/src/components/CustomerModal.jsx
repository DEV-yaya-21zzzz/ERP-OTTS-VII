import { useEffect, useState } from 'react';
import { Building2, FileDigit, Loader2, MapPin, Phone, User, Wallet, X } from 'lucide-react';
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

const EMPTY_CUST = {
  name: '',
  phone: '',
  email: '',
  wilaya: '',
  commune: '',
  address: '',
  rc: '',
  nif: '',
  nis: '',
  ai: '',
  price_tier: 'retail',
  discount_percent: 0,
  credit_limit: 0,
  notes: '',
};

export default function CustomerModal({ customer, onClose, onSaved }) {
  const [form, setForm] = useState({ ...EMPTY_CUST, ...customer });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({ ...EMPTY_CUST, ...customer });
  }, [customer]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const save = async (e) => {
    e?.preventDefault();
    setError('');
    if (!String(form.name || '').trim()) {
      setError('اسم الزبون مطلوب');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        name: String(form.name).trim(),
        discount_percent: Number(form.discount_percent) || 0,
        credit_limit: Number(form.credit_limit) || 0,
      };
      const saved = customer?.id
        ? await api.customers.update(customer.id, payload)
        : await api.customers.create(payload);
      onSaved?.(saved);
    } catch (err) {
      setError(err.message || 'تعذر حفظ بيانات الزبون');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !saving && onClose?.()}>
      <form
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full max-w-2xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <User className="h-5 w-5 text-primary" strokeWidth={1.75} />
            <h2 className="text-lg font-bold text-foreground">
              {customer?.id ? 'تعديل ملف الزبون' : 'إضافة زبون جديد'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>الاسم / المؤسسة *</label>
              <input
                autoFocus
                required
                value={form.name}
                onChange={set('name')}
                placeholder="مثال: شركة الأمل أو أحمد بن علي"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>
                <span className="flex items-center gap-1.5">
                  <Phone className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> رقم الهاتف
                </span>
              </label>
              <input
                value={form.phone}
                onChange={set('phone')}
                placeholder="05 XX XX XX XX"
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={LABEL_CLS}>
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> الولاية
                </span>
              </label>
              <input value={form.wilaya} onChange={set('wilaya')} placeholder="الجزائر" className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>البلدية</label>
              <input value={form.commune} onChange={set('commune')} placeholder="باب الزوار" className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>البريد الإلكتروني</label>
              <input type="email" dir="ltr" value={form.email} onChange={set('email')} placeholder="client@mail.dz" className={INPUT_CLS} />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>العنوان التفصيلي</label>
            <input value={form.address} onChange={set('address')} placeholder="الحي، الشارع، رقم المحل" className={INPUT_CLS} />
          </div>

          {/* Pricing & Credit */}
          <div className="rounded-xl border border-border bg-muted/35 p-4 space-y-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Wallet className="h-4 w-4 text-primary" strokeWidth={1.75} /> التسعير والبيع بالآجل (الكارني)
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className={LABEL_CLS}>شريحة السعر</label>
                <select value={form.price_tier} onChange={set('price_tier')} className={INPUT_CLS}>
                  <option value="retail">سعر التجزئة</option>
                  <option value="half_wholesale">نصف الجملة</option>
                  <option value="wholesale">سعر الجملة</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>سقف الدين الأقصى (0 = مفتوح)</label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={form.credit_limit}
                  onChange={set('credit_limit')}
                  className={`${INPUT_CLS} num-tabular`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>خصم تلقائي VIP (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={form.discount_percent}
                  onChange={set('discount_percent')}
                  className={`${INPUT_CLS} num-tabular`}
                />
              </div>
            </div>
          </div>

          {/* Algerian B2B Fiscal Info */}
          <div className="rounded-xl border border-border bg-muted/35 p-4 space-y-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Building2 className="h-4 w-4 text-primary" strokeWidth={1.75} /> البيانات الجبائية B2B (الجزائر - اختياري)
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={LABEL_CLS}>
                  <span className="flex items-center gap-1.5"><FileDigit className="h-3.5 w-3.5" /> السجل التجاري (RC)</span>
                </label>
                <input value={form.rc} onChange={set('rc')} placeholder="21/00-0000000B00" className={`${INPUT_CLS} num-tabular`} />
              </div>
              <div>
                <label className={LABEL_CLS}>التعريف الجبائي (NIF)</label>
                <input value={form.nif} onChange={set('nif')} placeholder="000000000000000" className={`${INPUT_CLS} num-tabular`} />
              </div>
              <div>
                <label className={LABEL_CLS}>التعريف الإحصائي (NIS)</label>
                <input value={form.nis} onChange={set('nis')} placeholder="000000000000000" className={`${INPUT_CLS} num-tabular`} />
              </div>
              <div>
                <label className={LABEL_CLS}>المادة الضريبية (AI)</label>
                <input value={form.ai} onChange={set('ai')} placeholder="00000000000" className={`${INPUT_CLS} num-tabular`} />
              </div>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>ملاحظات</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={set('notes')}
              className={`${INPUT_CLS} min-h-16 resize-none`}
              placeholder="ملاحظات إضافية حول الزبون أو مواعيد الدفع…"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-border px-6 py-4">
          <button type="button" disabled={saving} onClick={onClose} className={SECONDARY_BTN_CLS}>
            إلغاء
          </button>
          <GlowButton type="submit" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />}
            {customer?.id ? 'حفظ التعديلات' : 'حفظ الزبون'}
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
