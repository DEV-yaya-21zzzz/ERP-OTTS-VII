import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Infinity as InfinityIcon, Package, ShoppingBag } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { number } from '../lib/format';
import { PAYMENT_LABELS } from '../lib/fiscal';

const DISPLAY_STORAGE_KEY = 'erp-otts:customer-display-state';

const TIER_LABELS = {
  half_wholesale: 'نصف جملة',
  wholesale: 'جملة',
};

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
  customerTier: '',
  completedInvoice: null,
};

function formatAmount(val) {
  return (Number(val) || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatShortDate(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function OttsWordmark({ className = 'h-5 w-14' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 280.60 100.00"
      className={className}
      role="img"
      aria-label="OTTS Groupe"
    >
      <title>OTTS Groupe</title>
      <g fill="currentColor">
        <path d="M 59.21,0.00 H 259.55 A 21.05,21.05 0 0 1 277.47,32.10 H 84.22 L 65.65,63.63 H 20.93 L 39.50,32.10 H 24.91 L 36.00,13.27 A 26.94,26.94 0 0 1 59.21,0.00 Z" />
        <path d="M 18.91,67.90 H 212.16 L 230.74,36.37 H 275.45 L 256.88,67.90 H 271.48 L 260.39,86.73 A 26.94,26.94 0 0 1 237.17,100.00 H 0.00 Z" />
      </g>
    </svg>
  );
}

function ProductThumb({ src, name, isService }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-border bg-muted sm:h-[88px] sm:w-[88px]">
        <img
          src={src}
          alt={name || 'صورة المنتج'}
          loading="eager"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border sm:h-[88px] sm:w-[88px] ${
        isService
          ? 'bg-accent text-primary dark:text-[var(--otts-lime,#B6E04A)]'
          : 'bg-muted text-muted-foreground'
      }`}
    >
      {isService ? (
        <InfinityIcon className="h-8 w-8" strokeWidth={1.75} />
      ) : (
        <Package className="h-8 w-8" strokeWidth={1.5} />
      )}
    </div>
  );
}

function ProductDisplayCard({ item, isLatest, currencyUnit }) {
  const qty = Number(item.quantity) || 0;
  const unitPrice = Number(item.unit_sell_price) || 0;
  const lineTotal = qty * unitPrice;
  const barcode = (item.barcode || '').trim();
  const metaLabel = item.category || (item.is_service ? 'خدمة' : '');

  return (
    <article
      className={`flex h-full flex-col justify-between gap-3 rounded-[var(--radius-card)] bg-card p-3.5 text-card-foreground sm:p-4 ${
        isLatest
          ? 'border-2 border-primary shadow-sm dark:border-[var(--otts-lime,#B6E04A)]'
          : 'border border-border'
      }`}
    >
      <div className="flex items-start gap-2.5 sm:gap-3">
        <ProductThumb src={item.image_url} name={item.name} isService={item.is_service} />

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {isLatest && (
                <span className="inline-flex self-start rounded-[var(--radius-control)] bg-[var(--otts-lime,#B6E04A)] px-2 py-0.5 text-xs font-bold leading-none text-[#0F2A1D]">
                  أُضيف للتو
                </span>
              )}
              <h3 className="line-clamp-2 text-balance text-sm font-bold leading-snug text-foreground sm:text-base">
                {item.name}
              </h3>
            </div>

            <span
              dir="ltr"
              className="num-tabular inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-primary px-2 py-1 text-xs font-bold leading-none text-primary-foreground sm:px-2.5 sm:text-sm"
            >
              × {number(qty)}
            </span>
          </div>

          <p className="num-tabular text-xs font-medium text-muted-foreground sm:text-sm">
            سعر الوحدة:{' '}
            <span dir="ltr" className="inline-block whitespace-nowrap font-semibold text-foreground/85">
              {formatAmount(unitPrice)}
            </span>{' '}
            {currencyUnit}
          </p>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-2.5">
        {barcode ? (
          <span dir="ltr" className="num-tabular truncate font-mono text-xs text-muted-foreground">
            #{barcode}
          </span>
        ) : (
          <span className="truncate text-xs text-muted-foreground">
            {metaLabel || '—'}
          </span>
        )}

        <span
          className={`num-tabular shrink-0 whitespace-nowrap text-base font-bold sm:text-lg ${
            isLatest
              ? 'text-primary dark:text-[var(--otts-lime,#B6E04A)]'
              : 'text-foreground'
          }`}
        >
          <span dir="ltr" className="inline-block">{formatAmount(lineTotal)}</span>{' '}
          <span className="text-xs font-semibold sm:text-sm">{currencyUnit}</span>
        </span>
      </div>
    </article>
  );
}

/**
 * Secondary Monitor Customer-Facing Display (OTTS POS layout with product images).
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
  const [todayLabel, setTodayLabel] = useState(() => formatShortDate(new Date()));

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

    const dateTimer = setInterval(() => {
      setTodayLabel(formatShortDate(new Date()));
    }, 60000);

    return () => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
      unsubscribeElectron?.();
      clearInterval(dateTimer);
    };
  }, []);

  const items = useMemo(() => (Array.isArray(state.items) ? state.items : []), [state.items]);
  const hasItems = items.length > 0;
  const lineCount = items.length;
  const totalQty = useMemo(
    () => items.reduce((s, it) => s + (Number(it.quantity) || 0), 0),
    [items]
  );

  const currencyUnit = settings.currency === 'dzd-code' ? 'DZD' : 'دج';
  const storeName = settings.storeName || 'ERP-OTTS';
  const paymentLabel = PAYMENT_LABELS[state.paymentMethod] || 'نقداً';
  const tierLabel = TIER_LABELS[state.customerTier] || '';
  const completed = state.completedInvoice && !hasItems ? state.completedInvoice : null;

  const hasExtras =
    Number(state.discount) > 0 ||
    Number(state.taxAmount) > 0 ||
    Number(state.timbreAmount) > 0 ||
    Number(state.deliveryFee) > 0;

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
      {/* Forest Deep Customer Header */}
      <header className="shrink-0 border-b border-[var(--otts-lime,#B6E04A)]/30 bg-[var(--otts-forest-deep,#0F2A1D)] text-[#F7F5EF]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {settings.storeLogo ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-control)] bg-white/95 p-0.5">
                <img
                  src={settings.storeLogo}
                  alt={storeName}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div dir="ltr" className="shrink-0 text-[#F7F5EF]">
                <OttsWordmark className="h-5 w-14 sm:h-6 sm:w-16" />
              </div>
            )}

            <div className="min-w-0">
              <p className="truncate text-base font-bold leading-tight text-[#F7F5EF] sm:text-lg">
                {storeName}
              </p>
              <p className="truncate text-xs text-[#C8D4CE]">
                شاشة العرض الموجهة للزبون
                {state.customerName ? ` · ${state.customerName}` : ''}
                {tierLabel ? ` (${tierLabel})` : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {completed ? (
              <>
                <span className="rounded-[var(--radius-control)] border border-[var(--otts-lime,#B6E04A)]/35 bg-[#163626] px-3 py-1.5 text-xs font-semibold text-[#B6E04A]">
                  تم تأكيد الفاتورة
                </span>
                {completed.invoice_number && (
                  <span dir="ltr" className="num-tabular font-mono text-xs text-[#C8D4CE]">
                    {completed.invoice_number}
                  </span>
                )}
              </>
            ) : hasItems ? (
              <>
                <span className="rounded-[var(--radius-control)] border border-[var(--otts-lime,#B6E04A)]/35 bg-[#163626] px-3 py-1.5 text-xs font-semibold text-[#F7F5EF]">
                  عملية شراء جارية
                </span>
                <span className="rounded-[var(--radius-control)] border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#C8D4CE]">
                  {paymentLabel}
                </span>
              </>
            ) : (
              <span className="rounded-[var(--radius-control)] border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#C8D4CE]">
                جاهز للاستقبال
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Display Area */}
      {completed ? (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-10 text-center sm:px-6">
          <div className="flex w-full flex-col items-center rounded-[var(--radius-card)] border border-border bg-card px-6 py-10 shadow-sm sm:px-10">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[var(--success-border)] bg-[var(--success-soft)] text-success">
              <CheckCircle2 className="h-9 w-9" strokeWidth={1.75} />
            </div>
            <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
              شكراً لتسوقكم معنا!
            </h1>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              تم تأكيد الفاتورة رقم{' '}
              <span dir="ltr" className="num-tabular inline-block font-mono font-bold text-foreground">
                {completed.invoice_number}
              </span>
              {completed.item_count ? ` · ${number(completed.item_count)} قطعة` : ''}
            </p>

            <div className="mt-6 flex items-baseline gap-2.5 rounded-[var(--radius-control)] bg-[#0F2A1D] px-7 py-4 dark:bg-[#060D09] dark:border dark:border-[var(--otts-lime,#B6E04A)]/30">
              <span
                dir="ltr"
                className="num-tabular text-3xl font-extrabold leading-none tracking-tight text-[#B6E04A] sm:text-5xl"
              >
                {formatAmount(completed.grand_total ?? completed.total_sell_amount)}
              </span>
              <span className="text-lg font-bold text-[#F7F5EF] sm:text-2xl">{currencyUnit}</span>
            </div>
          </div>
        </main>
      ) : !hasItems ? (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-10 text-center sm:px-6">
          <div className="flex w-full flex-col items-center rounded-[var(--radius-card)] border border-border bg-card px-6 py-12 shadow-xs sm:px-10">
            <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full border border-border bg-muted text-primary dark:text-[var(--otts-lime,#B6E04A)]">
              <ShoppingBag className="h-9 w-9" strokeWidth={1.5} />
            </div>
            <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
              أهلاً بكم في {storeName}
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
              ستظهر هنا صور المنتجات وأسعارها والمبلغ الإجمالي فور بدء المسح على نقطة البيع.
            </p>
          </div>
        </main>
      ) : (
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-4 sm:px-6 sm:py-5">
          {/* Vivid Lime Grand Total Card */}
          <section aria-label="السعر الإجمالي للمشتريات" className="shrink-0">
            <article className="flex w-full flex-col gap-4 rounded-[var(--radius-card)] border-2 border-[#0F2A1D] bg-[var(--otts-lime,#B6E04A)] px-5 py-4 text-[#0F2A1D] shadow-sm dark:border-[#9CC83A] sm:px-7 sm:py-5 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="text-xs font-bold text-[#0F2A1D]/85 sm:text-sm">
                  المبلغ الإجمالي للدفع
                </span>
                <h1 className="text-xl font-extrabold leading-tight text-[#0F2A1D] sm:text-2xl">
                  إجمالي الفاتورة الحالية
                </h1>

                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span className="num-tabular inline-flex items-center rounded-[var(--radius-control)] bg-[#0F2A1D] px-3 py-1 text-xs font-bold text-[#F7F5EF]">
                    {number(lineCount)} {lineCount === 1 ? 'صنف' : 'أصناف'} · {number(totalQty)} قطعة
                  </span>

                  {hasExtras ? (
                    <span className="num-tabular flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold text-[#0F2A1D]/90 sm:text-sm">
                      <span>
                        فرعي <span dir="ltr" className="inline-block whitespace-nowrap">{formatAmount(state.subtotal)}</span>
                      </span>
                      {Number(state.discount) > 0 && (
                        <span>
                          · خصم <span dir="ltr" className="inline-block whitespace-nowrap">−{formatAmount(state.discount)}</span>
                        </span>
                      )}
                      {Number(state.taxAmount) > 0 && (
                        <span>
                          · ضريبة <span dir="ltr" className="inline-block whitespace-nowrap">{formatAmount(state.taxAmount)}</span>
                        </span>
                      )}
                      {Number(state.timbreAmount) > 0 && (
                        <span>
                          · طابع <span dir="ltr" className="inline-block whitespace-nowrap">{formatAmount(state.timbreAmount)}</span>
                        </span>
                      )}
                      {Number(state.deliveryFee) > 0 && (
                        <span>
                          · توصيل <span dir="ltr" className="inline-block whitespace-nowrap">{formatAmount(state.deliveryFee)}</span>
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-[#0F2A1D]/85 sm:text-sm">
                      شامل جميع الرسوم
                    </span>
                  )}
                </div>
              </div>

              <div className="flex w-full shrink-0 items-baseline justify-between gap-2.5 rounded-[var(--radius-control)] bg-[#0F2A1D] px-5 py-3 dark:bg-[#09130E] sm:px-7 sm:py-4 md:w-auto md:justify-start md:self-center">
                <span
                  dir="ltr"
                  className="num-tabular text-3xl font-extrabold leading-none tracking-tight text-[#B6E04A] sm:text-5xl"
                >
                  {formatAmount(state.grandTotal)}
                </span>
                <span className="text-lg font-bold text-[#F7F5EF] sm:text-2xl">{currencyUnit}</span>
              </div>
            </article>
          </section>

          {/* Product Cards Grid (with Images) */}
          <section aria-label="المنتجات الموجودة في عملية الشراء" className="flex flex-1 flex-col gap-3.5">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <h2 className="text-base font-bold text-foreground sm:text-lg">
                المنتجات المسجلة في السلة
              </h2>
              <span className="num-tabular rounded-[var(--radius-control)] border border-border bg-[var(--otts-forest-deep,#0F2A1D)] px-3 py-1 text-xs font-bold text-[#F7F5EF] dark:bg-[#162B22]">
                {number(lineCount)} {lineCount === 1 ? 'منتج' : 'منتجات'}
              </span>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-3.5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-4">
              {items.map((item, idx) => (
                <ProductDisplayCard
                  key={item.product_id != null ? `${item.product_id}-${idx}` : `row-${idx}`}
                  item={item}
                  isLatest={idx === 0}
                  currencyUnit={currencyUnit}
                />
              ))}
            </div>
          </section>
        </main>
      )}

      {/* Calm Footer */}
      <footer className="shrink-0 border-t border-border bg-secondary/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <p className="text-xs font-medium text-muted-foreground sm:text-sm">
            {hasItems
              ? 'شكراً لتسوقكم معنا — يرجى مراجعة قائمة المنتجات والمبلغ الإجمالي قبل إتمام الدفع.'
              : settings.receiptFooter || 'شكراً لزيارتكم — نتمنى لكم يوماً سعيداً.'}
          </p>
          <span dir="ltr" className="num-tabular font-mono text-xs text-muted-foreground">
            OTTS POS · {todayLabel}
          </span>
        </div>
      </footer>
    </div>
  );
}
