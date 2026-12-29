import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ExternalLink, Search, User, UserPlus, X } from 'lucide-react';
import EntityAvatar from '../EntityAvatar';
import { currency } from '../../lib/format';
import { INPUT_CLS, MODAL_OVERLAY_CLS, MODAL_PANEL_CLS, SECONDARY_BTN_CLS } from '../../lib/ui';
import GlowButton from '../GlowButton';

const TIER_LABELS = {
  retail: 'تجزئة',
  half_wholesale: 'نصف جملة',
  wholesale: 'جملة',
};

export default function PosCustomerModal({
  customers,
  selectedCustomer,
  onPick,
  onClear,
  onOpenAddCustomer,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      `${c.name} ${c.code || ''} ${c.phone || ''} ${c.phone2 || ''} ${c.wilaya || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [customers, query]);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown' && filtered.length > 0) {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % filtered.length);
      return;
    }
    if (e.key === 'ArrowUp' && filtered.length > 0) {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
      return;
    }
    if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      onPick(filtered[activeIdx]);
      onClose();
    }
  };

  return (
    <div className={MODAL_OVERLAY_CLS} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="لوحة الزبون"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className={`flex max-h-[82vh] w-full max-w-lg flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" strokeWidth={1.75} />
            <h3 className="text-base font-bold text-foreground">لوحة الزبون</h3>
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground" dir="ltr">
              F1
            </kbd>
          </div>
          <div className="flex items-center gap-2">
            <GlowButton
              type="button"
              onClick={() => {
                onClose();
                onOpenAddCustomer();
              }}
              className="min-h-9 px-3 py-1.5 text-xs"
            >
              <UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
              إضافة زبون
              <kbd className="rounded bg-white/20 px-1 py-0.5 font-mono text-xs" dir="ltr">
                F4
              </kbd>
            </GlowButton>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="rounded-[var(--radius-control)] p-1.5 text-muted-foreground hover:bg-muted"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="border-b border-border p-3.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.75}
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
              }}
              placeholder="ابحث بالاسم، الكود (CL-0001)، الهاتف أو الولاية…"
              className={`${INPUT_CLS} ps-9 text-sm`}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
          {/* Walk-in customer quick option */}
          <button
            type="button"
            onClick={() => {
              onClear();
              onClose();
            }}
            className={`mb-2 flex w-full items-center justify-between gap-3 rounded-[var(--radius-control)] border px-3 py-2.5 text-start transition-colors ${
              !selectedCustomer
                ? 'border-primary/40 bg-accent text-accent-foreground'
                : 'border-border bg-transparent text-foreground hover:bg-muted'
            }`}
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-primary">
                <User className="h-4 w-4" strokeWidth={1.75} />
              </span>
              زبون عابر (سعر التجزئة)
            </span>
            {!selectedCustomer && <Check className="h-4 w-4 text-primary" strokeWidth={2} />}
          </button>

          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              لا يوجد زبون مطابق للبحث.
            </div>
          ) : (
            <ul className="space-y-1">
              {filtered.map((c, idx) => {
                const isSelected = selectedCustomer?.id === c.id;
                const isActive = idx === activeIdx;
                const tier = TIER_LABELS[c.price_tier] || 'تجزئة';
                return (
                  <li key={c.id} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onPick(c);
                        onClose();
                      }}
                      className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-control)] border px-3 py-2 text-start transition-colors ${
                        isSelected
                          ? 'border-primary/40 bg-accent'
                          : isActive
                            ? 'border-primary/25 bg-muted/80'
                            : 'border-transparent hover:bg-muted/60'
                      }`}
                    >
                      <EntityAvatar src={c.avatar_thumb} name={c.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-foreground">
                            {c.name}
                          </span>
                          <span className="shrink-0 rounded-full border border-border bg-card px-1.5 py-0.5 text-xs font-bold text-primary">
                            {tier}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {c.code && (
                            <span className="font-mono" dir="ltr">
                              {c.code}
                            </span>
                          )}
                          {c.phone && (
                            <span className="num-tabular" dir="ltr">
                              {c.phone}
                            </span>
                          )}
                          {c.wilaya && <span>{c.wilaya}</span>}
                        </div>
                      </div>
                      <div className="shrink-0 text-end">
                        {(c.balance_due || 0) > 0 ? (
                          <span className="num-tabular whitespace-nowrap text-xs font-bold text-destructive">
                            دين {currency(c.balance_due)}
                          </span>
                        ) : (c.advance_balance || 0) > 0 ? (
                          <span className="num-tabular whitespace-nowrap text-xs font-bold text-success">
                            تسبيق {currency(c.advance_balance)}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">مصفّى</span>
                        )}
                      </div>
                    </button>

                    <Link
                      to={`/customers/${c.id}`}
                      onClick={onClose}
                      title="فتح بروفايل الزبون والدفتر"
                      aria-label={`ملف ${c.name}`}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-primary hover:bg-muted"
                    >
                      <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-transparent px-4 py-2.5 text-xs text-muted-foreground">
          <span>↑/↓ للتنقل · Enter للاختيار · Esc للإغلاق</span>
          <button type="button" onClick={onClose} className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}>
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
