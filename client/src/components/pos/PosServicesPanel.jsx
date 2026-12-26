import { memo, useState } from 'react';
import {
  Infinity as InfinityIcon,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { currency } from '../../lib/format';
import {
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../../lib/ui';
import GlowButton from '../GlowButton';

function ServiceFallbackVisual({ item, Icon }) {
  const letter = (item.label || item.name || '؟').trim().charAt(0).toUpperCase();
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-accent/65 text-primary">
      {Icon ? (
        <Icon className="h-7 w-7" strokeWidth={1.75} />
      ) : (
        <span className="text-xl font-bold leading-none">{letter}</span>
      )}
    </div>
  );
}

function ServiceCardThumb({ svc, title }) {
  const [failed, setFailed] = useState(false);
  if (svc.image_url && !failed) {
    return (
      <img
        src={svc.image_url}
        alt={title}
        loading="lazy"
        className="h-full w-full object-cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return <ServiceFallbackVisual item={svc} Icon={svc.icon} />;
}

function PosServicesPanel({
  services,
  cartQtyByProductId,
  onQuickAdd,
  onSaveCustomServiceLine,
  onAddNewService,
}) {
  const [filterText, setFilterText] = useState('');
  const [editTarget, setEditTarget] = useState(null);
  const [editQty, setEditQty] = useState('1');
  const [editPrice, setEditPrice] = useState('');

  const q = filterText.trim().toLowerCase();
  const visible = q
    ? services.filter((s) => `${s.label || s.name} ${s.category || ''}`.toLowerCase().includes(q))
    : services;

  const openEditor = (svc, e) => {
    e?.stopPropagation();
    const currentQty = svc.id ? cartQtyByProductId[svc.id] || 0 : 0;
    setEditTarget(svc);
    setEditQty(String(currentQty > 0 ? currentQty : 1));
    setEditPrice(String(svc.sell_price ?? svc.price ?? 0));
  };

  const submitEditor = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    const qty = Math.max(1, Math.round(Number(editQty) || 1));
    const price = Number(editPrice);
    if (!Number.isFinite(price) || price < 0) return;
    await onSaveCustomServiceLine(editTarget, qty, price);
    setEditTarget(null);
  };

  return (
    <aside
      aria-label="الخدمات والخدمات الإلكترونية"
      className={`flex h-full min-h-[320px] flex-col overflow-hidden ${CARD_CLS}`}
    >
      {/* Header: خدمات / ∞ */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] bg-primary text-primary-foreground">
            <InfinityIcon className="h-4 w-4" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-sm font-bold leading-tight text-foreground sm:text-base">
              خدمات / ∞
            </h2>
            <p className="text-xs text-muted-foreground">
              الخدمات والخدمات الإلكترونية فقط
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAddNewService}
          title="إضافة خدمة إلكترونية جديدة"
          className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-control)] border border-border bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground transition-colors hover:bg-muted"
        >
          <Plus className="h-3.5 w-3.5 text-primary" strokeWidth={2} />
          جديد
        </button>
      </div>

      {/* Show inline search only when there are many services */}
      {services.length > 9 && (
        <div className="shrink-0 border-b border-border px-3 py-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="بحث في الخدمات…"
              className={`${INPUT_CLS} min-h-9 py-1 ps-8 text-xs`}
            />
          </div>
        </div>
      )}

      {/* Services Grid — internal scroll only */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {visible.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 p-4 text-center text-muted-foreground">
            <InfinityIcon className="h-8 w-8 text-primary/60" strokeWidth={1.75} />
            <p className="text-sm font-semibold text-foreground">لا توجد خدمات مطابقة</p>
            <p className="text-xs">أضف خدمة أو منتجاً ضمن فئة «الخدمات الإلكترونية»</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
            {visible.map((svc) => {
              const title = svc.label || svc.name;
              const price = Number(svc.sell_price ?? svc.price) || 0;
              const qtyInCart = svc.id ? cartQtyByProductId[svc.id] || 0 : 0;

              return (
                <div
                  key={svc.key || svc.id}
                  className={`group relative flex flex-col overflow-hidden rounded-[var(--radius-card)] border bg-card transition-all ${
                    qtyInCart > 0
                      ? 'border-primary ring-2 ring-ring/30'
                      : 'border-border hover:border-primary/45 hover:shadow-sm'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onQuickAdd(svc)}
                    onDoubleClick={(e) => openEditor(svc, e)}
                    title={`إضافة "${title}" (+1) — نقر مزدوج لتعديل الكمية والسعر`}
                    className="flex flex-1 flex-col text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden border-b border-border bg-muted/50">
                      <ServiceCardThumb svc={svc} title={title} />

                      {qtyInCart > 0 && (
                        <span className="num-tabular absolute end-1.5 top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground shadow">
                          {qtyInCart}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-2.5">
                      <p className="line-clamp-2 text-xs font-semibold leading-snug text-foreground">
                        {title}
                      </p>
                      <span className="num-tabular mt-1.5 block text-xs font-bold text-primary">
                        {currency(price)}
                      </span>
                    </div>
                  </button>

                  {/* Explicit quick-edit trigger for quantity & custom price */}
                  <button
                    type="button"
                    onClick={(e) => openEditor(svc, e)}
                    title="تعديل الكمية والسعر"
                    aria-label={`تعديل كمية وسعر ${title}`}
                    className="absolute start-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card/90 text-muted-foreground opacity-90 transition-colors hover:bg-primary hover:text-primary-foreground"
                  >
                    <Pencil className="h-3 w-3" strokeWidth={1.75} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Custom Qty / Price Quick Editor Modal */}
      {editTarget && (
        <div className={MODAL_OVERLAY_CLS} onClick={() => setEditTarget(null)}>
          <form
            onSubmit={submitEditor}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className={`w-full max-w-xs ${MODAL_PANEL_CLS}`}
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h3 className="truncate text-sm font-bold text-foreground">
                {editTarget.label || editTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="إغلاق"
                className="rounded-[var(--radius-control)] p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <div>
                <label className={LABEL_CLS}>السعر للوحدة (دج)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  autoFocus
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className={`${INPUT_CLS} num-tabular`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>الكمية</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  className={`${INPUT_CLS} num-tabular`}
                />
              </div>
              <div className="rounded-[var(--radius-control)] border border-border bg-muted/50 px-3 py-2 text-center text-xs text-muted-foreground">
                المجموع:{' '}
                <strong className="num-tabular text-sm text-primary">
                  {currency((Number(editPrice) || 0) * Math.max(1, Math.round(Number(editQty) || 1)))}
                </strong>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
              <button type="button" onClick={() => setEditTarget(null)} className={SECONDARY_BTN_CLS}>
                إلغاء
              </button>
              <GlowButton type="submit">تطبيق</GlowButton>
            </div>
          </form>
        </div>
      )}
    </aside>
  );
}

export default memo(PosServicesPanel);
