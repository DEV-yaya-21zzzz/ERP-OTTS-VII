import { useCallback, useEffect, useRef, useState } from 'react';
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
  SlidersHorizontal,
  History,
  CheckSquare,
  Square,
  ShieldCheck,
  MapPin,
  ChevronRight,
  ChevronLeft,
  ClipboardCheck,
  TrendingUp,
  Printer,
  PackagePlus,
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
  INPUT_AUTO_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import { useSettings } from '../context/SettingsContext';
import ProductFormModal from '../components/ProductFormModal';
import StockAdjustModal from '../components/StockAdjustModal';
import StockLedgerDrawer from '../components/StockLedgerDrawer';
import BarcodePrintModal from '../components/BarcodePrintModal';
import GlowButton from '../components/GlowButton';
import GlowSearchInput from '../components/GlowSearchInput';
import ConfirmDialog from '../components/ConfirmDialog';
import AddProductTab from '../components/products/AddProductTab';
import StockTab from '../components/products/StockTab';
import MovementTab from '../components/products/MovementTab';
import PrintLabelsTab from '../components/products/PrintLabelsTab';
import ManagerConfirmModal from '../components/products/ManagerConfirmModal';

const PAGE_SIZE = 48;

function Tag({ children, className = '' }) {
  return <span className={`${BADGE_NEUTRAL_CLS} ${className}`}>{children}</span>;
}

function StockBadge({ qty, minStock = 0 }) {
  if (qty <= 0) {
    return (
      <span className={BADGE_DANGER_CLS}>
        <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} /> نافد
      </span>
    );
  }
  if (qty <= minStock) {
    return (
      <span className={BADGE_WARNING_CLS} title={`الحد الأدنى للمخزون: ${minStock}`}>
        <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} /> منخفض · {number(qty)}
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

function ProductActions({ p, busyId, compact = false, onDecrement, onAdjust, onMovements, onEdit, onFreeze, onRemove, onApprove }) {
  const size = compact ? 'h-8 w-8' : 'h-9 w-9';
  const btn = `flex ${size} items-center justify-center rounded-[var(--radius-control)] border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`;
  const subtle = 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {p.needs_review && (
        <button
          type="button"
          onClick={onApprove}
          title="اعتماد المنتج (تأكيد المدير)"
          aria-label="اعتماد المنتج"
          className={`${btn} border-[var(--warning-border)] bg-[var(--warning-soft)] text-warning hover:opacity-90`}
        >
          <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
        </button>
      )}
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
          <button type="button" onClick={onAdjust} title="تعديل المخزون" aria-label="تعديل المخزون" className={`${btn} ${subtle}`}>
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={onMovements} title="سجل حركة المخزون" aria-label="سجل الحركة" className={`${btn} ${subtle}`}>
            <History className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </>
      )}
      <button type="button" onClick={onEdit} title="تعديل المنتج" aria-label="تعديل المنتج" className={`${btn} ${subtle}`}>
        <Pencil className="h-4 w-4" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={onFreeze}
        title={p.is_frozen ? 'إلغاء التجميد' : 'تجميد (إخفاء من البيع)'}
        aria-label={p.is_frozen ? 'إلغاء التجميد' : 'تجميد'}
        className={`${btn} ${p.is_frozen ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-success' : subtle}`}
      >
        {p.is_frozen ? <Flame className="h-4 w-4" strokeWidth={1.75} /> : <Snowflake className="h-4 w-4" strokeWidth={1.75} />}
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
  const activeTab = searchParams.get('tab') || 'list';
  const filter = searchParams.get('filter') || 'all';
  const initialQuery = searchParams.get('search') || '';

  const [products, setProducts] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({ total: 0, healthy: 0, lowOrOut: 0, special: 0, needsReview: 0, frozen: 0 });
  const [meta, setMeta] = useState({ categories: [], locations: [], pendingReprints: 0 });

  const [search, setSearch] = useState(initialQuery);
  const [category, setCategory] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [view, setView] = useState('grid');
  const [loading, setLoading] = useState(true);

  const [modal, setModal] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [ledgerTarget, setLedgerTarget] = useState(null);
  const [labelProducts, setLabelProducts] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
    if (searchParams.get('focus') === 'search') {
      searchInputRef.current?.focus();
    }
  }, [searchParams]);

  const setTab = (nextTab) => {
    const next = new URLSearchParams();
    if (nextTab !== 'list') next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const setFilter = (nextFilter) => {
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    next.delete('tab');
    if (nextFilter === 'all') next.delete('filter');
    else next.set('filter', nextFilter);
    setPage(1);
    setSearchParams(next, { replace: true });
  };

  const loadMeta = useCallback(async () => {
    try {
      const m = await api.products.meta();
      setMeta({ categories: m.categories || [], locations: m.locations || [], pendingReprints: m.pendingReprints || 0 });
      if (m.summary) setSummary(m.summary);
    } catch {
      /* ignore meta error */
    }
  }, []);

  const loadList = useCallback(async () => {
    if (activeTab !== 'list') return;
    setLoading(true);
    setError('');
    try {
      const res = await api.products.list({
        paginated: '1',
        page,
        pageSize: PAGE_SIZE,
        includeFrozen: filter === 'frozen' ? '1' : '0',
        filter: filter === 'all' ? '' : filter,
        search,
        category,
        location: locationFilter,
        sort,
      });
      setProducts(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
      if (res.summary) setSummary(res.summary);
    } catch (e) {
      setError(e.message || 'تعذر تحميل المنتجات');
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, filter, search, category, locationFilter, sort]);

  useEffect(() => { loadMeta(); }, [loadMeta]);

  useEffect(() => {
    const timer = setTimeout(loadList, 220);
    return () => clearTimeout(timer);
  }, [loadList]);

  const refreshAll = () => {
    loadMeta();
    loadList();
  };

  const act = async (fn, id) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      await refreshAll();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const freeze = (p) => act(() => (p.is_frozen ? api.products.unfreeze(p.id) : api.products.freeze(p.id)), p.id);

  const confirmRemoveProduct = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    await act(() => api.products.remove(target.id), target.id);
  };

  const handleApproveProduct = async (creds) => {
    await api.products.approve(approveTarget.id, creds);
    setApproveTarget(null);
    refreshAll();
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = products.map((p) => p.id);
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
  const compact = !!settings.compactCards;

  const BRANCHES = [
    { id: 'list', label: 'المنتجات', icon: Package },
    { id: 'add', label: 'إضافة منتج', icon: PackagePlus },
    { id: 'stock', label: 'المخزون', icon: ClipboardCheck, badge: summary.lowOrOut > 0 ? summary.lowOrOut : 0 },
    { id: 'movement', label: 'حركة المنتجات', icon: TrendingUp },
    { id: 'print', label: 'الطباعة والملصقات', icon: Printer, badge: meta.pendingReprints > 0 ? meta.pendingReprints : 0 },
  ];

  return (
    <div className="space-y-4">
      {/* 5-Branch Section Bar (synced with Sidebar) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          {BRANCHES.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setTab(b.id)}
              className={segmentBtnCls(activeTab === b.id)}
            >
              <b.icon className="h-4 w-4" strokeWidth={1.75} />
              <span>{b.label}</span>
              {b.badge > 0 && (
                <span className="num-tabular ms-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-xs font-bold text-destructive-foreground">
                  {number(b.badge)}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'add' && <AddProductTab onProductChanged={loadMeta} />}
      {activeTab === 'stock' && <StockTab onChanged={loadMeta} />}
      {activeTab === 'movement' && <MovementTab />}
      {activeTab === 'print' && <PrintLabelsTab onChanged={loadMeta} />}

      {activeTab === 'list' && (
        <div className="space-y-5">
          {/* Summary Stats */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`${CARD_CLS} p-4 text-start transition-colors hover:border-primary/40 ${filter === 'all' ? 'border-primary ring-2 ring-ring/20' : ''}`}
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
              className={`${CARD_CLS} p-4 text-start transition-colors hover:border-primary/40`}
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
              className={`${CARD_CLS} p-4 text-start transition-colors hover:border-primary/40 ${filter === 'low' ? 'border-primary ring-2 ring-ring/20' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{t('products.stats.lowOrOut')}</span>
                <AlertTriangle className="h-4 w-4 text-warning" strokeWidth={1.75} />
              </div>
              <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(summary.lowOrOut)}</p>
            </button>

            <button
              type="button"
              onClick={() => setFilter('needs_review')}
              className={`${CARD_CLS} p-4 text-start transition-colors hover:border-primary/40 ${filter === 'needs_review' ? 'border-primary ring-2 ring-ring/20' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">تحتاج مراجعة المدير</span>
                <ShieldCheck className="h-4 w-4 text-warning" strokeWidth={1.75} />
              </div>
              <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(summary.needsReview || 0)}</p>
            </button>
          </div>

          {summary.needsReview > 0 && filter !== 'needs_review' && (
            <div className={`justify-between ${ALERT_WARNING_CLS}`}>
              <span className="flex items-center gap-2 text-xs sm:text-sm">
                <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                يوجد {number(summary.needsReview)} منتج أُضيف بسرعة من نقطة البيع ويحتاج مراجعة واعتماد المدير.
              </span>
              <button
                type="button"
                onClick={() => setFilter('needs_review')}
                className="rounded-[var(--radius-control)] border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                عرض للمراجعة
              </button>
            </div>
          )}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[220px] flex-1">
              <GlowSearchInput
                ref={searchInputRef}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="ابحث بالاسم أو الباركود أو الموقع أو الفئة…"
              />
            </div>

            <select
              value={category}
              onChange={(e) => { setCategory(e.target.value); setPage(1); }}
              className={`${INPUT_AUTO_CLS} text-xs`}
              aria-label="تصفية حسب الفئة"
            >
              <option value="">كل الفئات</option>
              {meta.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>

            <select
              value={locationFilter}
              onChange={(e) => { setLocationFilter(e.target.value); setPage(1); }}
              className={`${INPUT_AUTO_CLS} text-xs`}
              aria-label="تصفية حسب الموقع"
            >
              <option value="">كل المواقع</option>
              {meta.locations.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>

            <select
              value={sort}
              onChange={(e) => { setSort(e.target.value); setPage(1); }}
              className={`${INPUT_AUTO_CLS} text-xs`}
              aria-label="ترتيب المنتجات"
            >
              <option value="newest">الأحدث</option>
              <option value="name">الاسم (أ-ي)</option>
              <option value="stock_asc">الأقل مخزوناً</option>
              <option value="stock_desc">الأكثر مخزوناً</option>
              <option value="price_asc">السعر: الأقل</option>
              <option value="price_desc">السعر: الأعلى</option>
            </select>

            <div className={SEGMENT_WRAP_CLS}>
              <button type="button" onClick={() => setView('grid')} className={segmentBtnCls(view === 'grid')} title="عرض شبكي">
                <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button type="button" onClick={() => setView('list')} className={segmentBtnCls(view === 'list')} title="عرض قائمة">
                <List className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <GlowButton onClick={() => setTab('add')}>
              <Plus className="h-4 w-4" strokeWidth={1.75} /> إضافة منتج
            </GlowButton>
            <button
              type="button"
              onClick={() => api.products.exportCsv().catch((e) => setError(e.message))}
              className={SECONDARY_BTN_CLS}
            >
              <Download className="h-4 w-4" strokeWidth={1.75} /> CSV
            </button>
          </div>

          {/* Filter Pills */}
          <div className={SEGMENT_WRAP_CLS}>
            {[
              { id: 'all', label: t('products.filters.all') },
              { id: 'low', label: t('products.filters.low') },
              { id: 'needs_review', label: `تحتاج مراجعة (${number(summary.needsReview || 0)})` },
              { id: 'bundles', label: t('products.filters.bundles') },
              { id: 'services', label: t('products.filters.services') },
              { id: 'frozen', label: `${t('products.filters.frozen')} (${number(summary.frozen || 0)})` },
            ].map((f) => (
              <button key={f.id} type="button" onClick={() => setFilter(f.id)} className={segmentBtnCls(filter === f.id)}>
                {f.label}
              </button>
            ))}
          </div>

          {/* Bulk actions bar */}
          {products.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-border bg-card px-4 py-2.5 text-xs">
              <button type="button" onClick={toggleSelectAllVisible} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                {products.length > 0 && products.every((p) => selectedIds.includes(p.id)) ? (
                  <CheckSquare className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Square className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                )}
                {selectedIds.length > 0 ? `تم تحديد ${number(selectedIds.length)} عنصر` : `تحديد الصفحة (${number(products.length)} من ${number(total)})`}
              </button>
              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => runBulkFreeze(true)} className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}>
                    <Snowflake className="h-3.5 w-3.5" /> تجميد
                  </button>
                  <button type="button" onClick={() => runBulkFreeze(false)} className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}>
                    <Flame className="h-3.5 w-3.5" /> فك التجميد
                  </button>
                  <button
                    type="button"
                    onClick={() => setLabelProducts(products.filter((p) => selectedIds.includes(p.id)))}
                    className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
                  >
                    <Barcode className="h-3.5 w-3.5" /> ملصقات ({number(selectedIds.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkDeleteConfirm(true)}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-3 py-1 text-xs font-semibold text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> حذف ({number(selectedIds.length)})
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

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className={`${CARD_CLS} h-64 animate-pulse bg-muted/50`} />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className={`${CARD_CLS} flex flex-col items-center justify-center border-dashed py-20 text-muted-foreground`}>
              <Package className="mb-2 h-8 w-8 text-muted-foreground" strokeWidth={1.75} />
              <p className="font-semibold text-foreground">لا توجد منتجات مطابقة</p>
              <p className="mt-1 text-sm">غيّر معايير البحث أو أضف منتجك الأول من تبويب «إضافة منتج».</p>
            </div>
          ) : view === 'grid' ? (
            <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${compact ? 'md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5' : 'lg:grid-cols-3 xl:grid-cols-4'}`}>
              {products.map((p) => (
                <div key={p.id} className={`group flex h-full flex-col overflow-hidden ${CARD_CLS} hover:border-primary/40 ${p.is_frozen ? 'opacity-65' : ''}`}>
                  <div className={`relative flex aspect-[4/3] w-full items-center justify-center border-b border-border bg-muted/50 ${compact ? 'max-h-32' : 'max-h-40'}`}>
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.name} loading="lazy" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    ) : (
                      <Package className="h-8 w-8 text-muted-foreground/50" strokeWidth={1.75} />
                    )}
                    <div className="absolute start-2.5 top-2.5 flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleSelect(p.id)}
                        aria-label="تحديد المنتج"
                        className="flex h-6 w-6 items-center justify-center rounded border border-border bg-card/90 text-primary"
                      >
                        {selectedIds.includes(p.id) ? <CheckSquare className="h-4 w-4" strokeWidth={1.75} /> : <Square className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />}
                      </button>
                      {p.needs_review && <span className={BADGE_WARNING_CLS}>مراجعة</span>}
                      {p.active_promo && <span className={BADGE_DANGER_CLS}>-{p.active_promo.discount_percent}%</span>}
                      {p.is_service && <Tag><InfinityIcon className="h-3.5 w-3.5" strokeWidth={1.75} /> خدمة</Tag>}
                      {p.is_bundle && <Tag><Layers className="h-3.5 w-3.5" strokeWidth={1.75} /> حزمة</Tag>}
                      {p.is_frozen && <Tag><Snowflake className="h-3.5 w-3.5" strokeWidth={1.75} /> مجمد</Tag>}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="line-clamp-2 font-semibold text-foreground" title={p.name}>{p.name}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {p.category && <span className="truncate">{p.category}</span>}
                      {p.location && (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <MapPin className="h-3 w-3" strokeWidth={1.75} /> {p.location}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="num-tabular text-lg font-bold text-primary">
                        {currency(p.effective_sell_price ?? p.sell_price)}
                      </span>
                      {p.active_promo && (
                        <span className="num-tabular text-xs text-muted-foreground line-through">{currency(p.sell_price)}</span>
                      )}
                      {Number(p.wholesale_price) > 0 && (
                        <span className={BADGE_PRIMARY_CLS}>جملة: {currency(p.wholesale_price)}</span>
                      )}
                    </div>

                    {Number(p.buy_price) > 0 && Number(p.sell_price) < Number(p.buy_price) && (
                      <p className="mt-1 text-xs font-semibold text-destructive">تحذير: السعر أقل من التكلفة</p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {p.is_service ? <Tag>خدمة</Tag> : <StockBadge qty={p.stock_quantity} minStock={p.min_stock > 0 ? p.min_stock : thresholdFallback} />}
                      {p.barcode && <Tag className="font-mono text-xs">{p.barcode}</Tag>}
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
                          onRemove={() => setConfirmDelete(p)}
                          onApprove={() => setApproveTarget(p)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className={`overflow-x-auto ${CARD_CLS}`}>
              <table className="w-full min-w-[920px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-start text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-semibold">المنتج</th>
                    <th className="px-4 py-3 font-semibold">الفئة / الموقع</th>
                    <th className="px-4 py-3 font-semibold">الباركود</th>
                    <th className="px-4 py-3 font-semibold">المخزون</th>
                    <th className="px-4 py-3 font-semibold">سعر البيع</th>
                    <th className="px-4 py-3 text-end font-semibold">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {products.map((p) => (
                    <tr key={p.id} className={`transition-colors hover:bg-transparent ${p.is_frozen ? 'opacity-55' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-border bg-muted/50">
                            {p.image_url ? (
                              <img src={p.image_url} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
                            ) : (
                              <Package className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground" title={p.name}>{p.name}</p>
                            <div className="mt-0.5 flex items-center gap-1">
                              {p.needs_review && <span className={BADGE_WARNING_CLS}>مراجعة</span>}
                              {p.active_promo && <span className={BADGE_DANGER_CLS}>-{p.active_promo.discount_percent}%</span>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {[p.category, p.location].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="num-tabular px-4 py-3 font-mono text-xs text-muted-foreground" dir="ltr">
                        {p.barcode || '—'}
                      </td>
                      <td className="px-4 py-3">
                        {p.is_service ? <Tag>خدمة</Tag> : <StockBadge qty={p.stock_quantity} minStock={p.min_stock > 0 ? p.min_stock : thresholdFallback} />}
                      </td>
                      <td className="px-4 py-3">
                        <span className="num-tabular font-semibold text-primary">{currency(p.effective_sell_price ?? p.sell_price)}</span>
                        {p.active_promo && <span className="num-tabular ms-1.5 text-xs text-muted-foreground line-through">{currency(p.sell_price)}</span>}
                      </td>
                      <td className="px-4 py-3">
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
                            onRemove={() => setConfirmDelete(p)}
                            onApprove={() => setApproveTarget(p)}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Server-side Pagination */}
          {totalPages > 1 && (
            <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs`}>
              <span className="num-tabular text-muted-foreground">
                عرض {number(products.length)} من أصل {number(total)} منتج — صفحة {number(page)} من {number(totalPages)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1 text-xs`}
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={1.75} /> السابق
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1 text-xs`}
                >
                  التالي <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {modal && (
        <ProductFormModal
          product={modal.id ? modal : null}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            refreshAll();
          }}
        />
      )}

      <ManagerConfirmModal
        open={!!approveTarget}
        title="اعتماد منتج مضاف من نقطة البيع"
        message={approveTarget ? `اعتماد المنتج "${approveTarget.name}" وإزالة علامة «يحتاج مراجعة»؟` : ''}
        confirmLabel="اعتماد المنتج"
        onCancel={() => setApproveTarget(null)}
        onConfirm={handleApproveProduct}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        danger
        title="حذف المنتج نهائياً"
        message={confirmDelete ? `هل تريد حذف "${confirmDelete.name}" نهائياً؟ سيتم الاحتفاظ بسجل الفواتير التاريخية.` : ''}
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
            refreshAll();
          }}
        />
      )}

      {ledgerTarget && <StockLedgerDrawer product={ledgerTarget} onClose={() => setLedgerTarget(null)} />}
      {labelProducts && <BarcodePrintModal products={labelProducts} onClose={() => setLabelProducts(null)} />}
    </div>
  );
}
