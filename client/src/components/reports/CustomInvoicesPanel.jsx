import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  CheckSquare,
  Copy,
  FilePlus2,
  FileSpreadsheet,
  Loader2,
  PackageCheck,
  Pencil,
  Printer,
  Search,
  ShoppingCart,
  Square,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { currency, number } from '../../lib/format';
import { PAYMENT_LABELS } from '../../lib/fiscal';
import { DOC_STATUS_META } from '../../lib/invoiceTemplateMeta';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  ALERT_WARNING_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  INPUT_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../../lib/ui';
import ConfirmDialog from '../ConfirmDialog';
import GlowButton from '../GlowButton';
import PrintInvoiceModal from '../PrintInvoiceModal';
import CustomDocumentEditorModal from './CustomDocumentEditorModal';

function statusBadgeCls(status) {
  const kind = DOC_STATUS_META[status]?.cls || 'neutral';
  if (kind === 'success') return BADGE_SUCCESS_CLS;
  if (kind === 'primary') return BADGE_PRIMARY_CLS;
  if (kind === 'danger') return BADGE_DANGER_CLS;
  return BADGE_NEUTRAL_CLS;
}

export default function CustomInvoicesPanel() {
  const [subTab, setSubTab] = useState('devis'); // 'devis' | 'wholesale' | 'customer'
  const [wholesaleMode, setWholesaleMode] = useState('wholesale_prep'); // 'wholesale_prep' | 'wholesale_client'
  const [docs, setDocs] = useState([]);
  const [customerInvoices, setCustomerInvoices] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [templatesData, setTemplatesData] = useState({ presets: [], custom: [], defaults: {} });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [editor, setEditor] = useState(null); // { kind, existingDoc }
  const [printTarget, setPrintTarget] = useState(null); // { invoices?, customDoc?, title, initialTemplateId? }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [convertDialog, setConvertDialog] = useState(null); // { doc, target: 'invoice' | 'purchase', manualItems? }
  const [checklistDoc, setChecklistDoc] = useState(null);
  const [converting, setConverting] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const allTemplates = useMemo(
    () => [...(templatesData.custom || []), ...(templatesData.presets || [])],
    [templatesData]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [customRows, invRows, prods, custs, sups, tpls] = await Promise.all([
        api.customDocuments.list({ limit: 300 }),
        api.invoices.list({ invoice_type: 'customer_invoice,wholesale_invoice', limit: 200 }),
        api.products.list({ includeFrozen: '1' }),
        api.customers.list(),
        api.suppliers.list(),
        api.invoiceTemplates.list(),
      ]);
      setDocs(customRows || []);
      setCustomerInvoices(invRows || []);
      setProducts(prods || []);
      setCustomers(custs || []);
      setSuppliers(sups || []);
      setTemplatesData(tpls || { presets: [], custom: [], defaults: {} });
    } catch (err) {
      setError(err.message || 'تعذر تحميل البيانات');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeKind = subTab === 'devis' ? 'devis' : subTab === 'wholesale' ? wholesaleMode : 'customer_invoice';

  const visibleCustomDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((d) => {
      if (d.doc_kind !== activeKind) return false;
      if (!q) return true;
      return (
        (d.doc_number || '').toLowerCase().includes(q) ||
        (d.display_name || '').toLowerCase().includes(q) ||
        (d.customer_name || '').toLowerCase().includes(q) ||
        (d.supplier_name || '').toLowerCase().includes(q) ||
        (d.wholesale_zone || '').toLowerCase().includes(q)
      );
    });
  }, [docs, activeKind, search]);

  const visibleCustomerInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customerInvoices.filter((inv) => {
      if (!q) return true;
      return (
        (inv.invoice_number || '').toLowerCase().includes(q) ||
        (inv.display_name || '').toLowerCase().includes(q) ||
        (inv.customer_name || '').toLowerCase().includes(q)
      );
    });
  }, [customerInvoices, search]);

  const openEdit = async (docRow) => {
    try {
      const full = await api.customDocuments.get(docRow.id);
      setEditor({ kind: full.doc_kind, existingDoc: full });
    } catch (err) {
      setError(err.message);
    }
  };

  const openPrintCustom = async (docRow) => {
    try {
      const full = await api.customDocuments.get(docRow.id);
      setPrintTarget({
        customDoc: full,
        title: full.display_name || full.doc_number,
        initialTemplateId: full.template_id,
      });
    } catch (err) {
      setError(err.message);
    }
  };

  const openChecklist = async (docRow) => {
    try {
      const full = await api.customDocuments.get(docRow.id);
      setChecklistDoc(full);
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleCheckItem = async (itemId, nextVal) => {
    if (!checklistDoc) return;
    try {
      await api.customDocuments.toggleItemCheck(checklistDoc.id, itemId, nextVal);
      setChecklistDoc((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === itemId ? { ...it, checked: nextVal } : it)),
      }));
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDuplicate = async (docRow) => {
    try {
      await api.customDocuments.duplicate(docRow.id);
      showToast('تم نسخ الوثيقة كمسودة جديدة');
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.customDocuments.remove(deleteTarget.id);
      setDeleteTarget(null);
      showToast('تم حذف الوثيقة');
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const executeConversion = async ({ skipManual = false, createMissingProducts = false, onlyChecked = false } = {}) => {
    if (!convertDialog) return;
    setConverting(true);
    setError('');
    try {
      if (convertDialog.target === 'invoice') {
        const res = await api.customDocuments.convertToInvoice(convertDialog.doc.id, { skipManual });
        setConvertDialog(null);
        await loadData();
        showToast(`تم التحويل إلى فاتورة بيع (${res.invoice.invoice_number})`);
        setPrintTarget({ invoices: [res.invoice], title: `فاتورة ${res.invoice.invoice_number}` });
      } else {
        const res = await api.customDocuments.convertToPurchase(convertDialog.doc.id, {
          skipManual,
          createMissingProducts,
          onlyChecked,
        });
        setConvertDialog(null);
        await loadData();
        showToast(`تم التحويل إلى فاتورة توريد مخزون (${res.purchase.purchase_number})`);
      }
    } catch (err) {
      if (err.message?.includes('أسطر يدوية') || err.message?.includes('أصناف جديدة')) {
        setConvertDialog((prev) => ({ ...prev, needsManualDecision: true, manualError: err.message }));
      } else {
        setError(err.message || 'فشل التحويل');
        setConvertDialog(null);
      }
    } finally {
      setConverting(false);
    }
  };

  const handleSaved = async (res) => {
    setEditor(null);
    await loadData();
    if (res?.kind === 'invoice') {
      showToast(`تم اعتماد الفاتورة وخصم المخزون (${res.record.invoice_number})`);
      setPrintTarget({
        invoices: [res.record],
        title: res.record.display_name || res.record.invoice_number,
        initialTemplateId: res.templateId,
        initialDocLang: res.docLang,
      });
    } else if (res?.kind === 'custom') {
      showToast(`تم حفظ الوثيقة (${res.record.doc_number})`);
      setPrintTarget({
        customDoc: res.record,
        title: res.record.display_name || res.record.doc_number,
        initialTemplateId: res.templateId,
        initialDocLang: res.docLang,
      });
    }
  };

  const counts = useMemo(() => ({
    devis: docs.filter((d) => d.doc_kind === 'devis').length,
    prep: docs.filter((d) => d.doc_kind === 'wholesale_prep').length,
    client: docs.filter((d) => d.doc_kind === 'wholesale_client').length,
    customer: customerInvoices.length,
  }), [docs, customerInvoices]);

  return (
    <div className="space-y-4">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          <button type="button" onClick={() => setSubTab('devis')} className={segmentBtnCls(subTab === 'devis')}>
            <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} /> الدوفيز / Devis ({number(counts.devis)})
          </button>
          <button type="button" onClick={() => setSubTab('wholesale')} className={segmentBtnCls(subTab === 'wholesale')}>
            <PackageCheck className="h-4 w-4" strokeWidth={1.75} /> فواتير الجملة ({number(counts.prep + counts.client)})
          </button>
          <button type="button" onClick={() => setSubTab('customer')} className={segmentBtnCls(subTab === 'customer')}>
            <UserCheck className="h-4 w-4" strokeWidth={1.75} /> فاتورة الزبون ({number(counts.customer)})
          </button>
        </div>

        <GlowButton
          onClick={() => setEditor({ kind: activeKind, existingDoc: null })}
        >
          <FilePlus2 className="h-4 w-4" strokeWidth={1.75} />
          {subTab === 'devis'
            ? 'دوفيز جديد'
            : subTab === 'wholesale'
              ? wholesaleMode === 'wholesale_prep'
                ? 'ورقة تجهيز جملة'
                : 'فاتورة جملة لزبون'
              : 'فاتورة زبون جديدة'}
        </GlowButton>
      </div>

      {/* Wholesale inner switch */}
      {subTab === 'wholesale' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-transparent p-3">
          <div className={SEGMENT_WRAP_CLS}>
            <button type="button" onClick={() => setWholesaleMode('wholesale_prep')} className={segmentBtnCls(wholesaleMode === 'wholesale_prep')}>
              ورقة تجهيز شراء قبل السفر ({number(counts.prep)})
            </button>
            <button type="button" onClick={() => setWholesaleMode('wholesale_client')} className={segmentBtnCls(wholesaleMode === 'wholesale_client')}>
              فواتير جملة باسم الزبون ({number(counts.client)})
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            {wholesaleMode === 'wholesale_prep'
              ? 'جهّز قائمة الشراء والميزانية ثم حوّلها لتوريد مخزون بضغطة واحدة.'
              : 'أصدر فاتورة جملة للزبون خارج المخزون أو مع خصم فوري.'}
          </p>
        </div>
      )}

      {/* Search + refresh */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث بالرقم أو الزبون أو منطقة الجملة…" className={`${INPUT_CLS} ps-9`} />
        </div>
        <button type="button" onClick={loadData} className={SECONDARY_BTN_CLS}>
          تحديث
        </button>
      </div>

      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
      {toast && (
        <div className={ALERT_SUCCESS_CLS}>
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{toast}</span>
        </div>
      )}

      {/* Tables */}
      {loading && docs.length === 0 && customerInvoices.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" strokeWidth={1.75} />
        </div>
      ) : subTab === 'customer' ? (
        <div className={`overflow-hidden ${CARD_CLS}`}>
          {visibleCustomerInvoices.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">
              لا توجد فواتير زبائن مسجلة بعد — اضغط «فاتورة زبون جديدة» للبدء.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">رقم الفاتورة</th>
                    <th className="px-4 py-3 font-semibold">النوع</th>
                    <th className="px-4 py-3 font-semibold">الزبون والدفع</th>
                    <th className="px-4 py-3 font-semibold">التاريخ</th>
                    <th className="px-4 py-3 font-semibold">الإجمالي TTC</th>
                    <th className="px-4 py-3 text-end font-semibold">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleCustomerInvoices.map((inv) => {
                    const ttc =
                      (Number(inv.total_sell_amount) || 0) +
                      (Number(inv.tax_amount) || 0) +
                      (Number(inv.timbre_amount) || 0) +
                      (Number(inv.delivery_fee) || 0);
                    return (
                      <tr key={inv.id} className="hover:bg-transparent">
                        <td className="num-tabular px-4 py-3 font-mono text-xs font-semibold text-foreground">
                          {inv.display_name || inv.invoice_number}
                        </td>
                        <td className="px-4 py-3">
                          <span className={inv.invoice_type === 'wholesale_invoice' ? BADGE_PRIMARY_CLS : BADGE_NEUTRAL_CLS}>
                            {inv.invoice_type === 'wholesale_invoice' ? 'جملة فعلي' : 'فاتورة زبون'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-semibold text-foreground">{inv.customer_name || 'زبون عابر'}</p>
                          <p className="text-muted-foreground">{PAYMENT_LABELS[inv.payment_method] || inv.payment_method}</p>
                        </td>
                        <td className="num-tabular px-4 py-3 text-xs text-muted-foreground">{inv.created_at}</td>
                        <td className="num-tabular px-4 py-3 font-bold text-primary">{currency(ttc)}</td>
                        <td className="px-4 py-3 text-end">
                          <button
                            type="button"
                            onClick={() => setPrintTarget({ invoices: [inv], title: inv.display_name || inv.invoice_number })}
                            className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
                          >
                            <Printer className="h-3.5 w-3.5" strokeWidth={1.75} /> طباعة / PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className={`overflow-hidden ${CARD_CLS}`}>
          {visibleCustomDocs.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">
              لا توجد وثائق محفوظة في هذا القسم بعد.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">الرقم / الاسم</th>
                    <th className="px-4 py-3 font-semibold">{activeKind === 'wholesale_prep' ? 'المنطقة / المورد' : 'الزبون'}</th>
                    <th className="px-4 py-3 font-semibold">الأصناف</th>
                    <th className="px-4 py-3 font-semibold">الحالة</th>
                    <th className="px-4 py-3 font-semibold">الإجمالي</th>
                    <th className="px-4 py-3 text-end font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleCustomDocs.map((d) => {
                    const isConverted = d.status === 'converted';
                    return (
                      <tr key={d.id} className="hover:bg-transparent">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-semibold text-foreground">{d.display_name || d.doc_number}</p>
                          <p className="num-tabular font-mono text-xs text-muted-foreground">{d.doc_number} · {String(d.created_at || '').slice(0, 10)}</p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium text-foreground">
                            {activeKind === 'wholesale_prep'
                              ? (d.wholesale_zone || d.supplier_name || 'سوق الجملة')
                              : (d.customer_name || 'بدون زبون محدد')}
                          </p>
                          {activeKind === 'devis' && d.valid_until && (
                            <p className="num-tabular whitespace-nowrap text-muted-foreground">صالح حتى: {d.valid_until}</p>
                          )}
                          {activeKind === 'wholesale_prep' && d.expected_budget > 0 && (
                            <p className="num-tabular whitespace-nowrap text-muted-foreground">الميزانية: {currency(d.expected_budget)}</p>
                          )}
                        </td>
                        <td className="num-tabular px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                          {number(d.items_count)} صنف
                          {activeKind === 'wholesale_prep' && ` (${number(d.checked_count)}✓)`}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={statusBadgeCls(d.status)}>
                            {DOC_STATUS_META[d.status]?.label || d.status}
                          </span>
                        </td>
                        <td className="num-tabular px-4 py-3 whitespace-nowrap font-bold text-primary">
                          {currency(d.grand_total)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-end">
                          <div className="inline-flex flex-nowrap items-center justify-end gap-1.5">
                            {activeKind === 'wholesale_prep' && !isConverted && (
                              <button
                                type="button"
                                onClick={() => openChecklist(d)}
                                title="قائمة التحقق أثناء التسوّق"
                                className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                              >
                                <CheckSquare className="h-3.5 w-3.5" strokeWidth={1.75} /> تسوّق
                              </button>
                            )}
                            {!isConverted && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConvertDialog({
                                    doc: d,
                                    target: activeKind === 'wholesale_prep' ? 'purchase' : 'invoice',
                                  })
                                }
                                className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-control)] bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:opacity-95"
                              >
                                {activeKind === 'wholesale_prep' ? (
                                  <><ShoppingCart className="h-3.5 w-3.5" strokeWidth={1.75} /> توريد</>
                                ) : (
                                  <><ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} /> تحويل لبيع</>
                                )}
                              </button>
                            )}
                            <button type="button" onClick={() => openPrintCustom(d)} title="طباعة / PDF" aria-label="طباعة" className={`${SECONDARY_BTN_CLS} min-h-8 px-2 py-1`}>
                              <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            {!isConverted && (
                              <button type="button" onClick={() => openEdit(d)} title="تعديل" aria-label="تعديل" className={`${SECONDARY_BTN_CLS} min-h-8 px-2 py-1`}>
                                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            )}
                            <button type="button" onClick={() => handleDuplicate(d)} title="نسخ" aria-label="نسخ" className={`${SECONDARY_BTN_CLS} min-h-8 px-2 py-1`}>
                              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            {!isConverted && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(d)}
                                title="حذف"
                                aria-label="حذف"
                                className="inline-flex min-h-8 items-center justify-center rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-2 py-1 text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Editor Modal */}
      {editor && (
        <CustomDocumentEditorModal
          docKind={editor.kind}
          existingDoc={editor.existingDoc}
          products={products}
          customers={customers}
          suppliers={suppliers}
          templates={allTemplates}
          onClose={() => setEditor(null)}
          onSaved={handleSaved}
        />
      )}

      {/* Wholesale Checklist Drawer/Modal */}
      {checklistDoc && (
        <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => setChecklistDoc(null)}>
          <div onClick={(e) => e.stopPropagation()} className={`flex max-h-[85vh] w-full max-w-lg flex-col ${MODAL_PANEL_CLS}`}>
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-foreground">قائمة التحقق — {checklistDoc.display_name || checklistDoc.doc_number}</h3>
                <p className="text-xs text-muted-foreground">{checklistDoc.wholesale_zone || 'سوق الجملة'}</p>
              </div>
              <button type="button" onClick={() => setChecklistDoc(null)} aria-label="إغلاق" className="rounded-full p-1.5 text-muted-foreground hover:bg-muted">
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {(checklistDoc.items || []).map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => toggleCheckItem(it.id, !it.checked)}
                  className={`flex w-full items-center gap-3 rounded-[var(--radius-control)] border px-3.5 py-3 text-start text-sm transition-colors ${
                    it.checked ? 'border-[var(--success-border)] bg-[var(--success-soft)]' : 'border-border bg-card hover:bg-transparent'
                  }`}
                >
                  {it.checked ? (
                    <CheckSquare className="h-5 w-5 shrink-0 text-success" strokeWidth={1.75} />
                  ) : (
                    <Square className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={`truncate font-semibold ${it.checked ? 'line-through text-muted-foreground' : 'text-foreground'}`}>{it.item_name}</p>
                    <p className="num-tabular text-xs text-muted-foreground">
                      {number(it.quantity)} {it.unit} × {currency(it.unit_price)}
                    </p>
                  </div>
                  <span className="num-tabular text-xs font-bold text-foreground">{currency(it.line_total)}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-3.5 py-2.5">
              <button type="button" onClick={() => setChecklistDoc(null)} className={SECONDARY_BTN_CLS}>إغلاق</button>
              <GlowButton
                onClick={() => {
                  const target = checklistDoc;
                  setChecklistDoc(null);
                  setConvertDialog({ doc: target, target: 'purchase' });
                }}
              >
                تحويل إلى توريد مخزون
              </GlowButton>
            </div>
          </div>
        </div>
      )}

      {/* Conversion Modal */}
      {convertDialog && (
        <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !converting && setConvertDialog(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className={`w-full max-w-md space-y-4 p-4 ${MODAL_PANEL_CLS}`}>
            <h3 className="text-base font-bold text-foreground">
              {convertDialog.target === 'invoice'
                ? 'تحويل إلى فاتورة بيع حقيقية'
                : 'تحويل ورقة التجهيز إلى فاتورة شراء (توريد مخزون)'}
            </h3>
            <p className="text-sm text-muted-foreground">
              {convertDialog.target === 'invoice'
                ? `سيتم خصم مخزون أصناف "${convertDialog.doc.display_name || convertDialog.doc.doc_number}" وتسجيلها كفاتورة بيع فعلي تدخل تقارير اليومية والمحاسب.`
                : `سيتم إضافة كميات "${convertDialog.doc.display_name || convertDialog.doc.doc_number}" إلى المخزون وتحديث أسعار الشراء وإنشاء فاتورة شراء.`}
            </p>
            {convertDialog.needsManualDecision && (
              <div className={ALERT_WARNING_CLS}>
                <span className="text-xs">{convertDialog.manualError}</span>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" disabled={converting} onClick={() => setConvertDialog(null)} className={SECONDARY_BTN_CLS}>إلغاء</button>
              {convertDialog.needsManualDecision ? (
                <>
                  {convertDialog.target === 'purchase' && (
                    <GlowButton disabled={converting} onClick={() => executeConversion({ createMissingProducts: true })}>
                      إنشاء الأصناف الجديدة وتوريد الكل
                    </GlowButton>
                  )}
                  <button
                    type="button"
                    disabled={converting}
                    onClick={() => executeConversion({ skipManual: true })}
                    className={SECONDARY_BTN_CLS}
                  >
                    تجاوز السطور اليدوية
                  </button>
                </>
              ) : (
                <>
                  {convertDialog.target === 'purchase' && convertDialog.doc.checked_count > 0 && (
                    <button
                      type="button"
                      disabled={converting}
                      onClick={() => executeConversion({ onlyChecked: true })}
                      className={SECONDARY_BTN_CLS}
                    >
                      توريد المحدد فقط ({convertDialog.doc.checked_count})
                    </button>
                  )}
                  <GlowButton disabled={converting} onClick={() => executeConversion()}>
                    {converting ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : null}
                    تأكيد التحويل
                  </GlowButton>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Print Modal */}
      {printTarget && (
        <PrintInvoiceModal
          invoices={printTarget.invoices}
          customDoc={printTarget.customDoc}
          title={printTarget.title}
          initialTemplateId={printTarget.initialTemplateId}
          initialDocLang={printTarget.initialDocLang}
          onClose={() => setPrintTarget(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="حذف الوثيقة"
        message={`هل تريد حذف "${deleteTarget?.display_name || deleteTarget?.doc_number || ''}" نهائياً؟`}
        confirmLabel="حذف"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
