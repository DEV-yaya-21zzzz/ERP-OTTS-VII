import { useEffect, useRef, useState } from 'react';
import {
  X,
  Store,
  Truck,
  ShoppingBag,
  User,
  PackageSearch,
  Hash,
  Wallet,
  AlertTriangle,
  Loader2,
  Banknote,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Smartphone,
  FileCheck2,
  BookOpenCheck,
} from 'lucide-react';
import { currency, number } from '../lib/format';
import { calculateCashTimbre, PAYMENT_LABELS, roundMoney } from '../lib/fiscal';
import { useSettings } from '../context/SettingsContext';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from './GlowButton';

const DELIVERY_COMPANIES = [
  'Yalidine',
  'ZR Express',
  'Maystro Delivery',
  'One Stop',
  'Emploide Express',
  'Imen Delivery',
  'شركة أخرى',
];

const PAYMENT_OPTIONS = [
  { id: 'cash', label: 'نقداً', icon: Banknote },
  { id: 'card', label: 'بطاقة', icon: CreditCard },
  { id: 'baridimob', label: 'بريدي موب', icon: Smartphone },
  { id: 'cheque', label: 'شيك', icon: FileCheck2 },
  { id: 'credit', label: 'آجل (كارني)', icon: BookOpenCheck },
];

function Field({ label, required, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-foreground">
        {label} {required && <span className="text-destructive">*</span>}
      </label>
      {children}
    </div>
  );
}

export default function CheckoutModal({
  subtotal,
  discountAmount = 0,
  taxRate = 0,
  taxAmount = 0,
  payment: initialPayment = 'cash',
  selectedCustomer = null,
  itemCount,
  submitting,
  error: serverError,
  onConfirm,
  onClose,
}) {
  const { settings } = useSettings();
  const [mode, setMode] = useState('direct');
  const [paymentMethod, setPaymentMethod] = useState(initialPayment);
  const [creditPaidNow, setCreditPaidNow] = useState('0');
  const [form, setForm] = useState({
    customer_name: selectedCustomer?.name || '',
    customer_phone: selectedCustomer?.phone || '',
    shipping_address: [selectedCustomer?.address, selectedCustomer?.commune, selectedCustomer?.wilaya]
      .filter(Boolean)
      .join('، '),
    delivery_company: DELIVERY_COMPANIES[0],
    tracking_number: '',
    delivery_fee: '',
  });
  const [error, setError] = useState('');
  const [step, setStep] = useState('details');
  const [received, setReceived] = useState('');
  const receivedRef = useRef(null);

  const isOrder = mode === 'order';
  const fee = isOrder ? Math.max(0, Number(form.delivery_fee) || 0) : 0;
  const preTimbreTotal = roundMoney(subtotal - discountAmount + taxAmount + fee);
  const timbreAmount = calculateCashTimbre(preTimbreTotal, paymentMethod, !!settings.enableTimbreFiscal);
  const total = roundMoney(preTimbreTotal + timbreAmount);

  const isCredit = paymentMethod === 'credit';
  const partialPaid = isCredit
    ? Math.min(total, Math.max(0, roundMoney(creditPaidNow || 0)))
    : total;
  const creditPart = isCredit ? roundMoney(total - partialPaid) : 0;

  const receivedNum = Math.max(0, Number(received) || 0);
  const cashTarget = isCredit ? partialPaid : total;
  const change = roundMoney(receivedNum - cashTarget);

  useEffect(() => {
    if (step === 'cash') receivedRef.current?.focus();
  }, [step]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const buildOrderInfo = (extra = {}) => ({
    ...(isOrder
      ? {
          customer_name: form.customer_name.trim(),
          customer_phone: form.customer_phone.trim(),
          shipping_address: form.shipping_address.trim(),
          delivery_company: form.delivery_company.trim(),
          tracking_number: form.tracking_number.trim(),
          delivery_fee: fee,
        }
      : {}),
    payment_method: paymentMethod,
    discount: discountAmount,
    ...(isCredit ? { credit_amount: creditPart } : {}),
    ...extra,
  });

  const submit = () => {
    setError('');
    if (isOrder) {
      if (!form.customer_name.trim()) {
        setError('اسم الزبون مطلوب لطلبات التوصيل');
        return;
      }
      if (!form.shipping_address.trim()) {
        setError('عنوان الشحن (الولاية / البلدية) مطلوب');
        return;
      }
    }
    if (isCredit) {
      if (!settings.enableCustomerCredit) {
        setError('البيع بالآجل (الكارني) معطّل في الإعدادات');
        return;
      }
      if (!selectedCustomer) {
        setError('يجب اختيار زبون مسجّل في سلة المبيعات لإتمام البيع بالآجل');
        return;
      }
      if (creditPart <= 0) {
        setError('للدفع الكامل بدون دين، اختر طريقة دفع مباشرة (نقداً/بطاقة/بريدي موب)');
        return;
      }
      onConfirm(
        buildOrderInfo({
          amount_received: partialPaid > 0 ? partialPaid : null,
        })
      );
      return;
    }

    if (paymentMethod === 'cash') {
      setReceived(String(total));
      setStep('cash');
      return;
    }

    onConfirm(
      buildOrderInfo({
        amount_received: total,
      })
    );
  };

  const completeCash = () => {
    setError('');
    if (receivedNum < total) {
      setError(`المبلغ المستلم يجب أن يكون على الأقل ${currency(total)}`);
      return;
    }
    onConfirm(
      buildOrderInfo({
        amount_received: receivedNum,
      })
    );
  };

  const quickChips = [
    total,
    Math.ceil(total / 100) * 100,
    Math.ceil(total / 500) * 500,
    Math.ceil(total / 1000) * 1000,
  ]
    .filter((v, i, a) => v >= total && a.indexOf(v) === i)
    .slice(0, 4);

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS}>
      <div className={`flex max-h-[92vh] w-full max-w-xl flex-col ${MODAL_PANEL_CLS}`}>
        {step === 'details' ? (
          <>
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">تأكيد عملية البيع</h2>
                <p className="num-tabular text-xs text-muted-foreground">
                  {number(itemCount)} {itemCount === 1 ? 'عنصر' : 'عناصر'} في السلة · {currency(subtotal)}
                  {selectedCustomer ? ` · الزبون: ${selectedCustomer.name}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="rounded-[var(--radius-control)] p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Sale Mode */}
              <div className={`flex w-full ${SEGMENT_WRAP_CLS}`}>
                <button type="button" onClick={() => setMode('direct')} className={`flex-1 ${segmentBtnCls(mode === 'direct')}`}>
                  <Store className="h-4 w-4" strokeWidth={1.75} /> بيع مباشر
                </button>
                <button type="button" onClick={() => setMode('order')} className={`flex-1 ${segmentBtnCls(mode === 'order')}`}>
                  <Truck className="h-4 w-4" strokeWidth={1.75} /> طلبية توصيل (COD)
                </button>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-muted-foreground">
                  طريقة الدفع
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {PAYMENT_OPTIONS.filter((opt) => opt.id !== 'credit' || settings.enableCustomerCredit).map(
                    ({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-control)] border px-2 py-2.5 text-xs font-semibold transition-all ${
                          paymentMethod === id
                            ? 'border-primary bg-accent text-accent-foreground ring-2 ring-ring/25'
                            : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                        <span>{label}</span>
                      </button>
                    )
                  )}
                </div>
              </div>

              {isCredit && (
                <div className="space-y-3 rounded-[var(--radius-control)] border border-border bg-transparent p-4">
                  {!selectedCustomer ? (
                    <p className="text-xs font-medium text-destructive">
                      تنبيه: أغلق هذه النافذة وحدد زبوناً مسجّلاً في سلة المبيعات لتتمكن من تسجيل الآجل (الكارني).
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">الزبون المحدّد:</span>
                        <span className="font-bold text-foreground">
                          {selectedCustomer.name}
                          {selectedCustomer.code ? ` (${selectedCustomer.code})` : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">الرصيد الحالي:</span>
                        {(selectedCustomer.advance_balance || 0) > 0 ? (
                          <span className="num-tabular font-bold text-success">
                            تسبيق متاح: {currency(selectedCustomer.advance_balance)}
                          </span>
                        ) : (
                          <span className="num-tabular font-bold text-destructive">
                            دين: {currency(selectedCustomer.balance_due || 0)}
                          </span>
                        )}
                      </div>
                      <Field label="مبلغ مدفوع الآن (دج - اتركه 0 للدين الكامل)">
                        <input
                          type="number"
                          min="0"
                          max={total}
                          step="50"
                          value={creditPaidNow}
                          onChange={(e) => setCreditPaidNow(e.target.value)}
                          className={`${INPUT_CLS} num-tabular`}
                        />
                      </Field>
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">المبلغ المضاف لحساب الزبون:</span>
                        <span className="num-tabular text-destructive">{currency(creditPart)}</span>
                      </div>
                      {(() => {
                        const projected = roundMoney((Number(selectedCustomer.net_balance) || 0) + creditPart);
                        return (
                          <div className="flex justify-between border-t border-border pt-2 text-xs font-bold">
                            <span className="text-muted-foreground">صافي الرصيد بعد البيع:</span>
                            <span className={`num-tabular ${projected > 0 ? 'text-destructive' : 'text-success'}`}>
                              {projected < 0 ? `تسبيق: ${currency(Math.abs(projected))}` : currency(projected)}
                            </span>
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              )}

              {!isOrder && !isCredit && (
                <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border bg-muted/50 px-4 py-3.5 text-sm text-muted-foreground">
                  <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
                  <p>بيع مباشر على الطاولة — إصدار وصل فوري بدون بيانات شحن أو توصيل.</p>
                </div>
              )}

              {isOrder && (
                <div className="space-y-4">
                  <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                    <User className="h-4 w-4 text-primary" strokeWidth={1.75} /> بيانات الزبون والشحن
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="اسم الزبون" required>
                      <input
                        value={form.customer_name}
                        onChange={set('customer_name')}
                        className={INPUT_CLS}
                        placeholder="مثال: محمد الأمين"
                      />
                    </Field>
                    <Field label="رقم الهاتف">
                      <input
                        value={form.customer_phone}
                        onChange={set('customer_phone')}
                        className={INPUT_CLS}
                        placeholder="05 XX XX XX XX"
                        inputMode="tel"
                      />
                    </Field>
                  </div>
                  <Field label="عنوان الشحن (الولاية / البلدية)" required>
                    <input
                      value={form.shipping_address}
                      onChange={set('shipping_address')}
                      className={INPUT_CLS}
                      placeholder="مثال: سكيكدة، أم الطوب"
                    />
                  </Field>

                  <p className="flex items-center gap-2 pt-1 text-xs font-semibold text-muted-foreground">
                    <PackageSearch className="h-4 w-4 text-primary" strokeWidth={1.75} /> معلومات الشحن
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="شركة التوصيل">
                      <select
                        value={form.delivery_company}
                        onChange={set('delivery_company')}
                        className={INPUT_CLS}
                      >
                        {DELIVERY_COMPANIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="رقم التتبع">
                      <input
                        value={form.tracking_number}
                        onChange={set('tracking_number')}
                        className={INPUT_CLS}
                        placeholder="مثال: YD-2026-XXXXXX"
                      />
                    </Field>
                  </div>
                  <Field label="تكلفة التوصيل (دج)">
                    <div className="relative">
                      <Wallet className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                      <input
                        type="number"
                        min="0"
                        step="50"
                        value={form.delivery_fee}
                        onChange={set('delivery_fee')}
                        className={`${INPUT_CLS} ps-10`}
                        placeholder="مثال: 400"
                      />
                    </div>
                  </Field>
                </div>
              )}

              {(error || serverError) && (
                <div className={ALERT_ERROR_CLS}>
                  <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} /> {error || serverError}
                </div>
              )}
            </div>

            <div className="border-t border-border px-4 py-3">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>المجموع الفرعي ({number(itemCount)} عناصر)</span>
                  <span className="num-tabular text-foreground">{currency(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-success">
                    <span>التخفيض</span>
                    <span className="num-tabular">−{currency(discountAmount)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span className="num-tabular">الضريبة (TVA {taxRate}%)</span>
                    <span className="num-tabular text-foreground">{currency(taxAmount)}</span>
                  </div>
                )}
                {isOrder && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>رسوم التوصيل</span>
                    <span className="num-tabular text-foreground">{currency(fee)}</span>
                  </div>
                )}
                {timbreAmount > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>الطابع الجبائي (نقداً)</span>
                    <span className="num-tabular text-foreground">{currency(timbreAmount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="font-semibold text-foreground">الإجمالي المستحق</span>
                  <span className="num-tabular text-2xl font-bold text-primary">{currency(total)}</span>
                </div>
                <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                  <span>طريقة الدفع</span>
                  <span className="font-semibold text-foreground">
                    {PAYMENT_LABELS[paymentMethod] || paymentMethod}
                  </span>
                </div>
              </div>

              <GlowButton
                onClick={submit}
                disabled={submitting || (isCredit && !selectedCustomer)}
                className="mt-4 w-full py-3"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> جاري الحفظ…
                  </>
                ) : (
                  <>
                    <Hash className="h-4 w-4" strokeWidth={1.75} />
                    {paymentMethod === 'cash'
                      ? `متابعة الدفع النقدي · ${currency(total)}`
                      : `تأكيد ${isOrder ? 'الطلبية' : 'البيع'} · ${currency(total)}`}
                  </>
                )}
              </GlowButton>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">الدفع النقدي</h2>
                <p className="text-xs text-muted-foreground">أدخل المبلغ المستلم من الزبون لحساب الباقي</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="rounded-[var(--radius-control)] p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
              <div className="mb-5 flex items-center justify-between rounded-[var(--radius-control)] border border-border bg-muted/50 px-4 py-3.5">
                <span className="text-sm font-medium text-muted-foreground">المبلغ المطلوب</span>
                <span className="num-tabular text-2xl font-bold text-primary">{currency(total)}</span>
              </div>

              <label className="mb-1.5 block text-sm font-medium text-foreground">المبلغ المستلم</label>
              <div className="relative">
                <Banknote className="absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                <input
                  ref={receivedRef}
                  type="number"
                  min="0"
                  step="50"
                  value={received}
                  onChange={(e) => setReceived(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      completeCash();
                    }
                  }}
                  placeholder="0.00"
                  className={`${INPUT_CLS} num-tabular py-3 ps-11 text-2xl font-bold`}
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {quickChips.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setReceived(String(v))}
                    className={`rounded-[var(--radius-control)] border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      receivedNum === v
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {v === total ? 'المبلغ المضبوط' : currency(v)}
                  </button>
                ))}
              </div>

              <div
                className={`mt-5 flex items-center justify-between rounded-[var(--radius-control)] border px-4 py-4 ${
                  change >= 0
                    ? 'border-[var(--success-border)] bg-[var(--success-soft)]'
                    : 'border-[var(--destructive-border)] bg-[var(--destructive-soft)]'
                }`}
              >
                <span className="text-sm font-medium text-foreground">الباقي للزبون</span>
                <span className={`num-tabular text-3xl font-bold ${change >= 0 ? 'text-success' : 'text-destructive'}`}>
                  {change >= 0 ? currency(change) : `−${currency(Math.abs(change))}`}
                </span>
              </div>

              {change < 0 && (
                <p className="mt-2.5 flex items-center gap-1.5 text-xs text-destructive">
                  <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
                  المبلغ المستلم أقل من الإجمالي المستحق
                </p>
              )}

              {(error || serverError) && (
                <div className={`mt-4 ${ALERT_ERROR_CLS}`}>
                  <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} /> {error || serverError}
                </div>
              )}
            </div>

            <div className="border-t border-border px-4 py-3">
              <GlowButton
                onClick={completeCash}
                disabled={submitting || receivedNum < total}
                className="w-full py-3"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> جاري الحفظ…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} /> إتمام البيع · {currency(total)}
                  </>
                )}
              </GlowButton>
              <button
                type="button"
                onClick={() => setStep('details')}
                className={`mt-2.5 w-full ${SECONDARY_BTN_CLS}`}
              >
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} /> الرجوع إلى تفاصيل الطلبية
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
