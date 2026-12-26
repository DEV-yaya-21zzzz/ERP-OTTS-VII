import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  MapPin,
  Phone,
  ShoppingCart,
  Trash2,
  User,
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
  BADGE_PRIMARY_CLS,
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
import ConfirmDialog from '../components/ConfirmDialog';
import ManagerConfirmModal from '../components/products/ManagerConfirmModal';

const TIER_LABELS = {
  retail: 'تجزئة',
  half_wholesale: 'نصف جملة',
  wholesale: 'جملة',
};

export default function CustomerProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(searchParams.get('tab') || 'ledger');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pinModal, setPinModal] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [redeemQty, setRedeemQty] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.customers.get(id);
      setData(res);
      setForm({
        name: res.customer.name || '',
        phone: res.customer.phone || '',
        phone2: res.customer.phone2 || '',
        email: res.customer.email || '',
        contact_person: res.customer.contact_person || '',
        wilaya: res.customer.wilaya || '',
        commune: res.customer.commune || '',
        address: res.customer.address || '',
        bank_account: res.customer.bank_account || '',
        rc: res.customer.rc || '',
        nif: res.customer.nif || '',
        nis: res.customer.nis || '',
        ai: res.customer.ai || '',
        price_tier: res.customer.price_tier || 'retail',
        discount_percent: res.customer.discount_percent || 0,
        credit_limit: res.customer.credit_limit || 0,
        payment_terms_days: res.customer.payment_terms_days || 0,
        avatar_url: res.customer.avatar_url || '',
        avatar_thumb: res.customer.avatar_thumb || '',
        notes: res.customer.notes || '',
      });
    } catch (err) {
      setError(err.message || 'تعذر تحميل ملف الزبون');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const c = data?.customer;

  const commitSave = async (managerAuth = null) => {
    setSaving(true);
    setError('');
    setMsg('');
    try {
      const payload = {
        ...form,
        name: String(form.name || '').trim(),
        discount_percent: Number(form.discount_percent) || 0,
        credit_limit: Number(form.credit_limit) || 0,
        payment_terms_days: Number(form.payment_terms_days) || 0,
        ...(managerAuth ? { manager_auth: managerAuth } : {}),
      };
      await api.customers.update(id, payload);
      setPinModal(false);
      setMsg('تم حفظ تعديلات البروفايل بنجاح');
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
      setError('اسم الزبون مطلوب');
      return;
    }
    const prevLimit = Number(c?.credit_limit || 0);
    const nextLimit = Number(form.credit_limit || 0);
    if (nextLimit > prevLimit + 0.01) {
      setPinModal(true);
      return;
    }
    await commitSave(null);
  };

  const handleRedeem = async () => {
    const pts = Math.round(Number(redeemQty) || 0);
    if (!pts || pts <= 0) return;
    setError('');
    setMsg('');
    try {
      await api.customers.redeemPoints(id, { points: pts });
      setRedeemQty('');
      setMsg(`تم استبدال ${number(pts)} نقطة ولاء بنجاح`);
      await load();
    } catch (err) {
      setError(err.message || 'تعذر استبدال النقاط');
    }
  };

  const handlePdf = async () => {
    setPdfBusy(true);
    try {
      await api.print.downloadPdf(api.customers.statementPdfUrl(id, true), `customer-statement-${c?.code || id}.pdf`);
    } catch (err) {
      setError(err.message || 'تعذر تحميل كشف الحساب');
    } finally {
      setPdfBusy(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await api.customers.remove(id);
      navigate('/customers');
    } catch (err) {
      setError(err.message || 'تعذر حذف الزبون');
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !c) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" strokeWidth={1.75} />
      </div>
    );
  }

  if (!c) {
    return (
      <div className="space-y-4">
        {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
        <Link to="/customers" className={SECONDARY_BTN_CLS}>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} /> العودة لقائمة الزبائن
        </Link>
      </div>
    );
  }

  const netVal = Number(c.net_balance) || 0;
  const overLimit = c.credit_limit > 0 && c.balance_due >= c.credit_limit;

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <Link to="/customers" className="inline-flex items-center gap-1.5 font-semibold hover:text-primary">
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} /> قسم الزبائن
          <span className="text-border">/</span>
          <span className="num-tabular font-mono text-foreground">{c.code || 'ملف'}</span>
        </Link>
        {overLimit && (
          <span className={BADGE_DANGER_CLS}>تجاوز سقف الدين ({currency(c.credit_limit)})</span>
        )}
      </div>

      {/* Hero Profile Header */}
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-5 p-6`}>
        <div className="flex min-w-0 items-center gap-4">
          <EntityAvatar src={c.avatar_url || c.avatar_thumb} name={c.name} size="xl" />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-bold text-foreground">{c.name}</h1>
              {c.code && <span className={`${BADGE_NEUTRAL_CLS} num-tabular shrink-0 whitespace-nowrap font-mono`}>{c.code}</span>}
              <span className={`${BADGE_PRIMARY_CLS} whitespace-nowrap`}>{TIER_LABELS[c.price_tier] || 'تجزئة'}</span>
              {c.discount_percent > 0 && <span className={`${BADGE_SUCCESS_CLS} whitespace-nowrap`}>خصم VIP {c.discount_percent}%</span>}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              {c.phone && (
                <span className="num-tabular flex items-center gap-1 whitespace-nowrap">
                  <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span dir="ltr">{c.phone}{c.phone2 ? ` / ${c.phone2}` : ''}</span>
                </span>
              )}
              {(c.wilaya || c.commune) && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {[c.wilaya, c.commune].filter(Boolean).join(' · ')}
                </span>
              )}
              {c.payment_terms_days > 0 && (
                <span className="num-tabular">مهلة السداد: {c.payment_terms_days} يوم</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/pos?customer=${encodeURIComponent(c.id)}`} className={`${SECONDARY_BTN_CLS} min-h-10 px-4 text-xs`}>
            <ShoppingCart className="h-4 w-4" strokeWidth={1.75} /> بيع لهذا الزبون
          </Link>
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
          <p className="text-xs font-medium text-muted-foreground">إجمالي المشتريات</p>
          <p className="num-tabular mt-2 whitespace-nowrap text-lg font-bold text-foreground sm:text-2xl">{currency(c.total_spent)}</p>
          <p className="num-tabular mt-1 text-xs text-muted-foreground">{number(c.invoice_count)} فواتير</p>
        </div>
        <div className={`${CARD_CLS} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-muted-foreground">إجمالي الآجل (الكارني)</p>
          <p className="num-tabular mt-2 whitespace-nowrap text-lg font-bold text-foreground sm:text-2xl">{currency(c.credit_total)}</p>
          <p className="num-tabular mt-1 whitespace-nowrap text-xs text-muted-foreground">
            السقف: {c.credit_limit > 0 ? currency(c.credit_limit) : 'مفتوح'}
          </p>
        </div>
        <div className={`${CARD_CLS} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-muted-foreground">إجمالي الدفعات المستلمة</p>
          <p className="num-tabular mt-2 whitespace-nowrap text-lg font-bold text-success sm:text-2xl">{currency(c.paid_total)}</p>
          <p className="num-tabular mt-1 text-xs text-muted-foreground">{number(c.payment_count || 0)} دفعات نشطة</p>
        </div>
        <div className={`${CARD_CLS} p-4 sm:p-5`}>
          <p className="text-xs font-medium text-muted-foreground">
            {netVal > 0 ? 'الدين المتبقي على الزبون' : netVal < 0 ? 'رصيد دائن / تسبيق للزبون' : 'صافي الرصيد الحالي'}
          </p>
          <p className={`num-tabular mt-2 whitespace-nowrap text-lg font-bold sm:text-2xl ${netVal > 0 ? 'text-destructive' : netVal < 0 ? 'text-success' : 'text-foreground'}`}>
            {currency(Math.abs(netVal))}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {netVal > 0 ? 'مستحق الدفع للمتجر' : netVal < 0 ? 'يُخصم تلقائياً من المشتريات القادمة' : 'الحساب مصفّى'}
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          <button type="button" onClick={() => setTab('ledger')} className={segmentBtnCls(tab === 'ledger')}>
            <Wallet className="h-4 w-4" strokeWidth={1.75} /> الدفتر وسجل التاريخ
          </button>
          <button type="button" onClick={() => setTab('invoices')} className={segmentBtnCls(tab === 'invoices')}>
            <FileText className="h-4 w-4" strokeWidth={1.75} /> الفواتير ({number(data.invoicesTotal ?? data.invoices.length)})
          </button>
          <button type="button" onClick={() => setTab('profile')} className={segmentBtnCls(tab === 'profile')}>
            <User className="h-4 w-4" strokeWidth={1.75} /> تعديل البروفايل والصورة
          </button>
        </div>

        {/* Loyalty Strip */}
        <div className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-muted/40 px-3.5 py-1.5 text-xs">
          <Award className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
          <span className="font-semibold text-foreground">{number(c.loyalty_points)} نقطة ولاء</span>
          {c.loyalty_points > 0 && (
            <>
              <input
                type="number"
                min="1"
                max={c.loyalty_points}
                value={redeemQty}
                onChange={(e) => setRedeemQty(e.target.value)}
                placeholder="نقاط"
                className="num-tabular h-7 w-16 rounded-full border border-input bg-card px-2.5 text-center text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/35"
              />
              <button type="button" onClick={handleRedeem} className="shrink-0 font-semibold text-primary hover:underline">
                استبدال
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'ledger' && (
        <LedgerPanel
          entityType="customer"
          entityId={c.id}
          balanceDue={c.balance_due}
          advanceBalance={c.advance_balance}
          openDocs={data.openInvoices || []}
          payments={data.payments || []}
          onChanged={load}
        />
      )}

      {tab === 'invoices' && (
        <div className={`overflow-x-auto ${CARD_CLS}`}>
          {(data.invoices || []).length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">لا توجد فواتير مسجلة لهذا الزبون بعد</p>
          ) : (
            <table className="w-full min-w-[780px] text-start text-sm">
              <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-semibold">رقم الفاتورة</th>
                  <th className="px-5 py-3 font-semibold">التاريخ</th>
                  <th className="px-5 py-3 font-semibold">الدفع</th>
                  <th className="px-5 py-3 font-semibold">الإجمالي</th>
                  <th className="px-5 py-3 font-semibold">الآجل</th>
                  <th className="px-5 py-3 font-semibold">المتبقي</th>
                  <th className="px-5 py-3 font-semibold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-muted/30">
                    <td className="num-tabular px-5 py-3 font-mono text-xs font-bold text-foreground">{inv.invoice_number}</td>
                    <td className="num-tabular px-5 py-3 text-xs text-muted-foreground">{String(inv.created_at || '').slice(0, 16)}</td>
                    <td className="px-5 py-3 text-xs">{PAYMENT_LABELS[inv.payment_method] || inv.payment_method}</td>
                    <td className="num-tabular px-5 py-3 font-semibold text-foreground">{currency(inv.gross_total)}</td>
                    <td className="num-tabular px-5 py-3 text-xs text-muted-foreground">
                      {inv.credit_amount !== 0 ? currency(inv.credit_amount) : '—'}
                    </td>
                    <td className="num-tabular px-5 py-3 text-xs font-semibold text-destructive">
                      {inv.credit_remaining > 0 ? currency(inv.credit_remaining) : '—'}
                    </td>
                    <td className="px-5 py-3">
                      {inv.doc_type === 'return' ? (
                        <span className={BADGE_NEUTRAL_CLS}>مرتجع</span>
                      ) : inv.credit_remaining > 0 ? (
                        <span className={BADGE_DANGER_CLS}>غير مسددة</span>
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
              <label className={LABEL_CLS}>الاسم / المؤسسة *</label>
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
              <label className={LABEL_CLS}>الشخص المسؤول (للمؤسسة)</label>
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

          <div className="space-y-4 rounded-[var(--radius-card)] border border-border bg-muted/30 p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Wallet className="h-4 w-4 text-primary" strokeWidth={1.75} /> التسعير وشروط الكريدي
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className={LABEL_CLS}>شريحة السعر</label>
                <select value={form.price_tier} onChange={(e) => setForm({ ...form, price_tier: e.target.value })} className={INPUT_CLS}>
                  <option value="retail">سعر التجزئة</option>
                  <option value="half_wholesale">نصف الجملة</option>
                  <option value="wholesale">سعر الجملة</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>سقف الدين (رفع السقف يطلب PIN)</label>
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
              <div>
                <label className={LABEL_CLS}>خصم VIP (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={form.discount_percent}
                  onChange={(e) => setForm({ ...form, discount_percent: e.target.value })}
                  className={`${INPUT_CLS} num-tabular`}
                />
              </div>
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
                <label className={LABEL_CLS}>التعريف الجبائي (NIF)</label>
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
              <Trash2 className="h-4 w-4" strokeWidth={1.75} /> حذف ملف الزبون
            </button>
            <GlowButton type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />}
              حفظ التعديلات
            </GlowButton>
          </div>
        </form>
      )}

      <ManagerConfirmModal
        open={pinModal}
        title="تأكيد المدير لرفع سقف الدين"
        message={`أنت بصدد رفع سقف دين الزبون من ${currency(c.credit_limit)} إلى ${currency(form?.credit_limit || 0)}. أدخل رمز PIN أو كلمة مرور المدير.`}
        confirmLabel="اعتماد وحفظ"
        onCancel={() => setPinModal(false)}
        onConfirm={commitSave}
      />

      <ConfirmDialog
        open={deleteOpen}
        danger
        busy={deleting}
        title="حذف ملف الزبون"
        message={`هل تريد حذف "${c.name}"؟ يشترط تصفية الرصيد (0 دج) وستبقى الفواتير السابقة محفوظة بالاسم.`}
        confirmLabel="حذف نهائي"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
