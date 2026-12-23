import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Loader2,
  Pause,
  Play,
  Plus,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { api } from '../../lib/api';
import { currency, number } from '../../lib/format';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_SUCCESS_CLS,
  BADGE_WARNING_CLS,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../../lib/ui';
import GlowButton from '../GlowButton';
import GlowSearchInput from '../GlowSearchInput';
import StockAdjustModal from '../StockAdjustModal';
import ManagerConfirmModal from './ManagerConfirmModal';

function AlertsSubView({ onAdjusted }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [adjustTarget, setAdjustTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.inventory.alerts());
    } catch (err) {
      setError(err.message || 'تعذر تحميل التنبيهات');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <div className={`${CARD_CLS} py-16 text-center text-sm text-muted-foreground`}>جارٍ فحص مستويات المخزون…</div>;
  }
  if (error) return <div className={ALERT_ERROR_CLS}>{error}</div>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs text-muted-foreground">إجمالي التنبيهات</p>
          <p className="num-tabular mt-1 text-2xl font-bold text-foreground">{number(data?.totalAlerts || 0)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs text-destructive">نافد من المخزون</p>
          <p className="num-tabular mt-1 text-2xl font-bold text-destructive">{number(data?.outCount || 0)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs text-warning">مخزون منخفض</p>
          <p className="num-tabular mt-1 text-2xl font-bold text-warning">{number(data?.lowCount || 0)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs text-muted-foreground">تكلفة إعادة التزويد التقديرية</p>
          <p className="num-tabular mt-1 text-xl font-bold text-primary">{currency(data?.totalRestockCost || 0)}</p>
        </div>
      </div>

      {!data?.items?.length ? (
        <div className={`${CARD_CLS} flex flex-col items-center justify-center py-16 text-center`}>
          <CheckCircle2 className="mb-2 h-8 w-8 text-success" strokeWidth={1.75} />
          <p className="font-semibold text-foreground">جميع المنتجات فوق الحد الأدنى</p>
          <p className="mt-1 text-xs text-muted-foreground">لا توجد تنبيهات مخزون حالياً.</p>
        </div>
      ) : (
        <div className={`${CARD_CLS} overflow-x-auto`}>
          <table className="w-full min-w-[760px] text-start text-sm">
            <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">المنتج</th>
                <th className="px-4 py-3 font-semibold">الموقع</th>
                <th className="px-4 py-3 font-semibold">المورد</th>
                <th className="px-4 py-3 font-semibold">الحالي / الحد</th>
                <th className="px-4 py-3 font-semibold">النقص</th>
                <th className="px-4 py-3 font-semibold">الحالة</th>
                <th className="px-4 py-3 text-end font-semibold">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map((p) => (
                <tr key={p.id} className="hover:bg-muted/35">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">{p.name}</p>
                    <p className="num-tabular font-mono text-xs text-muted-foreground" dir="ltr">{p.barcode || p.sku || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{p.location || '—'}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{p.supplier_name || '—'}</td>
                  <td className="num-tabular px-4 py-3 text-xs">
                    <strong className="text-foreground">{number(p.stock_quantity)}</strong> / {number(p.effective_min_stock)} {p.unit}
                  </td>
                  <td className="num-tabular px-4 py-3 font-semibold text-destructive">{number(p.shortage)}</td>
                  <td className="px-4 py-3">
                    {p.status === 'out' ? (
                      <span className={BADGE_DANGER_CLS}>نافد</span>
                    ) : (
                      <span className={BADGE_WARNING_CLS}>منخفض</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <button
                      type="button"
                      onClick={() => setAdjustTarget(p)}
                      className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} /> تزويد / تعديل
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adjustTarget && (
        <StockAdjustModal
          product={adjustTarget}
          onClose={() => setAdjustTarget(null)}
          onSaved={() => {
            setAdjustTarget(null);
            load();
            onAdjusted?.();
          }}
        />
      )}
    </div>
  );
}

function StockCountSubView({ onApplied }) {
  const [counts, setCounts] = useState([]);
  const [meta, setMeta] = useState({ categories: [], locations: [] });
  const [activeId, setActiveId] = useState('');
  const [detail, setDetail] = useState(null);
  const [scopeType, setScopeType] = useState('all');
  const [scopeValue, setScopeValue] = useState('');
  const [title, setTitle] = useState('');
  const [scanCode, setScanCode] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmApplyOpen, setConfirmApplyOpen] = useState(false);
  const scanRef = useRef(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const [list, m] = await Promise.all([api.inventory.counts(), api.products.meta()]);
      setCounts(list || []);
      setMeta({ categories: m.categories || [], locations: m.locations || [] });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    try {
      const res = await api.inventory.getCount(id, { filter, search, pageSize: 100 });
      setDetail(res);
    } catch (err) {
      setError(err.message);
    }
  }, [filter, search]);

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => {
    if (activeId) loadDetail(activeId);
  }, [activeId, loadDetail]);

  const startCount = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const created = await api.inventory.createCount({
        title: title.trim(),
        scope_type: scopeType,
        scope_value: scopeValue,
      });
      setTitle('');
      setScopeValue('');
      await loadList();
      setActiveId(created.id);
      requestAnimationFrame(() => scanRef.current?.focus());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleScan = async (e) => {
    e.preventDefault();
    if (!scanCode.trim() || !activeId) return;
    setError('');
    setNotice('');
    try {
      const res = await api.inventory.scanCountItem(activeId, { barcode: scanCode.trim(), mode: 'increment', delta: 1 });
      setScanCode('');
      setNotice(`تم عد "${res.item.product_name}" → ${number(res.item.counted_qty)} ${res.item.unit}`);
      await loadDetail(activeId);
      requestAnimationFrame(() => scanRef.current?.focus());
    } catch (err) {
      setError(err.message);
      setScanCode('');
      requestAnimationFrame(() => scanRef.current?.focus());
    }
  };

  const updateItemCounted = async (productId, val) => {
    if (!activeId || val === '') return;
    setError('');
    try {
      await api.inventory.scanCountItem(activeId, {
        product_id: productId,
        counted_qty: Math.max(0, Math.round(Number(val) || 0)),
        mode: 'set',
      });
      await loadDetail(activeId);
    } catch (err) {
      setError(err.message);
    }
  };

  const togglePause = async () => {
    if (!detail?.count) return;
    setError('');
    try {
      if (detail.count.status === 'paused') {
        await api.inventory.resumeCount(detail.count.id);
        setNotice('تم استئناف جلسة الجرد.');
      } else {
        await api.inventory.pauseCount(detail.count.id);
        setNotice('تم إيقاف جلسة الجرد مؤقتاً — يمكنك استئنافها لاحقاً.');
      }
      await loadDetail(detail.count.id);
      await loadList();
    } catch (err) {
      setError(err.message);
    }
  };

  const confirmApply = async (creds) => {
    const res = await api.inventory.applyCount(detail.count.id, creds);
    setConfirmApplyOpen(false);
    setNotice(`تم اعتماد الجرد بنجاح وتحديث ${number(res.adjustedProducts)} منتج (قيمة الفروقات: ${currency(res.totalDiffValue)}).`);
    await loadDetail(detail.count.id);
    await loadList();
    onApplied?.();
  };

  const cancelCount = async () => {
    if (!detail?.count) return;
    try {
      await api.inventory.cancelCount(detail.count.id);
      await loadDetail(detail.count.id);
      await loadList();
    } catch (err) {
      setError(err.message);
    }
  };

  const statusBadge = (status) => {
    if (status === 'applied') return <span className={BADGE_SUCCESS_CLS}>معتمد</span>;
    if (status === 'paused') return <span className={BADGE_WARNING_CLS}>متوقف مؤقتاً</span>;
    if (status === 'cancelled') return <span className={BADGE_NEUTRAL_CLS}>ملغى</span>;
    return <span className={BADGE_DANGER_CLS}>قيد الجرد</span>;
  };

  return (
    <div className="space-y-5">
      {error && <div className={ALERT_ERROR_CLS}><AlertTriangle className="h-4 w-4 shrink-0" /><span>{error}</span></div>}
      {notice && <div className={ALERT_SUCCESS_CLS}><CheckCircle2 className="h-4 w-4 shrink-0" /><span>{notice}</span></div>}

      {!activeId ? (
        <div className="space-y-5">
          <form onSubmit={startCount} className={`${CARD_CLS} space-y-4 p-5`}>
            <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
              <ClipboardCheck className="h-5 w-5 text-primary" strokeWidth={1.75} />
              بدء جلسة جرد جديدة
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className={LABEL_CLS}>نطاق الجرد</label>
                <select value={scopeType} onChange={(e) => { setScopeType(e.target.value); setScopeValue(''); }} className={INPUT_CLS}>
                  <option value="all">جرد شامل لكل المخزون</option>
                  <option value="category">حسب الفئة</option>
                  <option value="location">حسب الموقع / الرف</option>
                </select>
              </div>
              {scopeType === 'category' && (
                <div>
                  <label className={LABEL_CLS}>اختر الفئة</label>
                  <select required value={scopeValue} onChange={(e) => setScopeValue(e.target.value)} className={INPUT_CLS}>
                    <option value="">اختر…</option>
                    {meta.categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              )}
              {scopeType === 'location' && (
                <div>
                  <label className={LABEL_CLS}>اختر الموقع</label>
                  <select required value={scopeValue} onChange={(e) => setScopeValue(e.target.value)} className={INPUT_CLS}>
                    <option value="">اختر…</option>
                    {meta.locations.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className={LABEL_CLS}>عنوان الجلسة (اختياري)</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="جرد نهاية الشهر" className={INPUT_CLS} />
              </div>
              <div className="flex items-end">
                <GlowButton type="submit" disabled={busy} className="w-full">
                  <Plus className="h-4 w-4" strokeWidth={1.75} /> بدء الجرد
                </GlowButton>
              </div>
            </div>
          </form>

          <div className={`${CARD_CLS} overflow-hidden`}>
            <div className="border-b border-border px-5 py-3">
              <h4 className="text-sm font-bold text-foreground">جلسات الجرد السابقة والجارية</h4>
            </div>
            {loading ? (
              <p className="py-10 text-center text-sm text-muted-foreground">جارٍ التحميل…</p>
            ) : counts.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">لا توجد جلسات جرد بعد. ابدأ جلسة جديدة أعلاه.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-start text-sm">
                  <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-semibold">العنوان</th>
                      <th className="px-4 py-3 font-semibold">النطاق</th>
                      <th className="px-4 py-3 font-semibold">التقدم</th>
                      <th className="px-4 py-3 font-semibold">الفروقات</th>
                      <th className="px-4 py-3 font-semibold">الحالة</th>
                      <th className="px-4 py-3 text-end font-semibold">فتح</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {counts.map((c) => (
                      <tr key={c.id} className="hover:bg-muted/35">
                        <td className="px-4 py-3 font-semibold text-foreground">{c.title}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {c.scope_type === 'all' ? 'شامل' : `${c.scope_type === 'category' ? 'فئة' : 'موقع'}: ${c.scope_value}`}
                        </td>
                        <td className="num-tabular px-4 py-3 text-xs">{number(c.counted_items)} / {number(c.total_items)}</td>
                        <td className={`num-tabular px-4 py-3 text-xs font-semibold ${c.diff_value < 0 ? 'text-destructive' : c.diff_value > 0 ? 'text-success' : 'text-muted-foreground'}`}>
                          {currency(c.diff_value)} ({number(c.diff_items)} صنف)
                        </td>
                        <td className="px-4 py-3">{statusBadge(c.status)}</td>
                        <td className="px-4 py-3 text-end">
                          <button type="button" onClick={() => setActiveId(c.id)} className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}>
                            {c.status === 'paused' ? 'استئناف' : 'فتح'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3 p-4`}>
            <div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => { setActiveId(''); setDetail(null); }} className="text-xs font-semibold text-primary hover:underline">
                  ← العودة للقائمة
                </button>
                {detail?.count && statusBadge(detail.count.status)}
              </div>
              <h3 className="mt-1 text-base font-bold text-foreground">{detail?.count?.title || 'جلسة الجرد'}</h3>
            </div>
            {detail?.count && ['in_progress', 'paused'].includes(detail.count.status) && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={togglePause} className={SECONDARY_BTN_CLS}>
                  {detail.count.status === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  {detail.count.status === 'paused' ? 'استئناف الجرد' : 'إيقاف مؤقت'}
                </button>
                <button type="button" onClick={cancelCount} className={`${SECONDARY_BTN_CLS} text-destructive`}>
                  <XCircle className="h-4 w-4" /> إلغاء
                </button>
                <GlowButton onClick={() => setConfirmApplyOpen(true)} disabled={!detail?.stats?.countedItems}>
                  <ShieldCheck className="h-4 w-4" /> اعتماد وتطبيق الفروقات
                </GlowButton>
              </div>
            )}
          </div>

          {detail?.stats && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className={`${CARD_CLS} p-3.5`}>
                <p className="text-xs text-muted-foreground">التقدم</p>
                <p className="num-tabular text-lg font-bold">{number(detail.stats.countedItems)} / {number(detail.stats.totalItems)}</p>
              </div>
              <div className={`${CARD_CLS} p-3.5`}>
                <p className="text-xs text-muted-foreground">أصناف بها فرق</p>
                <p className="num-tabular text-lg font-bold text-warning">{number(detail.stats.diffItems)}</p>
              </div>
              <div className={`${CARD_CLS} p-3.5`}>
                <p className="text-xs text-destructive">قيمة العجز</p>
                <p className="num-tabular text-lg font-bold text-destructive">{currency(detail.stats.shortageValue)}</p>
              </div>
              <div className={`${CARD_CLS} p-3.5`}>
                <p className="text-xs text-success">قيمة الفائض</p>
                <p className="num-tabular text-lg font-bold text-success">{currency(detail.stats.surplusValue)}</p>
              </div>
            </div>
          )}

          {detail?.count?.status === 'in_progress' && (
            <form onSubmit={handleScan} className={`${CARD_CLS} flex flex-wrap items-center gap-3 p-4`}>
              <Barcode className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} />
              <input
                ref={scanRef}
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                placeholder="امسح الباركود لزيادة العد +1 مباشرة…"
                className={`${INPUT_CLS} min-w-[220px] flex-1 font-mono placeholder:font-sans placeholder:tracking-normal`}
                dir="auto"
                autoFocus
              />
              <GlowButton type="submit">تسجيل مسح</GlowButton>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[200px] flex-1">
              <GlowSearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث داخل الجرد…" />
            </div>
            <div className={SEGMENT_WRAP_CLS}>
              {[
                { id: 'all', label: 'الكل' },
                { id: 'diff', label: 'الفروقات فقط' },
                { id: 'counted', label: 'المعدودة' },
                { id: 'pending', label: 'غير المعدودة' },
              ].map((f) => (
                <button key={f.id} type="button" onClick={() => setFilter(f.id)} className={segmentBtnCls(filter === f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className={`${CARD_CLS} overflow-x-auto`}>
            <table className="w-full min-w-[760px] text-start text-sm">
              <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">المنتج</th>
                  <th className="px-4 py-3 font-semibold">الموقع</th>
                  <th className="px-4 py-3 font-semibold">المتوقع</th>
                  <th className="px-4 py-3 font-semibold">المحسوب فعلياً</th>
                  <th className="px-4 py-3 font-semibold">الفرق</th>
                  <th className="px-4 py-3 font-semibold">قيمة الفرق</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(detail?.items || []).map((it) => {
                  const isEditable = detail?.count?.status === 'in_progress';
                  return (
                    <tr key={it.id} className={it.counted_qty !== null && it.diff_qty !== 0 ? 'bg-[var(--warning-soft)]/35' : ''}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-foreground">{it.product_name}</p>
                        <p className="num-tabular font-mono text-xs text-muted-foreground" dir="ltr">{it.barcode || '—'}</p>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{it.location || '—'}</td>
                      <td className="num-tabular px-4 py-2.5 font-semibold">{number(it.expected_qty)} {it.unit}</td>
                      <td className="px-4 py-2.5">
                        {isEditable ? (
                          <input
                            type="number"
                            min="0"
                            step="1"
                            defaultValue={it.counted_qty ?? ''}
                            key={`${it.id}-${it.counted_qty}`}
                            placeholder="—"
                            onBlur={(e) => {
                              if (e.target.value !== '' && Number(e.target.value) !== it.counted_qty) {
                                updateItemCounted(it.product_id, e.target.value);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                updateItemCounted(it.product_id, e.currentTarget.value);
                              }
                            }}
                            className={`${INPUT_CLS} num-tabular min-h-9 w-24 py-1 text-center text-xs`}
                          />
                        ) : (
                          <span className="num-tabular font-semibold">{it.counted_qty ?? '—'}</span>
                        )}
                      </td>
                      <td className={`num-tabular px-4 py-2.5 font-bold ${it.diff_qty < 0 ? 'text-destructive' : it.diff_qty > 0 ? 'text-success' : 'text-muted-foreground'}`}>
                        {it.counted_qty === null ? '—' : it.diff_qty > 0 ? `+${number(it.diff_qty)}` : number(it.diff_qty)}
                      </td>
                      <td className={`num-tabular px-4 py-2.5 text-xs font-semibold ${it.diff_value < 0 ? 'text-destructive' : it.diff_value > 0 ? 'text-success' : 'text-muted-foreground'}`}>
                        {it.counted_qty === null ? '—' : currency(it.diff_value)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ManagerConfirmModal
        open={confirmApplyOpen}
        title="اعتماد الجرد وتعديل المخزون"
        message={`سيتم تحديث أرصدة المخزون الفعلية حسب الكميات المحسوبة (${number(detail?.stats?.countedItems || 0)} صنف، صافي الفروقات: ${currency(detail?.stats?.diffValue || 0)}) وتسجيل حركات مخزون موثقة باسم المدير.`}
        confirmLabel="اعتماد وتطبيق"
        onCancel={() => setConfirmApplyOpen(false)}
        onConfirm={confirmApply}
      />
    </div>
  );
}

function StockReportSubView() {
  const [scope, setScope] = useState('all');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyPdf, setBusyPdf] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    api.inventory
      .report(scope)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [scope]);

  const exportPdf = async () => {
    setBusyPdf(true);
    setError('');
    try {
      await api.print.downloadPdf(api.print.stockReportPdfUrl(scope, true), `stock-report-${scope}.pdf`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          {[
            { id: 'all', label: 'تقرير المخزون الكامل' },
            { id: 'low', label: 'الناقصة والمنخفضة' },
            { id: 'out', label: 'النافدة فقط' },
          ].map((s) => (
            <button key={s.id} type="button" onClick={() => setScope(s.id)} className={segmentBtnCls(scope === s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => api.inventory.exportReportCsv(scope).catch((err) => setError(err.message))}
            className={SECONDARY_BTN_CLS}
          >
            <Download className="h-4 w-4" strokeWidth={1.75} /> تصدير CSV (Excel عربي)
          </button>
          <GlowButton onClick={exportPdf} disabled={busyPdf}>
            {busyPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" strokeWidth={1.75} />}
            تقرير PDF للطباعة
          </GlowButton>
        </div>
      </div>

      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

      {loading ? (
        <div className={`${CARD_CLS} py-16 text-center text-sm text-muted-foreground`}>جارٍ توليد التقرير…</div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-muted-foreground">الأصناف / الوحدات</p>
              <p className="num-tabular mt-1 text-xl font-bold">{number(data.summary.totalProducts)} / {number(data.summary.totalUnits)}</p>
            </div>
            <div className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-muted-foreground">قيمة المخزون (التكلفة)</p>
              <p className="num-tabular mt-1 text-xl font-bold text-foreground">{currency(data.summary.totalCostValue)}</p>
            </div>
            <div className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-muted-foreground">قيمة المخزون (سعر البيع)</p>
              <p className="num-tabular mt-1 text-xl font-bold text-primary">{currency(data.summary.totalRetailValue)}</p>
            </div>
            <div className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-success">الربح المتوقع</p>
              <p className="num-tabular mt-1 text-xl font-bold text-success">{currency(data.summary.potentialProfit)}</p>
            </div>
          </div>

          <div className={`${CARD_CLS} overflow-x-auto`}>
            <table className="w-full min-w-[780px] text-start text-xs">
              <thead className="border-b border-border bg-muted/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">المنتج</th>
                  <th className="px-4 py-3 font-semibold">الفئة / الموقع</th>
                  <th className="px-4 py-3 font-semibold">الكمية</th>
                  <th className="px-4 py-3 font-semibold">الشراء</th>
                  <th className="px-4 py-3 font-semibold">البيع الفعلي</th>
                  <th className="px-4 py-3 font-semibold">القيمة (تكلفة)</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.slice(0, 200).map((it) => (
                  <tr key={it.id} className="hover:bg-muted/35">
                    <td className="px-4 py-2.5 font-semibold text-foreground">{it.name}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{[it.category, it.location].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="num-tabular px-4 py-2.5 font-bold">{number(it.stock_quantity)} {it.unit}</td>
                    <td className="num-tabular px-4 py-2.5">{currency(it.buy_price)}</td>
                    <td className="num-tabular px-4 py-2.5 text-primary">{currency(it.effective_sell_price)}</td>
                    <td className="num-tabular px-4 py-2.5 font-semibold">{currency(it.cost_value)}</td>
                    <td className="px-4 py-2.5">
                      {it.status === 'out' ? <span className={BADGE_DANGER_CLS}>نافد</span> : it.status === 'low' ? <span className={BADGE_WARNING_CLS}>منخفض</span> : <span className={BADGE_SUCCESS_CLS}>متوفر</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.items.length > 200 && (
              <p className="border-t border-border bg-muted/40 px-4 py-2.5 text-center text-xs text-muted-foreground">
                يعرض أول 200 صنف للمعاينة — صدّر PDF أو CSV لتحميل القائمة الكاملة ({number(data.items.length)} صنف).
              </p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function StockTab({ onChanged }) {
  const [sub, setSub] = useState('alerts'); // alerts | count | report

  return (
    <div className="space-y-5">
      <div className={SEGMENT_WRAP_CLS}>
        <button type="button" onClick={() => setSub('alerts')} className={segmentBtnCls(sub === 'alerts')}>
          <AlertTriangle className="h-4 w-4" strokeWidth={1.75} /> تنبيهات المخزون
        </button>
        <button type="button" onClick={() => setSub('count')} className={segmentBtnCls(sub === 'count')}>
          <ClipboardCheck className="h-4 w-4" strokeWidth={1.75} /> الجرد (Inventory Count)
        </button>
        <button type="button" onClick={() => setSub('report')} className={segmentBtnCls(sub === 'report')}>
          <FileText className="h-4 w-4" strokeWidth={1.75} /> تقرير المخزون
        </button>
      </div>

      {sub === 'alerts' && <AlertsSubView onAdjusted={onChanged} />}
      {sub === 'count' && <StockCountSubView onApplied={onChanged} />}
      {sub === 'report' && <StockReportSubView />}
    </div>
  );
}
