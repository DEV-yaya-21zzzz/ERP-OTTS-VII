import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Plus,
  Minus,
  Pencil,
  Snowflake,
  Flame,
  Trash2,
  Package,
  AlertTriangle,
  LayoutGrid,
  List,
  Layers,
  Infinity as InfinityIcon,
  CheckCircle2,
  Barcode,
  Download,
  Upload,
  SlidersHorizontal,
  History,
  CheckSquare,
  Square,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  ALERT_WARNING_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  BADGE_SUCCESS_CLS,
  BADGE_WARNING_CLS,
  CARD_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import { useSettings } from '../context/SettingsContext';
import ProductFormModal from '../components/ProductFormModal';
import StockAdjustModal from '../components/StockAdjustModal';
import StockLedgerDrawer from '../components/StockLedgerDrawer';
import ImportCsvModal from '../components/ImportCsvModal';
import BarcodePrintModal from '../components/BarcodePrintModal';
import GlowButton from '../components/GlowButton';
import GlowSearchInput from '../components/GlowSearchInput';
import ConfirmDialog from '../components/ConfirmDialog';

function Tag({ children, className = '' }) {
  return <span className={`${BADGE_NEUTRAL_CLS} ${className}`}>{children}</span>;
}

function StockBadge({ qty, minStock = 0 }) {
  if (qty <= 0) {
    return (
      <span className={BADGE_DANGER_CLS}>
        <AlertTriangle className="h-4 w-4" strokeWidth={1.75} /> نافد من المخزون
      </span>
    );
  }
  if (qty <= minStock) {
    return (
      <span className={BADGE_WARNING_CLS} title={`الحد الأدنى للمخزون: ${minStock}`}>
        <AlertTriangle className="h-4 w-4" strokeWidth={1.75} /> منخفض · {number(qty)} متبقي
      </span>
    );
  }
  return <span className={BADGE_SUCCESS_CLS}>متوفر · {number(qty)}</span>;
}

function expiryMeta(dateStr, warnDays = 30) {
  if (!dateStr) return null;
  const exp = new Date(`${dateStr}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((exp - today) / 86400000);
  if (days < 0) return { label: `منتهي الصلاحية (${dateStr})`, cls: 'text-destructive font-semibold' };
  if (days <= warnDays) return { label: `ينتهي خلال ${days} يوم (${dateStr})`, cls: 'text-warning font-semibold' };
  return { label: `ينتهي في ${dateStr}`, cls: 'text-muted-foreground' };
}

function ProductActions({ p, busyId, compact = false, onDecrement, onAdjust, onMovements, onEdit, onFreeze, onRemove }) {
  const size = compact ? 'h-8 w-8' : 'h-9 w-9';
  const btn = `flex ${size} items-center justify-center rounded-xl border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`;
  const subtle = 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={onDecrement}
        disabled={busyId === p.id || p.is_service || p.stock_quantity < 1 || p.is_frozen}
        title={p.is_service ? 'الخدمات بدون مخزون' : 'إنقاص المخزون بمقدار 1'}
        aria-label="إنقاص المخزون"
        className={`${btn} ${subtle} disabled:opacity-40`}
      >
        <Minus className="h-4 w-4" strokeWidth={1.75} />
      </button>
      {!p.is_service && (
        <>
          <button
            type="button"
            onClick={onAdjust}
            title="جرد / تعديل المخزون"
            aria-label="تعديل المخزون"
            className={`${btn} ${subtle}`}
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={onMovements}
            title="سجل حركة المخزون"
            aria-label="سجل الحركة"
            className={`${btn} ${subtle}`}
          >
            <History className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </>
      )}
      <button
        type="button"
        onClick={onEdit}
        title="تعديل المنتج"
        aria-label="تعديل المنتج"
        className={`${btn} ${subtle}`}
      >
        <Pencil className="h-4 w-4" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={onFreeze}
        title={p.is_frozen ? 'إلغاء التجميد (إظهار في نقطة البيع)' : 'تجميد (إخفاء من البيع مع حفظ الفواتير)'}
        aria-label={p.is_frozen ? 'إلغاء التجميد' : 'تجميد'}
        className={`${btn} ${
          p.is_frozen
            ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-success hover:opacity-90'
            : subtle
        }`}
      >
        {p.is_frozen ? (
          <Flame className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <Snowflake className="h-4 w-4" strokeWidth={1.75} />
        )}
      </button>
      <button
        type="button"
        onClick={onRemove}
        title="حذف نهائي"
        aria-label="حذف نهائي"
        className={`${btn} border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive hover:opacity-90`}
      >
        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}

export default function Products() {
  const { settings } = useSettings();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = searchParams.get('filter') || 'all';
  const initialQuery = searchParams.get('search') || '';

  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState(initialQuery);
  const [view, setView] = useState('grid');
  const [modal, setModal] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [ledgerTarget, setLedgerTarget] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [labelProducts, setLabelProducts] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const searchInputRef = useRef(null);

  const showFrozen = filter === 'frozen';

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
    if (searchParams.get('focus') === 'search') {
      searchInputRef.current?.focus();
    }
  }, [searchParams]);

  const setFilter = (nextFilter) => {
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    if (nextFilter === 'all') next.delete('filter');
    else next.set('filter', nextFilter);
    setSearchParams(next, { replace: true });
  };

  const load = useCallback(async () => {
    try {
      setProducts(await api.products.list({ includeFrozen: showFrozen ? '1' : '0', search }));
    } catch (e) {
      setError(e.message);
    }
  }, [search, showFrozen]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const act = async (fn, id) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const freeze = (p) =>
    act(() => (p.is_frozen ? api.products.unfreeze(p.id) : api.products.freeze(p.id)), p.id);

  const remove = (p) => {
    setConfirmDelete(p);
  };

  const confirmRemoveProduct = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    await act(() => api.products.remove(target.id), target.id);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = visible.map((p) => p.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const runBulkFreeze = async (freezeMode) => {
    if (selectedIds.length === 0) return;
    await act(
      () => Promise.all(selectedIds.map((id) => (freezeMode ? api.products.freeze(id) : api.products.unfreeze(id)))),
      'bulk'
    );
    setSelectedIds([]);
  };

  const runBulkDelete = async () => {
    setBulkDeleteConfirm(false);
    await act(() => Promise.all(selectedIds.map((id) => api.products.remove(id))), 'bulk');
    setSelectedIds([]);
  };

  const warnDays = Number(settings.expiryWarningDays) || 30;
  const thresholdFallback = Number(settings.lowStockThreshold) || 5;
  const isLowItem = (p) =>
    !p.is_frozen &&
    !p.is_service &&
    p.stock_quantity <= (p.min_stock > 0 ? p.min_stock : thresholdFallback);

  const summary = useMemo(() => {
    const active = products.filter((p) => !p.is_frozen);
    const lowOrOut = active.filter(isLowItem).length;
    const special = active.filter((p) => p.is_service || p.is_bundle).length;
    const healthy = active.filter((p) => !p.is_service && !isLowItem(p)).length;
    return { total: active.length, healthy, lowOrOut, special };
  }, [products, thresholdFallback]);

  const visible = useMemo(() => {
    return products.filter((p) => {
      if (filter === 'frozen') return p.is_frozen;
      if (p.is_frozen) return false;
      if (filter === 'low') return isLowItem(p);
      if (filter === 'bundles') return p.is_bundle;
      if (filter === 'services') return p.is_service;
      return true;
    });
  }, [products, filter, thresholdFallback]);

  const compact = !!settings.compactCards;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`${CARD_CLS} p-4 text-start transition-all hover:border-primary/40 ${
            filter === 'all' ? 'border-primary ring-2 ring-ring/20' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{t('products.stats.total')}</span>
            <Package className="h-4 w-4 text-primary" strokeWidth={1.75} />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(summary.total)}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`${CARD_CLS} p-4 text-start transition-all hover:border-primary/40`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{t('products.stats.inStock')}</span>
            <CheckCircle2 className="h-4 w-4 text-success" strokeWidth={1.75} />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(summary.healthy)}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('low')}
          className={`${CARD_CLS} p-4 text-start transition-all hover:border-primary/40 ${
            filter === 'low' ? 'border-primary ring-2 ring-ring/20' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{t('products.stats.lowOrOut')}</span>
            <AlertTriangle className="h-4 w-4 text-warning" strokeWidth={1.75} />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(summary.lowOrOut)}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('bundles')}
          className={`${CARD_CLS} p-4 text-start transition-all hover:border-primary/40 ${
            filter === 'bundles' || filter === 'services' ? 'border-primary ring-2 ring-ring/20' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{t('products.stats.special')}</span>
            <Layers className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(summary.special)}</p>
        </button>
      </div>

      {settings.lowStockAlerts && summary.lowOrOut > 0 && filter !== 'low' && (
        <div className={`justify-between ${ALERT_WARNING_CLS}`}>
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            {number(summary.lowOrOut)} {t('products.lowStockBanner')}
          </span>
          <button
            type="button"
            onClick={() => setFilter('low')}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
          >
            {t('products.filters.low')}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] flex-1">
          <GlowSearchInput
            ref={searchInputRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو الباركود أو الفئة…"
          />
        </div>
        <div className={SEGMENT_WRAP_CLS}>
          {[
            { id: 'all', label: t('products.filters.all') },
            { id: 'low', label: t('products.filters.low') },
            { id: 'bundles', label: t('products.filters.bundles') },
            { id: 'services', label: t('products.filters.services') },
            { id: 'frozen', label: t('products.filters.frozen') },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={segmentBtnCls(filter === f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className={SEGMENT_WRAP_CLS}>
          <button
            type="button"
            onClick={() => setView('grid')}
            className={segmentBtnCls(view === 'grid')}
            title="عرض شبكي"
          >
            <LayoutGrid className="h-4 w-4" strokeWidth={1.75} /> شبكة
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={segmentBtnCls(view === 'list')}
            title="عرض قائمة"
          >
            <List className="h-4 w-4" strokeWidth={1.75} /> قائمة
          </button>
        </div>
        <GlowButton onClick={() => setModal({})}>
          <Plus className="h-4 w-4" strokeWidth={1.75} /> إضافة منتج
        </GlowButton>
        <button
          type="button"
          onClick={() => api.products.exportCsv().catch((e) => setError(e.message))}
          className={SECONDARY_BTN_CLS}
          title="تصدير ملف CSV متوافق مع Excel العربي"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} /> تصدير CSV
        </button>
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className={SECONDARY_BTN_CLS}
        >
          <Upload className="h-4 w-4" strokeWidth={1.75} /> استيراد CSV
        </button>
        <button
          type="button"
          disabled={visible.length === 0}
          onClick={() => {
            const target = selectedIds.length > 0 ? visible.filter((p) => selectedIds.includes(p.id)) : visible.slice(0, 12);
            setLabelProducts(target);
          }}
          className={SECONDARY_BTN_CLS}
        >
          <Barcode className="h-4 w-4" strokeWidth={1.75} /> ملصقات الباركود
        </button>
      </div>

      {visible.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
            >
              {visible.length > 0 && visible.every((p) => selectedIds.includes(p.id)) ? (
                <CheckSquare className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Square className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              )}
              {selectedIds.length > 0 ? `تم تحديد ${number(selectedIds.length)} عنصر` : 'تحديد الكل للإجراءات الجماعية'}
            </button>
          </div>
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => runBulkFreeze(true)} className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}>
                <Snowflake className="h-3.5 w-3.5" strokeWidth={1.75} /> تجميد المحدد
              </button>
              <button type="button" onClick={() => runBulkFreeze(false)} className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}>
                <Flame className="h-3.5 w-3.5" strokeWidth={1.75} /> فك التجميد
              </button>
              <button
                type="button"
                onClick={() => setLabelProducts(visible.filter((p) => selectedIds.includes(p.id)))}
                className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
              >
                <Barcode className="h-3.5 w-3.5" strokeWidth={1.75} /> طباعة ملصقات ({number(selectedIds.length)})
              </button>
              <button
                type="button"
                onClick={() => setBulkDeleteConfirm(true)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-3 py-1 text-xs font-semibold text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} /> حذف ({number(selectedIds.length)})
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card py-20 text-muted-foreground">
          <Package className="mb-2 h-8 w-8 text-muted-foreground" strokeWidth={1.75} />
          <p className="font-semibold text-foreground">لا توجد منتجات مطابقة</p>
          <p className="mt-1 text-sm">أضف منتجك الأول للبدء في البيع والمتابعة</p>
        </div>
      ) : view === 'grid' ? (
        <div
          className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
            compact ? 'md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5' : 'lg:grid-cols-3 xl:grid-cols-4'
          }`}
        >
          {visible.map((p) => (
            <div
              key={p.id}
              className={`group flex h-full flex-col overflow-hidden ${CARD_CLS} hover:border-primary/40 ${
                p.is_frozen ? 'opacity-65' : ''
              }`}
            >
              <div className={`relative flex aspect-[4/3] w-full items-center justify-center border-b border-border bg-muted/50 ${compact ? 'max-h-32' : 'max-h-40'}`}>
                {p.image_url ? (
                  <img
                    src={p.image_url}
                    alt={p.name}
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <Package className="h-8 w-8 text-muted-foreground/50" strokeWidth={1.75} />
                )}
                <div className="absolute start-2.5 top-2.5 flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleSelect(p.id)}
                    aria-label={selectedIds.includes(p.id) ? 'إلغاء تحديد المنتج' : 'تحديد المنتج'}
                    className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-card/90 text-primary"
                  >
                    {selectedIds.includes(p.id) ? (
                      <CheckSquare className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Square className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                    )}
                  </button>
                  {p.is_service && (
                    <Tag>
                      <InfinityIcon className="h-4 w-4" strokeWidth={1.75} /> خدمة
                    </Tag>
                  )}
                  {p.is_bundle && (
                    <Tag>
                      <Layers className="h-4 w-4" strokeWidth={1.75} /> حزمة
                    </Tag>
                  )}
                  {p.is_frozen && (
                    <Tag>
                      <Snowflake className="h-4 w-4" strokeWidth={1.75} /> مجمد
                    </Tag>
                  )}
                  {p.category && <Tag>{p.category}</Tag>}
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <h3 className="line-clamp-2 font-semibold text-foreground" title={p.name}>
                  {p.name}
                </h3>
                {p.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{p.description}</p>
                )}
                <div className="mt-3 flex flex-wrap items-baseline gap-2">
                  <span className="num-tabular text-lg font-bold text-primary">{currency(p.sell_price)}</span>
                  <span className="num-tabular text-xs text-muted-foreground">التكلفة: {currency(p.buy_price)}</span>
                  {Number(p.wholesale_price) > 0 && (
                    <span className={BADGE_PRIMARY_CLS}>جملة: {currency(p.wholesale_price)}</span>
                  )}
                </div>
                {(Number(p.buy_price) > 0 && Number(p.sell_price) < Number(p.buy_price)) && (
                  <p className="mt-1 text-xs font-semibold text-destructive">تحذير: السعر أقل من التكلفة</p>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {p.is_service ? (
                    <Tag>خدمة · متاحة دائماً</Tag>
                  ) : (
                    <StockBadge
                      qty={p.stock_quantity}
                      minStock={p.min_stock > 0 ? p.min_stock : thresholdFallback}
                    />
                  )}
                  {p.sku && <Tag className="font-mono">{p.sku}</Tag>}
                </div>
                {expiryMeta(p.expiry_date, warnDays) && (
                  <p className={`mt-1.5 text-xs ${expiryMeta(p.expiry_date, warnDays).cls}`}>
                    {expiryMeta(p.expiry_date, warnDays).label}
                  </p>
                )}

                <div className="mt-auto pt-4">
                  <div className="border-t border-border pt-3">
                    <ProductActions
                      p={p}
                      busyId={busyId}
                      onDecrement={() => act(() => api.products.decrement(p.id), p.id)}
                      onAdjust={() => setAdjustTarget(p)}
                      onMovements={() => setLedgerTarget(p)}
                      onEdit={() => setModal(p)}
                      onFreeze={() => freeze(p)}
                      onRemove={() => remove(p)}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={`overflow-x-auto ${CARD_CLS}`}>
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/60 text-start text-xs text-muted-foreground">
                <th className="px-4 py-3.5 font-semibold">المنتج</th>
                <th className="px-4 py-3.5 font-semibold">الفئة</th>
                <th className="px-4 py-3.5 font-semibold">الباركود</th>
                <th className="px-4 py-3.5 font-semibold">المخزون</th>
                <th className="px-4 py-3.5 font-semibold">الصلاحية</th>
                <th className="px-4 py-3.5 font-semibold">سعر البيع</th>
                <th className="px-4 py-3.5 text-end font-semibold">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((p) => (
                <tr
                  key={p.id}
                  className={`transition-colors hover:bg-muted/40 ${
                    p.is_frozen ? 'opacity-55' : ''
                  }`}
                >
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/50">
                        {p.image_url ? (
                          <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
                        ) : (
                          <Package className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground" title={p.name}>
                          {p.name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          {p.is_bundle && <Tag>حزمة</Tag>}
                          {p.is_frozen && (
                            <Tag>
                              <Snowflake className="h-4 w-4" strokeWidth={1.75} /> مجمد
                            </Tag>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    {p.category ? <Tag>{p.category}</Tag> : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="num-tabular px-4 py-3.5 font-mono text-xs text-muted-foreground">
                    {p.barcode || <span>—</span>}
                  </td>
                  <td className="px-4 py-3.5">
                    {p.is_service ? (
                      <Tag>
                        <InfinityIcon className="h-4 w-4" strokeWidth={1.75} /> خدمة
                      </Tag>
                    ) : (
                      <StockBadge
                        qty={p.stock_quantity}
                        minStock={p.min_stock > 0 ? p.min_stock : thresholdFallback}
                      />
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    {expiryMeta(p.expiry_date, warnDays) ? (
                      <span className={expiryMeta(p.expiry_date, warnDays).cls}>
                        {expiryMeta(p.expiry_date, warnDays).label}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="num-tabular font-semibold text-primary">{currency(p.sell_price)}</span>
                    <span className="num-tabular ms-2 text-xs text-muted-foreground">
                      (التكلفة: {currency(p.buy_price)})
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end">
                      <ProductActions
                        p={p}
                        busyId={busyId}
                        compact
                        onDecrement={() => act(() => api.products.decrement(p.id), p.id)}
                        onAdjust={() => setAdjustTarget(p)}
                        onMovements={() => setLedgerTarget(p)}
                        onEdit={() => setModal(p)}
                        onFreeze={() => freeze(p)}
                        onRemove={() => remove(p)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <ProductFormModal
          product={modal.id ? modal : null}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            load();
          }}
        />
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        danger
        title="حذف المنتج نهائياً"
        message={
          confirmDelete
            ? `هل تريد حذف "${confirmDelete.name}" نهائياً؟ سيتم الاحتفاظ بسجل الفواتير التاريخية دون فقدانها.`
            : ''
        }
        confirmLabel="حذف نهائي"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={confirmRemoveProduct}
      />

      <ConfirmDialog
        open={bulkDeleteConfirm}
        danger
        title="حذف جماعي للمنتجات"
        message={`هل تريد حذف ${number(selectedIds.length)} منتج محدد نهائياً؟`}
        confirmLabel="حذف المحدد"
        onCancel={() => setBulkDeleteConfirm(false)}
        onConfirm={runBulkDelete}
      />

      {adjustTarget && (
        <StockAdjustModal
          product={adjustTarget}
          onClose={() => setAdjustTarget(null)}
          onSaved={() => {
            setAdjustTarget(null);
            load();
          }}
        />
      )}

      {ledgerTarget && (
        <StockLedgerDrawer product={ledgerTarget} onClose={() => setLedgerTarget(null)} />
      )}

      {importOpen && (
        <ImportCsvModal
          onClose={() => setImportOpen(false)}
          onImported={() => {
            setImportOpen(false);
            load();
          }}
        />
      )}

      {labelProducts && (
        <BarcodePrintModal products={labelProducts} onClose={() => setLabelProducts(null)} />
      )}
    </div>
  );
}
