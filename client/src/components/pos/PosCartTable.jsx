import { memo, useEffect, useRef, useState } from 'react';
import { Check, Infinity as InfinityIcon, Minus, Pencil, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { currency, number } from '../../lib/format';
import { CARD_CLS } from '../../lib/ui';

function CartQtyInput({ productId, name, quantity, isFirst, onSelectRow, onSetQty, onOpenMultiply, onRefocusBarcode }) {
  const [draft, setDraft] = useState(String(quantity));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(quantity));
    }
  }, [quantity, focused]);

  const commit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft(String(quantity));
      return;
    }
    const parsed = Math.round(Number(trimmed));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDraft(String(quantity));
      return;
    }
    if (parsed !== quantity) {
      const ok = onSetQty(productId, parsed);
      if (ok === false) {
        setDraft(String(quantity));
      }
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      data-pos-qty-input={productId}
      data-pos-qty-first={isFirst ? '1' : undefined}
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        onSelectRow?.(productId);
        e.target.select();
      }}
      onDoubleClick={() => onOpenMultiply?.(productId)}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^\d]/g, '');
        setDraft(cleaned);
      }}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === '*' || e.key === '×' || e.code === 'NumpadMultiply') {
          e.preventDefault();
          onOpenMultiply?.(productId);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          commit();
          setFocused(false);
          onRefocusBarcode?.();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setDraft(String(quantity));
          setFocused(false);
          onRefocusBarcode?.();
        }
      }}
      title="اضغط * لتحديد الكمية بسرعة"
      aria-label={`كمية ${name}`}
      className="num-tabular h-8 w-12 rounded-[var(--radius-control)] border border-input bg-card text-center text-xs font-bold text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/35"
    />
  );
}

function PosCartTable({
  cart,
  flashProductId,
  selectedProductId = null,
  onSelectRow,
  onChangeQty,
  onSetQty,
  onSetPrice,
  onRemove,
  onOpenMultiply,
  onRefocusBarcode,
}) {
  const [editingPriceId, setEditingPriceId] = useState(null);
  const [draftPrice, setDraftPrice] = useState('');
  const rowRefs = useRef({});

  const selectedIdx = cart.findIndex((l) => l.product_id === selectedProductId);

  useEffect(() => {
    if (!selectedProductId) return;
    const el = rowRefs.current[selectedProductId];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedProductId, cart.length]);

  const startPriceEdit = (line) => {
    setEditingPriceId(line.product_id);
    setDraftPrice(String(line.sell_price));
  };

  const commitPriceEdit = (line) => {
    const num = Number(draftPrice);
    if (Number.isFinite(num) && num >= 0) {
      onSetPrice(line.product_id, num);
    }
    setEditingPriceId(null);
    onRefocusBarcode?.();
  };

  return (
    <div className={`flex min-h-[180px] flex-1 flex-col overflow-hidden ${CARD_CLS}`}>
      {cart.length === 0 ? (
        <div className="flex h-full min-h-[180px] flex-1 flex-col items-center justify-center gap-2 p-4 text-center text-muted-foreground">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-muted/60">
            <ShoppingCart className="h-6 w-6 text-primary" strokeWidth={1.75} />
          </div>
          <p className="text-sm font-semibold text-foreground">
            لا توجد منتجات في الفاتورة الحالية
          </p>
          <p className="max-w-xs text-xs leading-relaxed">
            امسح الباركود في المربع أعلاه أو اضغط على أي خدمة من القائمة اليسرى
          </p>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[460px] border-collapse text-start">
              <thead className="sticky top-0 z-10 border-b border-border bg-muted text-xs font-semibold text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3.5 py-2.5 text-start">المنتج</th>
                  <th scope="col" className="w-28 px-2 py-2.5 text-end">السعر</th>
                  <th scope="col" className="w-32 px-2 py-2.5 text-center">الكمية</th>
                  <th scope="col" className="w-28 px-2 py-2.5 text-end">الإجمالي</th>
                  <th scope="col" className="w-11 px-2 py-2.5 text-center">
                    <span className="sr-only">إزالة</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {cart.map((l, rowIdx) => {
                  const isFlashing = flashProductId === l.product_id;
                  const isSelected = selectedProductId === l.product_id;
                  const isService = Boolean(l.is_service);
                  const isEditing = editingPriceId === l.product_id;

                  return (
                    <tr
                      key={l.product_id}
                      ref={(node) => {
                        if (node) rowRefs.current[l.product_id] = node;
                        else delete rowRefs.current[l.product_id];
                      }}
                      data-cart-row="1"
                      data-product-id={l.product_id}
                      aria-selected={isSelected}
                      onClick={() => onSelectRow?.(l.product_id)}
                      className={`scroll-mt-10 cursor-pointer transition-colors duration-200 ${
                        isFlashing || isSelected ? 'bg-accent' : 'hover:bg-muted/45'
                      } ${isSelected ? 'ring-1 ring-inset ring-primary/40' : ''}`}
                    >
                    {/* Product name (NO image!) */}
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="line-clamp-1 font-semibold text-foreground">{l.name}</span>
                        {isService && (
                          <span
                            title="خدمة (سعر مرن قابل للتعديل)"
                            className="inline-flex shrink-0 items-center rounded-full border border-primary/25 bg-accent px-1.5 py-0.5 text-xs font-bold text-primary"
                          >
                            <InfinityIcon className="h-3 w-3" strokeWidth={1.75} />
                          </span>
                        )}
                      </div>
                      {l.barcode && (
                        <div className="mt-0.5 text-start">
                          <span className="font-mono text-xs text-muted-foreground" dir="ltr">
                            {l.barcode}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Unit Price (inline editable for services) */}
                    <td className="px-2 py-2.5 text-end">
                      {isEditing ? (
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            autoFocus
                            value={draftPrice}
                            onChange={(e) => setDraftPrice(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitPriceEdit(l);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                setEditingPriceId(null);
                                onRefocusBarcode?.();
                              }
                            }}
                            onBlur={() => commitPriceEdit(l)}
                            aria-label="تعديل سعر الخدمة"
                            className="num-tabular h-8 w-20 rounded-[var(--radius-control)] border border-ring bg-card px-2 text-end text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-ring/35"
                          />
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              commitPriceEdit(l);
                            }}
                            aria-label="تأكيد السعر"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-control)] bg-primary text-primary-foreground"
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          </button>
                        </div>
                      ) : isService ? (
                        <button
                          type="button"
                          onClick={() => startPriceEdit(l)}
                          title="اضغط لتعديل سعر الخدمة لهذه الفاتورة"
                          className="num-tabular inline-flex items-center justify-end gap-1 whitespace-nowrap rounded-[var(--radius-control)] px-1.5 py-0.5 font-medium text-foreground hover:bg-accent hover:text-primary"
                        >
                          <Pencil className="h-3 w-3 opacity-60" strokeWidth={1.75} />
                          <span>{currency(l.sell_price)}</span>
                        </button>
                      ) : (
                        <span className="num-tabular whitespace-nowrap font-medium text-muted-foreground">
                          {currency(l.sell_price)}
                        </span>
                      )}
                    </td>

                    {/* Quantity */}
                    <td className="px-2 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeQty(l.product_id, -1)}
                          aria-label="إنقاص الكمية"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-foreground transition-colors hover:bg-muted"
                        >
                          <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                        <CartQtyInput
                          productId={l.product_id}
                          name={l.name}
                          quantity={l.quantity}
                          isFirst={rowIdx === 0}
                          onSelectRow={onSelectRow}
                          onSetQty={onSetQty}
                          onOpenMultiply={onOpenMultiply}
                          onRefocusBarcode={onRefocusBarcode}
                        />
                        <button
                          type="button"
                          onClick={() => onChangeQty(l.product_id, 1)}
                          aria-label="زيادة الكمية"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-foreground transition-colors hover:bg-muted"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>

                    {/* Line Total */}
                    <td className="px-2 py-2.5 text-end">
                      <span className="num-tabular whitespace-nowrap font-bold text-foreground">
                        {currency(l.sell_price * l.quantity)}
                      </span>
                    </td>

                    {/* Remove */}
                    <td className="px-2 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemove(l.product_id);
                        }}
                        title="حذف السطر (Delete)"
                        aria-label={`حذف ${l.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors hover:bg-[var(--destructive-soft)] hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-muted/40 px-3.5 py-1.5 text-[11px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <kbd dir="ltr" className="rounded border border-border bg-card px-1 py-px font-mono font-semibold text-foreground">↑↓</kbd>
              تنقّل
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd dir="ltr" className="rounded border border-border bg-card px-1 py-px font-mono font-semibold text-primary">*</kbd>
              الكمية
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd dir="ltr" className="rounded border border-border bg-card px-1 py-px font-mono font-semibold text-destructive">Del</kbd>
              حذف
            </span>
          </div>
          {selectedIdx >= 0 && (
            <span dir="ltr" className="num-tabular font-semibold text-foreground">
              {number(selectedIdx + 1)} / {number(cart.length)}
            </span>
          )}
        </div>
      </>
      )}
    </div>
  );
}

export default memo(PosCartTable);
