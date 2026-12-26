import { memo } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  FolderOpen,
  PackagePlus,
  PauseCircle,
  Percent,
  Printer,
  ReceiptText,
  Save,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { number } from '../../lib/format';
import { INPUT_AUTO_CLS, SECONDARY_BTN_CLS } from '../../lib/ui';

function PosShortcutBar({
  cartCount,
  submitting,
  payment,
  onChangePayment,
  enableCustomerCredit,
  hasCustomer,
  discountMode,
  onToggleDiscountMode,
  discountInput,
  onChangeDiscountInput,
  parkedCarts,
  onParkCart,
  onResumeParked,
  onDeleteParked,
  templatesCount,
  onOpenSaveTemplate,
  onOpenTemplates,
  onOpenCheckoutOptions,
  onSaveNoPrint,
  onSaveAndPrint,
  onOpenAddCustomer,
  onOpenQuickProduct,
  onOpenShift,
  hasOpenShift,
  onOpenZReport,
  onClearCart,
}) {
  return (
    <div className="shrink-0 space-y-2">
      {/* Parked carts strip when active */}
      {parkedCarts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-muted/45 px-2.5 py-1.5">
          <span className="text-[11px] font-semibold text-muted-foreground">معلّقة:</span>
          {parkedCarts.map((pk) => (
            <div
              key={pk.id}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card ps-2.5 pe-1 py-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => onResumeParked(pk)}
                className="font-semibold text-primary hover:underline"
              >
                {pk.label} ({number(pk.cart.reduce((s, l) => s + l.quantity, 0))})
              </button>
              <button
                type="button"
                onClick={() => onDeleteParked(pk.id)}
                aria-label="حذف السلة المعلقة"
                className="rounded-full p-0.5 text-muted-foreground hover:text-destructive"
              >
                <X className="h-3 w-3" strokeWidth={1.75} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Slim Utility Controls Row (Payment, Discount, Templates, Shortcuts F4-F8, Z) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[var(--radius-card)] border border-border bg-card px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Payment method */}
          <div className="flex items-center gap-1">
            <Wallet className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
            <select
              value={payment}
              onChange={(e) => onChangePayment(e.target.value)}
              aria-label="طريقة الدفع"
              className={`${INPUT_AUTO_CLS} min-h-8 w-auto min-w-[96px] px-2 py-0.5 text-xs font-semibold`}
            >
              <option value="cash">نقداً</option>
              <option value="card">بطاقة بنكية</option>
              <option value="baridimob">بريدي موب</option>
              <option value="cheque">شيك</option>
              {enableCustomerCredit && hasCustomer && (
                <option value="credit">آجل (كارني)</option>
              )}
            </select>
          </div>

          {/* Discount */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleDiscountMode}
              title="تبديل نوع التخفيض (% أو دج)"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-muted text-xs font-bold text-primary hover:bg-accent"
            >
              {discountMode === 'percent' ? <Percent className="h-3.5 w-3.5" /> : 'دج'}
            </button>
            <input
              type="number"
              min="0"
              value={discountInput}
              onChange={(e) => onChangeDiscountInput(e.target.value)}
              placeholder="خصم"
              aria-label="التخفيض"
              className={`${INPUT_AUTO_CLS} num-tabular min-h-8 w-[74px] px-2 py-0.5 text-center text-xs`}
            />
          </div>

          {/* Partial/Advanced checkout options */}
          <button
            type="button"
            disabled={cartCount === 0 || submitting}
            onClick={onOpenCheckoutOptions}
            title="خيارات دفع متقدمة (دفع جزئي / توصيل / مستلم)"
            className="inline-flex min-h-8 items-center gap-1 whitespace-nowrap rounded-[var(--radius-control)] border border-border bg-muted/60 px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-45"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
            خيارات
          </button>
        </div>

        {/* Secondary shortcut chips + utility icons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenAddCustomer}
            title="إضافة زبون جديد (F4)"
            className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-control)] border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
          >
            <UserPlus className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
            <span className="hidden xl:inline">زبون</span>
            <kbd className="rounded bg-muted px-1 font-mono text-[10px] font-semibold text-muted-foreground" dir="ltr">F4</kbd>
          </button>

          <button
            type="button"
            onClick={onOpenQuickProduct}
            title="إضافة منتج سريع (F5)"
            className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-control)] border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
          >
            <PackagePlus className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
            <span className="hidden xl:inline">منتج</span>
            <kbd className="rounded bg-muted px-1 font-mono text-[10px] font-semibold text-muted-foreground" dir="ltr">F5</kbd>
          </button>

          <button
            type="button"
            onClick={onOpenShift}
            title="إدارة أو فتح الوردية (F6)"
            className={`inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-control)] border px-2 py-1 text-xs font-semibold transition-colors ${
              hasOpenShift
                ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-success'
                : 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-warning'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span className="hidden xl:inline">{hasOpenShift ? 'وردية' : 'فتح وردية'}</span>
            <kbd className="rounded bg-card/80 px-1 font-mono text-[10px] font-semibold" dir="ltr">F6</kbd>
          </button>

          <span className="mx-0.5 hidden h-5 w-px bg-border sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={onParkCart}
            disabled={cartCount === 0}
            title="تعليق السلة الحالية (F8)"
            aria-label="تعليق السلة"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-40"
          >
            <PauseCircle className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={onOpenSaveTemplate}
            disabled={cartCount === 0}
            title="حفظ السلة كقالب"
            aria-label="حفظ قالب"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={onOpenTemplates}
            title={`القوالب المحفوظة (${templatesCount})`}
            aria-label="القوالب المحفوظة"
            className="inline-flex h-8 items-center gap-0.5 rounded-[var(--radius-control)] border border-border bg-card px-1.5 text-[11px] font-semibold text-muted-foreground hover:bg-muted hover:text-primary"
          >
            <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span className="num-tabular">{number(templatesCount)}</span>
          </button>

          <button
            type="button"
            onClick={onOpenZReport}
            title="إقفال اليومية (Z)"
            aria-label="تقرير Z"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-muted-foreground hover:bg-muted hover:text-primary"
          >
            <ReceiptText className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>

          <Link
            to="/reports"
            title="التقارير والفواتير"
            aria-label="التقارير والفواتير"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-muted-foreground hover:bg-muted hover:text-primary"
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>

          <button
            type="button"
            onClick={onClearCart}
            disabled={cartCount === 0}
            title="تفريغ السلة"
            aria-label="تفريغ السلة"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-muted-foreground hover:bg-[var(--destructive-soft)] hover:text-destructive disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Two Big Side-by-Side Settlement Buttons (Exact match to sketch & prototype) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          disabled={cartCount === 0 || submitting}
          onClick={onSaveAndPrint}
          className="inline-flex min-h-12 min-w-0 items-center justify-center gap-2 overflow-hidden rounded-[var(--radius-card)] bg-primary px-2.5 py-2.5 text-xs font-bold text-primary-foreground shadow-sm transition-all hover:opacity-95 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-14 sm:justify-between sm:px-5 sm:py-3 sm:text-base"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5 sm:gap-2">
            <Printer className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" strokeWidth={1.85} />
            <span className="truncate">حفظ وطباعة</span>
          </span>
          <kbd
            dir="ltr"
            className="hidden shrink-0 rounded-[var(--radius-sm,4px)] bg-card px-2 py-0.5 font-mono text-xs font-bold text-primary shadow-xs sm:inline-block"
          >
            F3
          </kbd>
        </button>

        <button
          type="button"
          disabled={cartCount === 0 || submitting}
          onClick={onSaveNoPrint}
          className={`${SECONDARY_BTN_CLS} min-h-12 min-w-0 justify-center overflow-hidden rounded-[var(--radius-card)] px-2.5 py-2.5 text-xs font-bold active:scale-[0.985] sm:min-h-14 sm:justify-between sm:px-5 sm:py-3 sm:text-base`}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5 sm:gap-2">
            <Save className="h-4 w-4 shrink-0 text-primary sm:h-5 sm:w-5" strokeWidth={1.85} />
            <span className="truncate">حفظ بدون طباعة</span>
          </span>
          <kbd
            dir="ltr"
            className="hidden shrink-0 rounded-[var(--radius-sm,4px)] border border-border bg-card px-2 py-0.5 font-mono text-xs font-bold text-foreground sm:inline-block"
          >
            F2
          </kbd>
        </button>
      </div>
    </div>
  );
}

export default memo(PosShortcutBar);
