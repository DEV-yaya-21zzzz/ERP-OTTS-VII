import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  MapPin,
  Phone,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import { PAYMENT_LABELS } from '../lib/fiscal';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from '../components/GlowButton';
import EntityAvatar from '../components/EntityAvatar';
import AvatarPicker from '../components/AvatarPicker';
import LedgerPanel from '../components/LedgerPanel';
import PurchaseOrderModal from '../components/PurchaseOrderModal';
import ConfirmDialog from '../components/ConfirmDialog';
import ManagerConfirmModal from '../components/products/ManagerConfirmModal';

export default function SupplierProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(searchParams.get('tab') || 'ledger');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [poModal, setPoModal] = useState(false);
  const [pinModal, setPinModal] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.suppliers.get(id);
      const s = res.supplier || res;
      setData({ ...res, supplier: s });
      setForm({
        name: s.name || '',
        phone: s.phone || '',
        phone2: s.phone2 || '',
        email: s.email || '',
        contact_person: s.contact_person || '',
        wilaya: s.wilaya || '',
        commune: s.commune || '',
        address: s.address || '',
        bank_account: s.bank_account || '',
        rc: s.rc || '',
        nif: s.nif || '',
        nis: s.nis || '',
        ai: s.ai || '',
        credit_limit: s.credit_limit || 0,
        payment_terms_days: s.payment_terms_days || 0,
        avatar_url: s.avatar_url || '',
        avatar_thumb: s.avatar_thumb || '',
        notes: s.notes || '',
      });
    } catch (err) {
      setError(err.message || 'تعذر تحميل ملف المورد');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const s = data?.supplier;

  const commitSave = async (managerAuth = null) => {
    setSaving(true);
    setError('');
    setMsg('');
    try {
      const payload = {
        ...form,
        name: String(form.name || '').trim(),
        credit_limit: Number(form.credit_limit) || 0,
        payment_terms_days: Number(form.payment_terms_days) || 0,
        ...(managerAuth ? { manager_auth: managerAuth } : {}),
      };
      await api.suppliers.update(id, payload);
      setPinModal(false);
      setMsg('تم حفظ تعديلات ملف المورد بنجاح');
      await load();
    } catch (err) {
      if (err.message?.includes('PIN') || err.message?.includes('المدير')) {
        throw err;
      }
      setError(err.message || 'تعذر حفظ التعديلات');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!String(form.name || '').trim()) {
      setError('اسم المورد مطلوب');
      return;
    }
    const prevLimit = Number(s?.credit_limit || 0);
    const nextLimit = Number(form.credit_limit || 0);
    if (nextLimit > prevLimit + 0.01) {
      setPinModal(true);
      return;
    }
    await commitSave(null);
  };

  const handlePdf = async () => {
    setPdfBusy(true);
    try {
      await api.print.downloadPdf(api.suppliers.statementPdfUrl(id, true), `supplier-statement-${s?.code || id}.pdf`);
    } catch (err) {
      setError(err.message || 'تعذر تحميل كشف الحساب');
    } finally {
      setPdfBusy(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await api.suppliers.remove(id);
      navigate('/suppliers');
    } catch (err) {
      setError(err.message || 'تعذر حذف المورد');
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !s) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" strokeWidth={1.75} />
      </div>
    );
  }

  if (!s) {
    return (
      <div className="space-y-4">
        {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
        <Link to="/suppliers" className={SECONDARY_BTN_CLS}>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} /> العودة لقائمة الموردين
        </Link>
      </div>
    );
  }

  const netVal = Number(s.net_balance) || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <Link to="/suppliers" className="inline-flex items-center gap-1.5 font-semibold hover:text-primary">
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} /> قسم الموردين
          <span className="text-border">/</span>
          <span className="num-tabular font-mono text-foreground">{s.code || 'ملف'}</span>
        </Link>
      </div>

      {/* Hero Profile Header */}
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-5 p-6`}>
        <div className="flex min-w-0 items-center gap-4">
          <EntityAvatar src={s.avatar_url || s.avatar_thumb} name={s.name} size="xl" shape="rounded" />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-bold text-foreground">{s.name}</h1>
              {s.code && <span className={`${BADGE_NEUTRAL_CLS} num-tabular shrink-0 whitespace-nowrap font-mono`}>{s.code}</span>}
              {s.contact_person && <span className={`${BADGE_NEUTRAL_CLS} whitespace-nowrap`}>المسؤول: {s.contact_person}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              {s.phone && (
                <span className="num-tabular flex items-center gap-1 whitespace-nowrap">
                  <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span dir="ltr">{s.phone}{s.phone2 ? ` / ${s.phone2}` : ''}</span>
                </span>
              )}
              {(s.wilaya || s.commune) && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {[s.wilaya, s.commune].filter(Boolean).join(' · ')}
                </span>
              )}
              {s.payment_terms_days > 0 && (
                <span className="num-tabular">مهلة السداد: {s.payment_terms_days} يوم</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setPoModal(true)} className={`${SECONDARY_BTN_CLS} min-h-10 px-4 text-xs`}>
            <ShoppingBag className="h-4 w-4" strokeWidth={1.75} /> فاتورة شراء / توريد
          </button>
          <button type="button" disabled={pdfBusy} onClick={handlePdf} className={`${SECONDARY_BTN_CLS} min-h-10 px-4 text-xs`}>
            {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <Download className="h-4 w-4" strokeWidth={1.75} />}
            كشف PDF
          </button>
          <GlowButton onClick={() => setTab('ledger')}>
            <Wallet className="h-4 w-4" strokeWidth={1.75} /> تسوية دفعة
          </GlowButton>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={`${CARD_CLS} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-muted-foreground">إجمالي التوريدات</p>
          <p className="num-tabular mt-2 whitespace-nowrap text-lg font-bold text-foreground sm:text-2xl">{currency(s.total_purchased)}</p>
          <p className="num-tabular mt-1 text-xs text-muted-foreground">{number(s.purchases_count)} فواتير شراء</p>
        </div>
        <div className={`${CARD_CLS} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-muted-foreground">التوريد بالآجل</p>
          <p className="num-tabular mt-2 whitespace-nowrap text-lg font-bold text-foreground sm:text-2xl">{currency(s.credit_purchased)}</p>
          <p className="num-tabular mt-1 whitespace-nowrap text-xs text-muted-foreground">
            السقف: {s.credit_limit > 0 ? currency(s.credit_limit) : 'مفتوح'}
          </p>
        </div>
        <div className={`${CARD_CLS} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-muted-foreground">إجمالي المدفوع للمورد</p>
          <p className="num-tabular mt-2 whitespace-nowrap text-lg font-bold text-success sm:text-2xl">{currency(s.total_paid)}</p>
          <p className="num-tabular mt-1 text-xs text-muted-foreground">
            منها {currency(s.total_settlements || 0)} تسويات دفتر
          </p>
        </div>
        <div className={`${CARD_CLS} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-muted-foreground">
            {netVal > 0 ? 'الدين المستحق للمورد' : netVal < 0 ? 'رصيد تسبيق لنا لدى المورد' : 'صافي الرصيد الحالي'}
          </p>
          <p className={`num-tabular mt-2 whitespace-nowrap text-lg font-bold sm:text-2xl ${netVal > 0 ? 'text-destructive' : netVal < 0 ? 'text-success' : 'text-foreground'}`}>
            {currency(Math.abs(netVal))}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {netVal > 0 ? 'واجب التسديد للمورد' : netVal < 0 ? 'تسبيق مدفوع مسبقاً' : 'الحساب مصفّى'}
          </p>
        </div>
      </div>

      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
      {msg && (
        <div className={ALERT_SUCCESS_CLS}>
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{msg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className={SEGMENT_WRAP_CLS}>
        <button type="button" onClick={() => setTab('ledger')} className={segmentBtnCls(tab === 'ledger')}>
          <Wallet className="h-4 w-4" strokeWidth={1.75} /> الدفتر وسجل التاريخ
        </button>
        <button type="button" onClick={() => setTab('purchases')} className={segmentBtnCls(tab === 'purchases')}>
          <ShoppingBag className="h-4 w-4" strokeWidth={1.75} /> فواتير الشراء ({number(data.purchasesTotal ?? data.purchases.length)})
        </button>
        <button type="button" onClick={() => setTab('profile')} className={segmentBtnCls(tab === 'profile')}>
          <Building2 className="h-4 w-4" strokeWidth={1.75} /> تعديل البروفايل والشعار
        </button>
      </div>

      {tab === 'ledger' && (
        <LedgerPanel
          entityType="supplier"
          entityId={s.id}
          balanceDue={s.debt_balance}
          advanceBalance={s.advance_balance}
          openDocs={data.openPurchases || []}
          payments={data.payments || []}
          onChanged={load}
        />
      )}

      {tab === 'purchases' && (
        <div className={`overflow-x-auto ${CARD_CLS}`}>
          {(data.purchases || []).length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">لا توجد فواتير شراء مسجلة لهذا المورد بعد</p>
          ) : (
            <table className="w-full min-w-[780px] text-start text-sm">
              <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-semibold">رقم الفاتورة</th>
                  <th className="px-5 py-3 font-semibold">التاريخ</th>
                  <th className="px-5 py-3 font-semibold">الدفع</th>
                  <th className="px-5 py-3 font-semibold">الإجمالي</th>
                  <th className="px-5 py-3 font-semibold">المدفوع</th>
                  <th className="px-5 py-3 font-semibold">المتبقي</th>
                  <th className="px-5 py-3 font-semibold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/30">
                    <td className="num-tabular px-5 py-3 font-mono text-xs font-bold text-foreground">{p.purchase_number}</td>
                    <td className="num-tabular px-5 py-3 text-xs text-muted-foreground">{String(p.created_at || '').slice(0, 16)}</td>
                    <td className="px-5 py-3 text-xs">{PAYMENT_LABELS[p.payment_method] || p.payment_method}</td>
                    <td className="num-tabular px-5 py-3 font-semibold text-foreground">{currency(p.total_amount)}</td>
                    <td className="num-tabular px-5 py-3 text-xs text-success">{currency(p.paid_amount)}</td>
                    <td className="num-tabular px-5 py-3 text-xs font-semibold text-destructive">
                      {p.remaining > 0 ? currency(p.remaining) : '—'}
                    </td>
                    <td className="px-5 py-3">
                      {p.remaining > 0.01 ? (
                        <span className={BADGE_DANGER_CLS}>متبقٍ</span>
                      ) : (
                        <span className={BADGE_SUCCESS_CLS}>خالصة</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'profile' && form && (
        <form onSubmit={handleSave} className={`${CARD_CLS} space-y-6 p-6`}>
          <AvatarPicker
            name={form.name}
            value={form.avatar_url}
            onChange={({ avatar_url, avatar_thumb }) => setForm((f) => ({ ...f, avatar_url, avatar_thumb }))}
            onError={(errMsg) => setError(errMsg)}
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className={LABEL_CLS}>اسم المورد / الشركة *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>رقم الهاتف الرئيسي</label>
              <input dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div>
              <label className={LABEL_CLS}>هاتف ثانوي / واتساب</label>
              <input dir="ltr" value={form.phone2} onChange={(e) => setForm({ ...form, phone2: e.target.value })} className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div>
              <label className={LABEL_CLS}>اسم الشخص المسؤول</label>
              <input value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>البريد الإلكتروني</label>
              <input dir="ltr" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>حساب CCP / BaridiMob / RIB</label>
              <input dir="ltr" value={form.bank_account} onChange={(e) => setForm({ ...form, bank_account: e.target.value })} className={`${INPUT_CLS} num-tabular font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLS}>الولاية</label>
              <input value={form.wilaya} onChange={(e) => setForm({ ...form, wilaya: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>البلدية</label>
              <input value={form.commune} onChange={(e) => setForm({ ...form, commune: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>العنوان التفصيلي</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={INPUT_CLS} />
            </div>
          </div>

          <div className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className={LABEL_CLS}>سقف التعامل / الدين (رفع السقف يطلب PIN)</label>
              <input
                type="number"
                min="0"
                step="100"
                value={form.credit_limit}
                onChange={(e) => setForm({ ...form, credit_limit: e.target.value })}
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>مهلة السداد (أيام)</label>
              <input
                type="number"
                min="0"
                max="365"
                value={form.payment_terms_days}
                onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })}
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
          </div>

          <div className="space-y-4 rounded-[var(--radius-card)] border border-border bg-muted/30 p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Building2 className="h-4 w-4 text-primary" strokeWidth={1.75} /> البيانات الجبائية B2B
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className={LABEL_CLS}>السجل التجاري (RC)</label>
                <input dir="ltr" value={form.rc} onChange={(e) => setForm({ ...form, rc: e.target.value })} className={`${INPUT_CLS} num-tabular font-mono`} />
              </div>
              <div>
                <label className={LABEL_CLS}>الرقم الجبائي (NIF)</label>
                <input dir="ltr" value={form.nif} onChange={(e) => setForm({ ...form, nif: e.target.value })} className={`${INPUT_CLS} num-tabular font-mono`} />
              </div>
              <div>
                <label className={LABEL_CLS}>الإحصائي (NIS)</label>
                <input dir="ltr" value={form.nis} onChange={(e) => setForm({ ...form, nis: e.target.value })} className={`${INPUT_CLS} num-tabular font-mono`} />
              </div>
              <div>
                <label className={LABEL_CLS}>المادة الضريبية (AI)</label>
                <input dir="ltr" value={form.ai} onChange={(e) => setForm({ ...form, ai: e.target.value })} className={`${INPUT_CLS} num-tabular font-mono`} />
              </div>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>ملاحظات</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={`${INPUT_CLS} min-h-20 resize-none`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-4 text-xs font-semibold text-destructive hover:opacity-90"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} /> حذف ملف المورد
            </button>
            <GlowButton type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />}
              حفظ التعديلات
            </GlowButton>
          </div>
        </form>
      )}

      {poModal && (
        <PurchaseOrderModal
          suppliers={[s]}
          initialSupplierId={s.id}
          onClose={() => setPoModal(false)}
          onSaved={() => {
            setPoModal(false);
            load();
          }}
        />
      )}

      <ManagerConfirmModal
        open={pinModal}
        title="تأكيد المدير لرفع سقف التعامل"
        message={`أنت بصدد رفع سقف الدين لدى المورد من ${currency(s.credit_limit)} إلى ${currency(form?.credit_limit || 0)}. أدخل رمز PIN أو كلمة مرور المدير.`}
        confirmLabel="اعتماد وحفظ"
        onCancel={() => setPinModal(false)}
        onConfirm={commitSave}
      />

      <ConfirmDialog
        open={deleteOpen}
        danger
        busy={deleting}
        title="حذف ملف المورد"
        message={`هل تريد حذف المورد "${s.name}"؟ يشترط تصفية الرصيد (0 دج) وستبقى فواتير التوريد السابقة محفوظة بالاسم.`}
        confirmLabel="حذف نهائي"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
