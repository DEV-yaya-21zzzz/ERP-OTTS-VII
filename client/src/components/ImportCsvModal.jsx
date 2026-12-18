import { useState } from 'react';
import { AlertTriangle, FileSpreadsheet, Upload, X } from 'lucide-react';
import { api } from '../lib/api';
import { number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import GlowButton from './GlowButton';

function parseCsvText(raw) {
  const clean = raw.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const splitRow = (line) => {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitRow(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    const mapped = {
      name: obj.name || obj['اسم المنتج'] || cols[0] || '',
      barcode: obj.barcode || obj['الباركود'] || '',
      sku: obj.sku || '',
      category: obj.category || obj['الفئة'] || '',
      unit: obj.unit || obj['الوحدة'] || 'قطعة',
      buy_price: Number(obj.buy_price ?? obj['سعر الشراء'] ?? 0) || 0,
      sell_price: Number(obj.sell_price ?? obj['سعر البيع'] ?? 0) || 0,
      half_wholesale_price: Number(obj.half_wholesale_price ?? 0) || 0,
      wholesale_price: Number(obj.wholesale_price ?? 0) || 0,
      wholesale_min_qty: Number(obj.wholesale_min_qty ?? 10) || 10,
      stock_quantity: Number(obj.stock_quantity ?? obj['الكمية'] ?? 0) || 0,
      min_stock: Number(obj.min_stock ?? 0) || 0,
      expiry_date: obj.expiry_date || '',
      is_service: obj.is_service === '1' || obj.is_service === 'true',
    };
    if (mapped.name.trim()) rows.push(mapped);
  }
  return rows;
}

export default function ImportCsvModal({ onClose, onImported }) {
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      const parsed = parseCsvText(text);
      if (parsed.length === 0) {
        setError('لم يتم العثور على صفوف صالحة في الملف (تأكد من وجود صف العناوين وعمود name).');
        return;
      }
      setFileName(file.name);
      setRows(parsed);
    } catch (err) {
      setError(err.message || 'تعذر قراءة الملف');
    }
  };

  const confirmImport = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.products.importBulk(rows);
      onImported?.(res);
    } catch (err) {
      setError(err.message || 'فشل الاستيراد');
      setBusy(false);
    }
  };

  return (
    <div className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[88vh] w-full max-w-2xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-foreground">استيراد وتحديث المنتجات (CSV)</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {error && (
            <div className={ALERT_ERROR_CLS}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <div className="rounded-xl border border-dashed border-border bg-muted/40 p-5 text-center">
            <p className="text-sm font-medium text-foreground">
              اختر ملف CSV بترميز UTF-8 (نفس أعمدة التصدير: name, barcode, sku, buy_price, sell_price, stock_quantity...)
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              المنتجات المطابقة بالباركود أو SKU أو الاسم يتم تحديثها تلقائياً بدل تكرارها.
            </p>
            <label className={`${SECONDARY_BTN_CLS} mt-4 cursor-pointer`}>
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              {fileName || 'اختيار ملف CSV'}
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
            </label>
          </div>

          {rows.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">
                معاينة جاهزة للاستيراد ({number(rows.length)} صنف):
              </p>
              <div className="max-h-60 overflow-auto rounded-xl border border-border">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-border bg-muted/60 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-semibold">المنتج</th>
                      <th className="px-3 py-2 font-semibold">الباركود</th>
                      <th className="px-3 py-2 font-semibold">الشراء</th>
                      <th className="px-3 py-2 font-semibold">البيع</th>
                      <th className="px-3 py-2 font-semibold">الكمية</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.slice(0, 50).map((r, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-medium text-foreground">{r.name}</td>
                        <td className="px-3 py-2 font-mono text-muted-foreground">{r.barcode || '—'}</td>
                        <td className="num-tabular px-3 py-2">{r.buy_price}</td>
                        <td className="num-tabular px-3 py-2 font-semibold text-primary">{r.sell_price}</td>
                        <td className="num-tabular px-3 py-2">{r.stock_quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-6 py-4">
          <button type="button" disabled={busy} onClick={onClose} className={SECONDARY_BTN_CLS}>
            إلغاء
          </button>
          <GlowButton disabled={busy || rows.length === 0} onClick={confirmImport}>
            {busy ? 'جارٍ الاستيراد…' : `استيراد ${number(rows.length)} صنف`}
          </GlowButton>
        </div>
      </div>
    </div>
  );
}
