import { forwardRef, memo, useState } from 'react';
import { AlertTriangle, Infinity as InfinityIcon, PackagePlus, ScanBarcode, Search } from 'lucide-react';
import { currency, number } from '../../lib/format';
import { ALERT_ERROR_CLS, INPUT_CLS } from '../../lib/ui';

const PosBarcodeBar = forwardRef(function PosBarcodeBar(
  {
    value,
    onChange,
    onSubmitExactOrPick,
    suggestions,
    onPickSuggestion,
    missingBarcode,
    onCreateMissingBarcode,
    allowNegativeStock,
  },
  inputRef
) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const showDropdown = open && value.trim().length > 0 && suggestions.length > 0;

  const handleKeyDown = (e) => {
    if (showDropdown) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        return;
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const picked = showDropdown ? suggestions[activeIdx] : null;
      onSubmitExactOrPick(value, picked);
      setActiveIdx(0);
      setOpen(false);
    }
  };

  return (
    <div className="shrink-0 space-y-2">
      <div className="relative flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setActiveIdx(0);
              setOpen(true);
            }}
            onFocus={() => {
              if (value.trim()) setOpen(true);
            }}
            onBlur={() => setTimeout(() => setOpen(false), 140)}
            onKeyDown={handleKeyDown}
            placeholder="مربع الباركود — امسح الرمز أو اكتب اسم المنتج واضغط Enter"
            aria-label="مربع الباركود"
            data-pos-barcode="1"
            className={`${INPUT_CLS} min-h-12 pe-11 ps-10 text-sm font-medium sm:text-base`}
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => inputRef?.current?.focus()}
            title="تركيز فوري على قارئ الباركود"
            aria-label="تركيز على الباركود"
            className="absolute end-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-primary transition-colors hover:bg-muted"
          >
            <ScanBarcode className="h-5 w-5" strokeWidth={1.75} />
          </button>

          {showDropdown && (
            <div
              role="listbox"
              aria-label="نتائج البحث السريع"
              className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-[var(--radius-card)] border border-border bg-popover p-1.5 text-popover-foreground shadow-md"
            >
              {suggestions.map((p, idx) => {
                const out =
                  !allowNegativeStock && !p.is_service && !p.is_bundle && (p.stock_quantity || 0) <= 0;
                const active = idx === activeIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    disabled={out}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onPickSuggestion(p);
                      setOpen(false);
                      setActiveIdx(0);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-[var(--radius-control)] px-3 py-2 text-start text-xs transition-colors sm:text-sm ${
                      out
                        ? 'cursor-not-allowed opacity-50'
                        : active
                          ? 'bg-accent text-accent-foreground'
                          : 'hover:bg-muted'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">{p.name}</p>
                      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {p.barcode && (
                          <span className="font-mono" dir="ltr">
                            {p.barcode}
                          </span>
                        )}
                        {p.category && <span>{p.category}</span>}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end">
                      <span className="num-tabular font-bold text-primary">
                        {currency(p.sell_price)}
                      </span>
                      {p.is_service ? (
                        <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
                          <InfinityIcon className="h-3 w-3" strokeWidth={1.75} /> خدمة
                        </span>
                      ) : (
                        <span
                          className={`num-tabular text-xs font-semibold ${
                            (p.stock_quantity || 0) <= 0 ? 'text-destructive' : 'text-success'
                          }`}
                        >
                          {p.is_bundle ? 'حزمة' : (p.stock_quantity || 0) <= 0 ? 'نافد' : `متاح ${number(p.stock_quantity)}`}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {missingBarcode && (
        <div className={`justify-between py-2 text-xs ${ALERT_ERROR_CLS}`}>
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            الباركود <strong className="font-mono" dir="ltr">{missingBarcode}</strong> غير مسجل في النظام.
          </span>
          <button
            type="button"
            onClick={() => onCreateMissingBarcode(missingBarcode)}
            className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-control)] border border-border bg-card px-2.5 py-1 text-xs font-bold text-primary hover:bg-muted"
          >
            <PackagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
            إضافة سريعة (F5)
          </button>
        </div>
      )}
    </div>
  );
});

export default memo(PosBarcodeBar);
