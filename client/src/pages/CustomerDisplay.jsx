import { useEffect, useState } from 'react';
import { CheckCircle2, ShoppingBag, Store } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { currency, number } from '../lib/format';
import { PAYMENT_LABELS } from '../lib/fiscal';

const DISPLAY_STORAGE_KEY = 'erp-otts:customer-display-state';

const EMPTY_STATE = {
  items: [],
  subtotal: 0,
  discount: 0,
  taxAmount: 0,
  timbreAmount: 0,
  deliveryFee: 0,
  grandTotal: 0,
  paymentMethod: 'cash',
  customerName: '',
  completedInvoice: null,
};

/**
 * Secondary Monitor Customer-Facing Display (Apple Gallery clarity & high contrast totals).
 */
export default function CustomerDisplay() {
  const { settings } = useSettings();
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(DISPLAY_STORAGE_KEY);
      return saved ? { ...EMPTY_STATE, ...JSON.parse(saved) } : EMPTY_STATE;
    } catch {
      return EMPTY_STATE;
    }
  });

  useEffect(() => {
    let channel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('erp-customer-display');
      channel.onmessage = (e) => {
        if (e.data) setState({ ...EMPTY_STATE, ...e.data });
      };
    }

    const onStorage = (e) => {
      if (e.key === DISPLAY_STORAGE_KEY && e.newValue) {
        try {
          setState({ ...EMPTY_STATE, ...JSON.parse(e.newValue) });
        } catch {
          /* ignore parse error */
        }
      }
    };
    window.addEventListener('storage', onStorage);

    let unsubscribeElectron = null;
    if (window.electronApp?.onCustomerDisplayState) {
      unsubscribeElectron = window.electronApp.onCustomerDisplayState((payload) => {
        if (payload) setState({ ...EMPTY_STATE, ...payload });
      });
    }

    return () => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
      unsubscribeElectron?.();
    };
  }, []);

  const hasItems = Array.isArray(state.items) && state.items.length > 0;
  const totalQty = (state.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
      {/* Minimal Header */}
      <header className="apple-frosted flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-border bg-card">
            {settings.storeLogo ? (
              <img src={settings.storeLogo} alt={settings.storeName} className="h-full w-full object-cover" />
            ) : (
              <Store className="h-5 w-5 text-primary" strokeWidth={1.75} />
            )}
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground">
              {settings.storeName || 'ERP-OTTS'}
            </h1>
            <p className="text-xs text-muted-foreground">
              شاشة عرض المشتريات للزبون
              {state.customerName ? ` · مرحباً ${state.customerName}` : ''}
            </p>
          </div>
        </div>
        <div className="rounded-[var(--radius-control)] border border-border bg-card px-4 py-1.5 text-xs font-semibold text-muted-foreground">
          {PAYMENT_LABELS[state.paymentMethod] || 'نقداً'}
        </div>
      </header>

      {/* Main Showcase */}
      {state.completedInvoice && !hasItems ? (
        <main className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full border border-[var(--success-border)] bg-[var(--success-soft)] text-success">
            <CheckCircle2 className="h-10 w-10" strokeWidth={1.75} />
          </div>
          <h2 className="text-3xl font-semibold text-foreground">شكراً لتسوقكم معنا!</h2>
          <p className="mt-2 text-lg text-muted-foreground">
            تم تأكيد الفاتورة رقم{' '}
            <span className="num-tabular font-mono font-semibold text-foreground">
              {state.completedInvoice.invoice_number}
            </span>
          </p>
          <p className="num-tabular mt-6 text-4xl font-semibold text-primary">
            {currency(state.completedInvoice.grand_total ?? state.completedInvoice.total_sell_amount)}
          </p>
        </main>
      ) : !hasItems ? (
        <main className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="mb-5 flex h-24 w-24 items-center justify-center rounded-full border border-border bg-card">
            <ShoppingBag className="h-11 w-11 text-primary" strokeWidth={1.5} />
          </div>
          <h2 className="text-3xl font-semibold text-foreground">
            أهلاً بكم في {settings.storeName || 'متجرنا'}
          </h2>
          <p className="mt-2 max-w-md text-base text-muted-foreground">
            ستظهر هنا تفاصيل المشتريات والأسعار فور بدء المسح على نقطة البيع.
          </p>
        </main>
      ) : (
        <main className="grid flex-1 gap-4 p-4 lg:grid-cols-12">
          {/* Items List */}
          <section className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-card lg:col-span-8">
            <div className="border-b border-border px-4 py-3">
              <h2 className="text-base font-semibold text-foreground">
                قائمة المشتريات ({number(totalQty)} قطعة)
              </h2>
            </div>
            <div className="flex-1 divide-y divide-border overflow-y-auto">
              {state.items.map((item, idx) => (
                <div key={`${item.product_id}-${idx}`} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-foreground">{item.name}</p>
                    <p className="num-tabular text-xs text-muted-foreground">
                      {number(item.quantity)} × {currency(item.unit_sell_price)}
                    </p>
                  </div>
                  <p className="num-tabular text-lg font-semibold text-foreground">
                    {currency((Number(item.quantity) || 0) * (Number(item.unit_sell_price) || 0))}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Grand Total Black Gallery Tile (per DESIGN-apple contrast) */}
          <aside className="flex flex-col justify-between rounded-[var(--radius-card)] border border-border bg-[#1d1d1f] p-7 text-white lg:col-span-4">
            <div className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#a1a1a6]">
                ملخص الدفع
              </p>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-[#cccccc]">
                  <span>المجموع الأولي</span>
                  <span className="num-tabular font-semibold text-white">{currency(state.subtotal)}</span>
                </div>
                {Number(state.discount) > 0 && (
                  <div className="flex justify-between text-[#30d158]">
                    <span>التخفيض</span>
                    <span className="num-tabular font-semibold">-{currency(state.discount)}</span>
                  </div>
                )}
                {Number(state.taxAmount) > 0 && (
                  <div className="flex justify-between text-[#cccccc]">
                    <span>الضريبة (TVA)</span>
                    <span className="num-tabular font-semibold text-white">{currency(state.taxAmount)}</span>
                  </div>
                )}
                {Number(state.timbreAmount) > 0 && (
                  <div className="flex justify-between text-[#cccccc]">
                    <span>الطابع الجبائي</span>
                    <span className="num-tabular font-semibold text-white">{currency(state.timbreAmount)}</span>
                  </div>
                )}
                {Number(state.deliveryFee) > 0 && (
                  <div className="flex justify-between text-[#cccccc]">
                    <span>تكلفة التوصيل</span>
                    <span className="num-tabular font-semibold text-white">{currency(state.deliveryFee)}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 border-t border-white/15 pt-6">
              <p className="text-sm text-[#cccccc]">الإجمالي المستحق للدفع</p>
              <p className="num-tabular mt-2 text-4xl font-semibold text-[#2997ff] sm:text-5xl">
                {currency(state.grandTotal)}
              </p>
            </div>
          </aside>
        </main>
      )}
    </div>
  );
}
