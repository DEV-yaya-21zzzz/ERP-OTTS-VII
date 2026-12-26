import { memo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ExternalLink, User, X } from 'lucide-react';
import EntityAvatar from '../EntityAvatar';
import { currency, number } from '../../lib/format';
import { CARD_CLS } from '../../lib/ui';

const TIER_LABELS = {
  retail: 'تجزئة',
  half_wholesale: 'نصف جملة',
  wholesale: 'جملة',
};

function formatBigMoney(val) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(val) || 0);
}

function PosTotalCard({
  grandTotal,
  subtotal,
  discountAmount,
  taxRate,
  taxAmount,
  timbreAmount,
  itemCount,
  customer,
  onOpenCustomerPanel,
  onClearCustomer,
}) {
  const tierLabel = customer ? TIER_LABELS[customer.price_tier] || 'تجزئة' : '';
  const hasDue = customer && (customer.balance_due || 0) > 0;
  const hasAdvance = customer && (customer.advance_balance || 0) > 0;
  const overLimit =
    customer &&
    Number(customer.credit_limit) > 0 &&
    Number(customer.balance_due) >= Number(customer.credit_limit);

  const hasExtras = discountAmount > 0 || taxAmount > 0 || timbreAmount > 0;

  return (
    <section
      aria-label="السعر الإجمالي"
      className={`relative shrink-0 overflow-hidden ${CARD_CLS}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        {/* Right side (RTL start): Grand total */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground sm:text-sm">
              السعر الإجمالي
            </span>
            {hasExtras && (
              <span className="num-tabular rounded-[var(--radius-control)] border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                فرعي {currency(subtotal)}
                {discountAmount > 0 ? ` · خصم −${currency(discountAmount)}` : ''}
                {taxAmount > 0 ? ` · TVA ${taxRate}%` : ''}
                {timbreAmount > 0 ? ` · طابع ${currency(timbreAmount)}` : ''}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-2" dir="ltr">
            <span className="num-tabular text-[32px] font-bold leading-none tracking-tight text-primary sm:text-[42px]">
              {formatBigMoney(grandTotal)}
            </span>
            <span className="text-base font-semibold text-muted-foreground sm:text-lg" dir="rtl">
              دج
            </span>
          </div>
        </div>

        {/* Left side (RTL end): Item count + Customer button */}
        <div className="flex flex-col items-end gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            عدد الأصناف:{' '}
            <strong className="num-tabular text-sm font-bold text-foreground">
              {number(itemCount)}
            </strong>
          </span>

          <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onOpenCustomerPanel}
              title="اختيار أو تغيير الزبون (F1)"
              className={`inline-flex min-h-9 max-w-full items-center gap-2 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm ${
                customer
                  ? 'border-primary/30 bg-accent text-accent-foreground hover:bg-primary/10'
                  : 'border-border bg-secondary text-secondary-foreground hover:bg-muted'
              }`}
            >
              {customer ? (
                <EntityAvatar src={customer.avatar_thumb} name={customer.name} size="xs" />
              ) : (
                <User className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
              )}
              <span className="max-w-[160px] truncate sm:max-w-[210px]">
                {customer ? customer.name : 'زبون عابر'}
              </span>
              {tierLabel && (
                <span className="shrink-0 rounded-[var(--radius-control)] border border-primary/20 bg-card px-1.5 py-0.5 text-xs font-bold text-primary">
                  {tierLabel}
                </span>
              )}
              <kbd className="hidden rounded-[var(--radius-control)] border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground sm:inline-block" dir="ltr">
                F1
              </kbd>
            </button>

            {customer && (
              <Link
                to={`/customers/${customer.id}`}
                title="فتح بروفايل الزبون والدفتر"
                aria-label="فتح بروفايل الزبون"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-primary transition-colors hover:bg-muted"
              >
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Link>
            )}

            {customer && (
              <button
                type="button"
                onClick={onClearCustomer}
                title="رجوع لزبون عابر"
                aria-label="إلغاء تحديد الزبون"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-muted-foreground transition-colors hover:bg-[var(--destructive-soft)] hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>

          {(hasDue || hasAdvance) && (
            <div className="flex flex-wrap items-center justify-end gap-1.5 text-xs font-bold">
              {hasDue && (
                <span className="num-tabular whitespace-nowrap rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-2 py-0.5 text-destructive">
                  عليه دين: {currency(customer.balance_due)}
                </span>
              )}
              {hasAdvance && (
                <span className="num-tabular whitespace-nowrap rounded-[var(--radius-control)] border border-[var(--success-border)] bg-[var(--success-soft)] px-2 py-0.5 text-success">
                  تسبيق: {currency(customer.advance_balance)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {overLimit && (
        <div className="flex items-center gap-2 border-t border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-4 py-1.5 text-xs font-semibold text-destructive">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          <span>تنبيه: الزبون بلغ سقف الدين المسموح ({currency(customer.credit_limit)})</span>
        </div>
      )}
    </section>
  );
}

export default memo(PosTotalCard);
