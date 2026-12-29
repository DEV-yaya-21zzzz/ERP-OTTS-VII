import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  LayoutGrid,
  Loader2,
  Palette,
  Pencil,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import {
  buildSampleDocument,
  DOC_TYPE_LABELS,
  TEMPLATE_CATEGORY_META,
} from '../../lib/invoiceTemplateMeta';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  CARD_CLS,
  INPUT_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../../lib/ui';
import ConfirmDialog from '../ConfirmDialog';
import InvoiceTemplateRenderer from '../invoices/InvoiceTemplateRenderer';
import TemplateCustomizerModal from './TemplateCustomizerModal';

function TemplateCardPreview({ template, sampleInvoice }) {
  const isThermal = template.category === 'thermal';
  const doc = sampleInvoice || buildSampleDocument(template.category);
  const paperW = isThermal ? 302 : 760;
  const scale = isThermal ? 0.56 : 0.34;

  return (
    <div className="relative h-60 w-full overflow-hidden border-b border-border bg-muted/60">
      <div
        className="pointer-events-none absolute top-3 left-1/2 shrink-0 origin-top overflow-hidden rounded border border-border/80 bg-white shadow-sm"
        style={{
          width: `${paperW}px`,
          transform: `translateX(-50%) scale(${scale})`,
        }}
      >
        <InvoiceTemplateRenderer
          invoice={doc}
          items={doc.items || []}
          template={template}
          size={isThermal ? 'thermal_80' : 'a4'}
          marginsPx={isThermal ? { top: 10, right: 10, bottom: 10, left: 10 } : { top: 20, right: 20, bottom: 20, left: 20 }}
        />
      </div>
    </div>
  );
}

export default function InvoiceTemplatesPanel() {
  const { refreshFromServer } = useSettings();
  const [data, setData] = useState({ presets: [], custom: [], defaults: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [selectedSampleId, setSelectedSampleId] = useState('');
  const [sampleInvoice, setSampleInvoice] = useState(null);
  const [defaultMenuId, setDefaultMenuId] = useState('');
  const [previewTarget, setPreviewTarget] = useState(null);
  const [customizer, setCustomizer] = useState(null); // { template, editMode }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.invoiceTemplates.list();
      setData(res);
    } catch (err) {
      setError(err.message || 'تعذر تحميل قوالب الفواتير');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
    api.invoices.list({ limit: 15, doc_type: 'sale' }).then((rows) => setRecentInvoices(rows || [])).catch(() => {});
  }, [loadTemplates]);

  useEffect(() => {
    if (!selectedSampleId) {
      setSampleInvoice(null);
      return;
    }
    api.invoices.get(selectedSampleId).then(setSampleInvoice).catch(() => setSampleInvoice(null));
  }, [selectedSampleId]);

  const allTemplates = useMemo(() => [...(data.custom || []), ...(data.presets || [])], [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTemplates.filter((tpl) => {
      if (category !== 'all' && tpl.category !== category) return false;
      if (!q) return true;
      return (
        (tpl.nameAr || tpl.name || '').toLowerCase().includes(q) ||
        (tpl.nameFr || '').toLowerCase().includes(q) ||
        (tpl.descriptionAr || '').toLowerCase().includes(q)
      );
    });
  }, [allTemplates, category, query]);

  const assignedTypesFor = useCallback(
    (tplId) =>
      Object.entries(data.defaults || {})
        .filter(([, id]) => id === tplId)
        .map(([key]) => key),
    [data.defaults]
  );

  const assignDefault = async (docTypeKey, tplId) => {
    setBusyId(tplId);
    setError('');
    try {
      const res = await api.invoiceTemplates.setDefaults({ [docTypeKey]: tplId });
      setData((prev) => ({ ...prev, defaults: res.defaults }));
      await refreshFromServer();
      setDefaultMenuId('');
      showToast(`تم اعتماد القالب افتراضياً لـ ${DOC_TYPE_LABELS[docTypeKey]}`);
    } catch (err) {
      setError(err.message || 'تعذر تعيين القالب الافتراضي');
    } finally {
      setBusyId('');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError('');
    try {
      const res = await api.invoiceTemplates.remove(deleteTarget.id);
      setDeleteTarget(null);
      setData((prev) => ({
        ...prev,
        custom: prev.custom.filter((c) => c.id !== deleteTarget.id),
        defaults: res.defaults || prev.defaults,
      }));
      await refreshFromServer();
      showToast('تم حذف القالب المخصص');
    } catch (err) {
      setError(err.message || 'تعذر حذف القالب');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-accent text-primary">
            <LayoutGrid className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              معرض قوالب الفواتير ({data.presets.length} جاهز · {data.custom.length} مخصص)
            </h2>
            <p className="text-xs text-muted-foreground">
              اختر قالباً افتراضياً لكل نوع وثيقة، أو انسخ أي قالب لتخصيص الألوان والأعمدة والتذييل
            </p>
          </div>
        </div>
        <button type="button" onClick={loadTemplates} className={SECONDARY_BTN_CLS}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} /> تحديث
        </button>
      </div>

      {/* Active Defaults Summary Strip */}
      <div className={`${CARD_CLS} grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3`}>
        {Object.entries(DOC_TYPE_LABELS).map(([key, label]) => {
          const activeId = data.defaults?.[key];
          const tpl = allTemplates.find((t) => t.id === activeId);
          return (
            <div key={key} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="text-muted-foreground">{label}</p>
                <p className="truncate font-semibold text-foreground">{tpl?.nameAr || tpl?.name || activeId || '—'}</p>
              </div>
              <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-border" style={{ backgroundColor: tpl?.config?.primaryColor || '#0066cc' }} />
            </div>
          );
        })}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          {TEMPLATE_CATEGORY_META.map((c) => (
            <button key={c.id} type="button" onClick={() => setCategory(c.id)} className={segmentBtnCls(category === c.id)}>
              {c.label}
            </button>
          ))}
        </div>

        <div className="relative ms-auto min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث باسم القالب…"
            className={`${INPUT_CLS} ps-9`}
          />
        </div>

        <select
          value={selectedSampleId}
          onChange={(e) => setSelectedSampleId(e.target.value)}
          className={`${INPUT_CLS} w-auto max-w-[220px]`}
          aria-label="معاينة على فاتورة حقيقية"
        >
          <option value="">معاينة ببيانات نموذجية</option>
          {recentInvoices.map((inv) => (
            <option key={inv.id} value={inv.id}>
              {inv.display_name || inv.invoice_number}
            </option>
          ))}
        </select>
      </div>

      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
      {toast && (
        <div className={ALERT_SUCCESS_CLS}>
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{toast}</span>
        </div>
      )}

      {loading && allTemplates.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" strokeWidth={1.75} />
        </div>
      ) : filtered.length === 0 ? (
        <div className={`${CARD_CLS} px-6 py-12 text-center text-sm text-muted-foreground`}>
          لا توجد قوالب مطابقة للبحث أو التصنيف المحدد
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((tpl) => {
            const assigned = assignedTypesFor(tpl.id);
            const menuOpen = defaultMenuId === tpl.id;
            return (
              <div key={tpl.id} className={`${CARD_CLS} flex flex-col overflow-hidden`}>
                <TemplateCardPreview template={tpl} sampleInvoice={sampleInvoice} />

                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-foreground">{tpl.nameAr || tpl.name}</h3>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {tpl.descriptionAr}
                      </p>
                    </div>
                    <span
                      className="mt-1 h-4 w-4 shrink-0 rounded-full border border-border"
                      style={{ backgroundColor: tpl.config?.primaryColor || '#0066cc' }}
                      title={tpl.config?.primaryColor}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={tpl.is_builtin ? BADGE_NEUTRAL_CLS : BADGE_PRIMARY_CLS}>
                      {tpl.is_builtin ? 'قالب جاهز' : 'مخصص'}
                    </span>
                    <span className={BADGE_NEUTRAL_CLS}>
                      {tpl.category === 'thermal' ? '80/58mm' : tpl.config?.defaultPaper?.toUpperCase() || 'A4'}
                    </span>
                    {assigned.map((key) => (
                      <span key={key} className="inline-flex items-center gap-1 rounded-full border border-[var(--success-border)] bg-[var(--success-soft)] px-2 py-0.5 text-[11px] font-semibold text-success">
                        <Star className="h-3 w-3" strokeWidth={1.75} />
                        {key === 'daily' ? 'يومي' : key === 'pos' ? 'POS' : key === 'devis' ? 'دوفيز' : key === 'wholesale_prep' ? 'تجهيز' : key === 'wholesale_client' ? 'جملة' : 'زبون'}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <div className="relative flex-1">
                      <button
                        type="button"
                        disabled={busyId === tpl.id}
                        onClick={() => setDefaultMenuId(menuOpen ? '' : tpl.id)}
                        className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-transform hover:opacity-95 active:scale-[0.97]"
                      >
                        <Star className="h-3.5 w-3.5" strokeWidth={1.75} /> تعيين افتراضي
                      </button>
                      {menuOpen && (
                        <div className="absolute bottom-full start-0 z-30 mb-1.5 w-60 rounded-xl border border-border bg-popover p-1.5 shadow-lg">
                          <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-muted-foreground">
                            <span>اعتماد كافتراضي لـ:</span>
                            <button type="button" onClick={() => setDefaultMenuId('')} aria-label="إغلاق">
                              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                          {Object.entries(DOC_TYPE_LABELS).map(([k, lbl]) => {
                            const isSet = data.defaults?.[k] === tpl.id;
                            return (
                              <button
                                key={k}
                                type="button"
                                onClick={() => assignDefault(k, tpl.id)}
                                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-start text-xs text-foreground hover:bg-muted"
                              >
                                <span>{lbl}</span>
                                {isSet && <Check className="h-3.5 w-3.5 text-success" strokeWidth={1.75} />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewTarget(tpl)}
                      aria-label="معاينة القالب"
                      title="معاينة كبيرة"
                      className={`${SECONDARY_BTN_CLS} min-h-9 px-2.5 py-1.5`}
                    >
                      <Eye className="h-4 w-4" strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setCustomizer({ template: tpl, editMode: false })}
                      aria-label="نسخ وتخصيص"
                      title="نسخ وتخصيص"
                      className={`${SECONDARY_BTN_CLS} min-h-9 px-2.5 py-1.5`}
                    >
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                    </button>

                    {!tpl.is_builtin && (
                      <>
                        <button
                          type="button"
                          onClick={() => setCustomizer({ template: tpl, editMode: true })}
                          aria-label="تعديل القالب المخصص"
                          title="تعديل"
                          className={`${SECONDARY_BTN_CLS} min-h-9 px-2.5 py-1.5`}
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(tpl)}
                          aria-label="حذف القالب المخصص"
                          title="حذف"
                          className="inline-flex min-h-9 items-center justify-center rounded-full border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-2.5 py-1.5 text-destructive hover:opacity-90"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Preview Modal */}
      {previewTarget && (
        <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => setPreviewTarget(null)}>
          <div onClick={(e) => e.stopPropagation()} className={`flex max-h-[92vh] w-full max-w-4xl flex-col ${MODAL_PANEL_CLS}`}>
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-primary" strokeWidth={1.75} />
                <h3 className="text-sm font-bold text-foreground">{previewTarget.nameAr || previewTarget.name}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const tpl = previewTarget;
                    setPreviewTarget(null);
                    setCustomizer({ template: tpl, editMode: false });
                  }}
                  className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
                >
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.75} /> نسخ وتخصيص
                </button>
                <button type="button" onClick={() => setPreviewTarget(null)} aria-label="إغلاق" className="rounded-full p-1.5 text-muted-foreground hover:bg-muted">
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
            <div className="flex flex-1 items-start justify-center overflow-y-auto bg-muted/60 p-6">
              <div
                className="overflow-hidden rounded-lg border border-border bg-white shadow-md"
                style={{ width: previewTarget.category === 'thermal' ? '302px' : '100%', maxWidth: previewTarget.category === 'thermal' ? '302px' : '700px' }}
              >
                <InvoiceTemplateRenderer
                  invoice={sampleInvoice || buildSampleDocument(previewTarget.category)}
                  items={(sampleInvoice || buildSampleDocument(previewTarget.category)).items || []}
                  template={previewTarget}
                  size={previewTarget.category === 'thermal' ? 'thermal_80' : 'a4'}
                  marginsPx={previewTarget.category === 'thermal' ? { top: 12, right: 12, bottom: 12, left: 12 } : { top: 28, right: 28, bottom: 28, left: 28 }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {customizer && (
        <TemplateCustomizerModal
          sourceTemplate={customizer.template}
          editMode={customizer.editMode}
          sampleInvoice={sampleInvoice}
          onClose={() => setCustomizer(null)}
          onSaved={async () => {
            setCustomizer(null);
            await loadTemplates();
            showToast('تم حفظ القالب المخصص بنجاح');
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="حذف القالب المخصص"
        message={`هل تريد حذف القالب "${deleteTarget?.name || ''}"؟ ستعود أي أنواع افتراضية مرتبطة به تلقائياً إلى القالب الأساسي.`}
        confirmLabel="حذف القالب"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
