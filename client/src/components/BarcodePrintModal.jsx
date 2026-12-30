import { useState } from 'react';
import { Barcode, CheckCircle2, Download, Loader2, Printer, X } from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  INPUT_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import GlowButton from './GlowButton';

const SIZES = [
  { id: 'label_40x30', label: '40×30 مم' },
  { id: 'label_50x30', label: '50×30 مم' },
  { id: 'label_58x30', label: '58×30 مم' },
  { id: 'label_58x40', label: '58×40 مم' },
  { id: 'custom', label: 'مخصص' },
  { id: 'a4', label: 'A4 (24 ملصق)' },
];

export default function BarcodePrintModal({ products, onClose }) {
  const [paper, setPaper] = useState('label_58x40');
  const [customW, setCustomW] = useState(50);
  const [customH, setCustomH] = useState(30);
  const [counts, setCounts] = useState(() => {
    const map = {};
    for (const p of products) map[p.id] = 1;
    return map;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const totalLabels = Object.values(counts).reduce((s, n) => s + Math.max(0, Number(n) || 0), 0);

  const buildItems = () =>
    products
      .filter((p) => (Number(counts[p.id]) || 0) > 0)
      .map((p) => ({
        product_id: p.id,
        quantity: Math.min(200, Math.round(Number(counts[p.id]) || 1)),
      }));

  const printDirect = async () => {
    const items = buildItems();
    if (items.length === 0) {
      setError('حدد ملصقاً واحداً على الأقل');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const job = await api.print.printLabels({
        items,
        paperSize: paper,
        ...(paper === 'custom' ? { widthMm: Number(customW) || 50, heightMm: Number(customH) || 30 } : {}),
      });
      setNotice(`تم إرسال ${number(totalLabels)} ملصق إلى الطابعة (${job.printer_target || job.engine}).`);
    } catch (err) {
      setError(err.message || 'تعذرت الطباعة المباشرة للملصقات');
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async () => {
    const spec = buildItems()
      .map((it) => `${it.product_id}:${it.quantity}`)
      .join(',');
    if (!spec) {
      setError('حدد ملصقاً واحداً على الأقل');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const url = api.print.labelsPdfUrl(
        spec,
        paper,
        true,
        paper === 'custom' ? { widthMm: customW, heightMm: customH } : {}
      );
      await api.print.downloadPdf(url, `barcode-labels-${paper}.pdf`);
    } catch (err) {
      setError(err.message || 'تعذر توليد ملصقات الباركود');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[88vh] w-full max-w-xl flex-col ${MODAL_PANEL_CLS}`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Barcode className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-foreground">طباعة ملصقات الأسعار والباركود</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-[var(--radius-control)] p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
          {notice && (
            <div className={ALERT_SUCCESS_CLS}>
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{notice}</span>
            </div>
          )}

          <div className="space-y-2">
            <span className="text-sm font-semibold text-foreground">مقاس ورق الملصقات:</span>
            <div className="grid grid-cols-3 gap-2">
              {SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPaper(s.id)}
                  className={`min-h-9 rounded-[var(--radius-control)] border px-2 py-1 text-xs font-semibold transition-colors ${
                    paper === s.id
                      ? 'border-primary bg-accent text-accent-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            {paper === 'custom' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <input type="number" min="20" max="150" value={customW} onChange={(e) => setCustomW(e.target.value)} placeholder="العرض مم" className={`${INPUT_CLS} num-tabular min-h-9 text-xs`} />
                <input type="number" min="15" max="150" value={customH} onChange={(e) => setCustomH(e.target.value)} placeholder="الارتفاع مم" className={`${INPUT_CLS} num-tabular min-h-9 text-xs`} />
              </div>
            )}
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-[var(--radius-control)] border border-border">
            {products.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 bg-card px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">{p.name}</p>
                  <p className="num-tabular text-xs text-muted-foreground">
                    <span className="font-mono" dir="ltr">{p.barcode || p.sku || p.id.slice(0, 8)}</span> · {currency(p.effective_sell_price ?? p.sell_price)}
                    {p.active_promo && <span className="ms-1 font-semibold text-destructive">(عرض)</span>}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-muted-foreground">النسخ:</label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={counts[p.id] ?? 1}
                    onChange={(e) => setCounts({ ...counts, [p.id]: e.target.value })}
                    className={`${INPUT_CLS} min-h-9 w-20 py-1 text-center text-xs num-tabular`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
          <span className="num-tabular text-xs font-medium text-muted-foreground">
            إجمالي الملصقات: {number(totalLabels)}
          </span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onClose} className={SECONDARY_BTN_CLS}>إغلاق</button>
            <button
              type="button"
              disabled={busy || totalLabels === 0}
              onClick={downloadPdf}
              className={SECONDARY_BTN_CLS}
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              تنزيل PDF
            </button>
            <GlowButton disabled={busy || totalLabels === 0} onClick={printDirect}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <Printer className="h-4 w-4" strokeWidth={1.75} />}
              طباعة مباشرة
            </GlowButton>
          </div>
        </div>
      </div>
    </div>
  );
}
