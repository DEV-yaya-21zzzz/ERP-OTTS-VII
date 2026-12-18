import { useState } from 'react';
import { Barcode, Download, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from './GlowButton';

export default function BarcodePrintModal({ products, onClose }) {
  const [paper, setPaper] = useState('label_58x30');
  const [counts, setCounts] = useState(() => {
    const map = {};
    for (const p of products) map[p.id] = 1;
    return map;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const totalLabels = Object.values(counts).reduce((s, n) => s + Math.max(0, Number(n) || 0), 0);

  const downloadPdf = async () => {
    const spec = products
      .filter((p) => (Number(counts[p.id]) || 0) > 0)
      .map((p) => `${p.id}:${Math.min(100, Math.round(Number(counts[p.id]) || 1))}`)
      .join(',');
    if (!spec) {
      setError('حدد ملصقاً واحداً على الأقل');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const url = api.print.labelsPdfUrl(spec, paper, true);
      await api.print.downloadPdf(url, `barcode-labels-${paper}.pdf`);
    } catch (err) {
      setError(err.message || 'تعذر توليد ملصقات الباركود');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[88vh] w-full max-w-xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Barcode className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-foreground">طباعة ملصقات الباركود (Code 128)</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-foreground">مقاس ورق الملصقات:</span>
            <div className={SEGMENT_WRAP_CLS}>
              <button
                type="button"
                onClick={() => setPaper('label_58x30')}
                className={segmentBtnCls(paper === 'label_58x30')}
              >
                حراري 58×30mm
              </button>
              <button
                type="button"
                onClick={() => setPaper('a4')}
                className={segmentBtnCls(paper === 'a4')}
              >
                A4 (شبكة 24 ملصق)
              </button>
            </div>
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {products.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 bg-card px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">{p.name}</p>
                  <p className="num-tabular text-xs text-muted-foreground">
                    {p.barcode || p.sku || p.id.slice(0, 8)} · {currency(p.sell_price)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-muted-foreground">النسخ:</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={counts[p.id] ?? 1}
                    onChange={(e) => setCounts({ ...counts, [p.id]: e.target.value })}
                    className={`${INPUT_CLS} min-h-9 w-20 py-1 text-center text-xs num-tabular`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border px-6 py-4">
          <span className="num-tabular text-xs font-medium text-muted-foreground">
            إجمالي الملصقات: {number(totalLabels)}
          </span>
          <div className="flex gap-2.5">
            <button type="button" onClick={onClose} className={SECONDARY_BTN_CLS}>إغلاق</button>
            <GlowButton disabled={busy || totalLabels === 0} onClick={downloadPdf}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <Download className="h-4 w-4" strokeWidth={1.75} />}
              تنزيل ملف PDF للملصقات
            </GlowButton>
          </div>
        </div>
      </div>
    </div>
  );
}
