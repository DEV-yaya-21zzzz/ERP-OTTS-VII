import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  PackagePlus,
  Plus,
  Upload,
} from 'lucide-react';
import { api } from '../../lib/api';
import { currency, number } from '../../lib/format';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  ALERT_WARNING_CLS,
  BADGE_DANGER_CLS,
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
import MultiplyQtyModal from '../MultiplyQtyModal';
import { ProductFormFields } from '../ProductFormModal';

const TARGET_FIELDS = [
  { key: 'name', label: 'اسم المنتج *', aliases: ['name', 'اسم المنتج', 'المنتج', 'designation', 'produit'] },
  { key: 'barcode', label: 'الباركود', aliases: ['barcode', 'الباركود', 'code-barres', 'ean', 'code'] },
  { key: 'sku', label: 'رمز الصنف (SKU)', aliases: ['sku', 'ref', 'réf', 'الرمز'] },
  { key: 'category', label: 'الفئة', aliases: ['category', 'الفئة', 'catégorie', 'categorie'] },
  { key: 'location', label: 'الموقع / الرف', aliases: ['location', 'الموقع', 'الرف', 'emplacement', 'shelf'] },
  { key: 'unit', label: 'الوحدة', aliases: ['unit', 'الوحدة', 'unité', 'unite'] },
  { key: 'buy_price', label: 'سعر الشراء', aliases: ['buy_price', 'سعر الشراء', 'prix achat', 'cost', 'الشراء'] },
  { key: 'sell_price', label: 'سعر البيع', aliases: ['sell_price', 'سعر البيع', 'prix vente', 'price', 'البيع'] },
  { key: 'stock_quantity', label: 'الكمية', aliases: ['stock_quantity', 'الكمية', 'qty', 'quantity', 'المخزون', 'qte'] },
  { key: 'min_stock', label: 'الحد الأدنى', aliases: ['min_stock', 'الحد الأدنى', 'min', 'alert'] },
  { key: 'expiry_date', label: 'تاريخ الصلاحية', aliases: ['expiry_date', 'الصلاحية', 'expiry', 'expiration'] },
];

function splitCsvRow(line, delim) {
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
}

function parseCsvToGrid(raw) {
  const clean = raw.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { headers: [], rows: [] };
  const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const headers = splitCsvRow(lines[0], delim);
  const rows = lines.slice(1, 10001).map((line) => splitCsvRow(line, delim));
  return { headers, rows };
}

function guessMapping(headers) {
  const map = {};
  headers.forEach((hdr, idx) => {
    const norm = String(hdr || '').trim().toLowerCase();
    for (const f of TARGET_FIELDS) {
      if (map[f.key] !== undefined) continue;
      if (f.aliases.some((a) => norm === a.toLowerCase())) {
        map[f.key] = idx;
      }
    }
  });
  return map;
}

function ContinuousScanMode({ onChanged }) {
  const [barcode, setBarcode] = useState('');
  const [existing, setExisting] = useState(null);
  const [name, setName] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [qty, setQty] = useState('1');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [sessionLog, setSessionLog] = useState([]);
  const [step, setStep] = useState('barcode'); // barcode | existing | new
  const [multiplyOpen, setMultiplyOpen] = useState(false);

  const barcodeRef = useRef(null);
  const nameRef = useRef(null);
  const priceRef = useRef(null);
  const qtyRef = useRef(null);
  const addQtyRef = useRef(null);

  useEffect(() => {
    barcodeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (multiplyOpen || step === 'barcode' || busy) return;
      if ((e.key === '*' || e.code === 'NumpadMultiply') && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        setMultiplyOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [multiplyOpen, step, busy]);

  const resetToBarcode = (message = null) => {
    setBarcode('');
    setExisting(null);
    setName('');
    setSellPrice('');
    setQty('1');
    setStep('barcode');
    if (message) setStatus(message);
    requestAnimationFrame(() => barcodeRef.current?.focus());
  };

  const handleBarcodeEnter = async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const code = barcode.trim();
    if (!code) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await api.products.byBarcode(code);
      if (res.found && res.product) {
        setExisting(res.product);
        setQty('1');
        setStep('existing');
        requestAnimationFrame(() => {
          addQtyRef.current?.focus();
          addQtyRef.current?.select();
        });
      } else {
        setExisting(null);
        setName('');
        setSellPrice('');
        setQty('1');
        setStep('new');
        requestAnimationFrame(() => nameRef.current?.focus());
      }
    } catch (err) {
      setStatus({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const submitExistingRestock = async (e) => {
    e?.preventDefault();
    if (!existing) return;
    const addAmt = Math.max(1, Math.round(Number(qty) || 1));
    setBusy(true);
    try {
      const updated = await api.products.adjust(existing.id, {
        delta: addAmt,
        reason: 'scan_restock',
        note: 'إضافة مخزون بالمسح المتواصل',
      });
      setSessionLog((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          action: 'restock',
          barcode: updated.barcode,
          name: updated.name,
          delta: `+${addAmt}`,
          stock: updated.stock_quantity,
          price: updated.sell_price,
        },
        ...prev.slice(0, 49),
      ]);
      onChanged?.();
      resetToBarcode({
        type: 'success',
        text: `تمت إضافة +${number(addAmt)} إلى "${updated.name}" (الرصيد الجديد: ${number(updated.stock_quantity)})`,
      });
    } catch (err) {
      setStatus({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const submitNewProduct = async (e) => {
    e?.preventDefault();
    const cleanName = name.trim();
    const cleanPrice = Number(sellPrice);
    const cleanQty = Math.max(0, Math.round(Number(qty) || 0));
    if (!cleanName) {
      nameRef.current?.focus();
      setStatus({ type: 'error', text: 'أدخل اسم المنتج أولاً' });
      return;
    }
    if (!Number.isFinite(cleanPrice) || cleanPrice < 0 || sellPrice === '') {
      priceRef.current?.focus();
      setStatus({ type: 'error', text: 'أدخل سعر بيع صالحاً' });
      return;
    }
    setBusy(true);
    try {
      const created = await api.products.create({
        barcode: barcode.trim(),
        name: cleanName,
        sell_price: cleanPrice,
        stock_quantity: cleanQty,
        min_stock: 5,
      });
      setSessionLog((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          action: 'create',
          barcode: created.barcode,
          name: created.name,
          delta: `+${cleanQty}`,
          stock: created.stock_quantity,
          price: created.sell_price,
        },
        ...prev.slice(0, 49),
      ]);
      onChanged?.();
      resetToBarcode({
        type: 'success',
        text: `تم إنشاء "${created.name}" بنجاح — جاهز لمسح المنتج التالي`,
      });
    } catch (err) {
      if (err.message?.includes('مستخدم بالفعل')) {
        setStatus({ type: 'error', text: err.message });
      } else {
        setStatus({ type: 'error', text: err.message });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className={`${CARD_CLS} p-4`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
              وضع المسح المتواصل السريع (بدون فأرة)
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              امسح الباركود ← Enter ← الاسم ← Enter ← السعر ← Enter ← الكمية ← Enter ← يعود التركيز تلقائياً للباركود التالي.
            </p>
          </div>
          <span className="num-tabular rounded-[var(--radius-control)] border border-border bg-muted px-3 py-1 text-xs font-semibold text-foreground">
            عدد العمليات بهذه الجلسة: {number(sessionLog.length)}
          </span>
        </div>

        {status && (
          <div className={`mb-4 ${status.type === 'error' ? ALERT_ERROR_CLS : ALERT_SUCCESS_CLS}`}>
            {status.type === 'error' ? <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} /> : <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />}
            <span>{status.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <label className={LABEL_CLS}>1. الباركود (اضغط Enter بعد المسح)</label>
            <input
              ref={barcodeRef}
              value={barcode}
              disabled={busy}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder="امسح الباركود الآن…"
              className={`${INPUT_CLS} num-tabular font-mono text-base font-semibold placeholder:font-sans placeholder:font-normal placeholder:tracking-normal`}
              dir="auto"
              autoComplete="off"
            />
          </div>

          {step === 'existing' && existing ? (
            <form onSubmit={submitExistingRestock} className="grid grid-cols-1 gap-4 sm:grid-cols-12 lg:col-span-8">
              <div className="sm:col-span-6 rounded-[var(--radius-control)] border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-2.5">
                <p className="text-xs font-bold text-warning">باركود موجود — إضافة كمية بدلاً من التكرار</p>
                <p className="mt-0.5 truncate text-sm font-bold text-foreground">{existing.name}</p>
                <p className="num-tabular text-xs text-muted-foreground">
                  الرصيد الحالي: {number(existing.stock_quantity)} · السعر: {currency(existing.effective_sell_price ?? existing.sell_price)}
                </p>
              </div>
              <div className="sm:col-span-3">
                <label className={`${LABEL_CLS} flex items-center justify-between`}>
                  <span>كمية مضافة</span>
                  <kbd dir="ltr" className="rounded border border-border bg-muted px-1 font-mono text-[11px] font-bold text-primary">*</kbd>
                </label>
                <input
                  ref={addQtyRef}
                  type="number"
                  min="1"
                  step="1"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') resetToBarcode();
                  }}
                  className={`${INPUT_CLS} num-tabular text-center font-bold`}
                />
              </div>
              <div className="flex items-end gap-2 sm:col-span-3">
                <GlowButton type="submit" disabled={busy} className="w-full">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  إضافة
                </GlowButton>
              </div>
            </form>
          ) : (
            <form onSubmit={submitNewProduct} className="grid grid-cols-1 gap-4 sm:grid-cols-12 lg:col-span-8">
              <div className="sm:col-span-5">
                <label className={LABEL_CLS}>2. اسم المنتج</label>
                <input
                  ref={nameRef}
                  value={name}
                  disabled={busy || step !== 'new'}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      priceRef.current?.focus();
                    } else if (e.key === 'Escape') resetToBarcode();
                  }}
                  placeholder="مثال: ياغورت طبيعي"
                  className={INPUT_CLS}
                />
              </div>
              <div className="sm:col-span-3">
                <label className={LABEL_CLS}>3. سعر البيع</label>
                <input
                  ref={priceRef}
                  type="number"
                  min="0"
                  step="0.01"
                  value={sellPrice}
                  disabled={busy || step !== 'new'}
                  onChange={(e) => setSellPrice(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      qtyRef.current?.focus();
                      qtyRef.current?.select();
                    } else if (e.key === 'Escape') resetToBarcode();
                  }}
                  placeholder="0.00"
                  className={`${INPUT_CLS} num-tabular`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={`${LABEL_CLS} flex items-center justify-between`}>
                  <span>4. الكمية</span>
                  <kbd dir="ltr" className="rounded border border-border bg-muted px-1 font-mono text-[11px] font-bold text-primary">*</kbd>
                </label>
                <input
                  ref={qtyRef}
                  type="number"
                  min="0"
                  step="1"
                  value={qty}
                  disabled={busy || step !== 'new'}
                  onChange={(e) => setQty(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') resetToBarcode();
                  }}
                  className={`${INPUT_CLS} num-tabular text-center`}
                />
              </div>
              <div className="flex items-end sm:col-span-2">
                <GlowButton type="submit" disabled={busy || step !== 'new'} className="w-full">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'حفظ'}
                </GlowButton>
              </div>
            </form>
          )}
        </div>
        {step !== 'barcode' && (
          <button
            type="button"
            onClick={() => resetToBarcode()}
            className="mt-3 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            إلغاء والعودة للباركود (Esc)
          </button>
        )}
      </div>

      {sessionLog.length > 0 && (
        <div className={`${CARD_CLS} overflow-hidden`}>
          <div className="border-b border-border px-5 py-3">
            <h4 className="text-sm font-bold text-foreground">آخر المنتجات المضافة / المحدّثة في هذه الجلسة</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-border bg-muted/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">الإجراء</th>
                  <th className="px-4 py-2.5 font-semibold">الباركود</th>
                  <th className="px-4 py-2.5 font-semibold">المنتج</th>
                  <th className="px-4 py-2.5 font-semibold">الكمية المضافة</th>
                  <th className="px-4 py-2.5 font-semibold">الرصيد الجديد</th>
                  <th className="px-4 py-2.5 font-semibold">السعر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sessionLog.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-2.5">
                      <span className={item.action === 'create' ? BADGE_SUCCESS_CLS : BADGE_WARNING_CLS}>
                        {item.action === 'create' ? 'منتج جديد' : 'تزويد مخزون'}
                      </span>
                    </td>
                    <td className="num-tabular px-4 py-2.5 font-mono text-muted-foreground" dir="ltr">{item.barcode}</td>
                    <td className="px-4 py-2.5 font-semibold text-foreground">{item.name}</td>
                    <td className="num-tabular px-4 py-2.5 font-semibold text-success">{item.delta}</td>
                    <td className="num-tabular px-4 py-2.5 font-semibold">{number(item.stock)}</td>
                    <td className="num-tabular px-4 py-2.5 text-primary">{currency(item.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {multiplyOpen && (
        <MultiplyQtyModal
          title={step === 'existing' ? 'تحديد الكمية المضافة' : 'تحديد الكمية الأولية'}
          productName={step === 'existing' ? existing?.name || '' : name.trim() || 'منتج جديد'}
          stockQuantity={step === 'existing' ? existing?.stock_quantity ?? 0 : null}
          stockLabel="الرصيد الحالي"
          ignoreStockLimit
          initialQty={qty}
          confirmLabel="تعيين"
          onConfirm={(nextQty) => {
            setQty(String(nextQty));
            setMultiplyOpen(false);
            requestAnimationFrame(() => {
              const ref = step === 'existing' ? addQtyRef : qtyRef;
              ref.current?.focus();
              ref.current?.select();
            });
          }}
          onClose={() => {
            setMultiplyOpen(false);
            requestAnimationFrame(() => {
              const ref = step === 'existing' ? addQtyRef : qtyRef;
              ref.current?.focus();
            });
          }}
        />
      )}
    </div>
  );
}

function ImportSpreadsheetSection({ onImported }) {
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState([]);
  const [rawRows, setRawRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [preview, setPreview] = useState(null);
  const [onDuplicate, setOnDuplicate] = useState('update');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resultMsg, setResultMsg] = useState('');

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setResultMsg('');
    setPreview(null);
    setBusy(true);
    try {
      let grid;
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i += 1) binary += String.fromCharCode(bytes[i]);
        const base64 = btoa(binary);
        grid = await api.products.parseXlsx(base64);
      } else {
        const text = await file.text();
        grid = parseCsvToGrid(text);
      }
      if (!grid.headers?.length || !grid.rows?.length) {
        setError('الملف لا يحتوي على صفوف صالحة للاستيراد.');
        return;
      }
      setFileName(file.name);
      setHeaders(grid.headers);
      setRawRows(grid.rows);
      setMapping(guessMapping(grid.headers));
    } catch (err) {
      setError(err.message || 'تعذر قراءة الملف');
    } finally {
      setBusy(false);
    }
  };

  const buildMappedItems = () =>
    rawRows.map((row) => {
      const item = {};
      for (const f of TARGET_FIELDS) {
        const colIdx = mapping[f.key];
        if (colIdx !== undefined && colIdx !== '' && Number(colIdx) >= 0) {
          item[f.key] = row[Number(colIdx)] ?? '';
        }
      }
      return item;
    });

  const runPreview = async () => {
    if (mapping.name === undefined || mapping.name === '') {
      setError('يجب ربط عمود "اسم المنتج *" قبل المعاينة.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.products.importPreview(buildMappedItems());
      setPreview(res);
    } catch (err) {
      setError(err.message || 'تعذر التحقق من البيانات');
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.products.importBulk(buildMappedItems(), onDuplicate);
      setResultMsg(`تم الاستيراد بنجاح: ${number(res.inserted)} جديد، ${number(res.updated)} محدث، ${number(res.skipped)} متخطى.`);
      setPreview(null);
      setHeaders([]);
      setRawRows([]);
      setFileName('');
      onImported?.(res);
    } catch (err) {
      setError(err.message || 'فشل الاستيراد');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className={`${CARD_CLS} space-y-5 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
              استيراد المنتجات من Excel (.xlsx) أو CSV
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              حمّل القالب ← ارفع الملف ← اربط الأعمدة ← عاين الأخطاء والمكرر ← أكّد الحفظ (لا يُحفظ أي شيء قبل التأكيد).
            </p>
          </div>
          <button
            type="button"
            onClick={() => api.products.importTemplateCsv().catch((err) => setError(err.message))}
            className={SECONDARY_BTN_CLS}
          >
            <Download className="h-4 w-4" strokeWidth={1.75} /> تحميل قالب CSV عربي
          </button>
        </div>

        {error && (
          <div className={ALERT_ERROR_CLS}>
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{error}</span>
          </div>
        )}
        {resultMsg && (
          <div className={ALERT_SUCCESS_CLS}>
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{resultMsg}</span>
          </div>
        )}

        <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-transparent p-4 text-center">
          <Upload className="mx-auto mb-2 h-7 w-7 text-primary" strokeWidth={1.75} />
          <p className="text-sm font-semibold text-foreground">
            {fileName ? `الملف المختار: ${fileName} (${number(rawRows.length)} صف)` : 'اختر ملف Excel (.xlsx) أو CSV (UTF-8)'}
          </p>
          <label className={`${SECONDARY_BTN_CLS} mt-3 cursor-pointer`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" strokeWidth={1.75} />}
            {fileName ? 'تغيير الملف' : 'اختيار ملف'}
            <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={handleFile} />
          </label>
        </div>

        {headers.length > 0 && !preview && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-foreground">ربط الأعمدة (Column Mapping)</h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {TARGET_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">{f.label}</label>
                  <select
                    value={mapping[f.key] ?? ''}
                    onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) })}
                    className={`${INPUT_CLS} min-h-9 text-xs`}
                  >
                    <option value="">— تجاهل —</option>
                    {headers.map((h, idx) => (
                      <option key={`${h}-${idx}`} value={idx}>{h || `عمود ${idx + 1}`}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-muted-foreground">عند تطابق باركود موجود:</span>
                <select value={onDuplicate} onChange={(e) => setOnDuplicate(e.target.value)} className={`${INPUT_CLS} min-h-9 w-auto py-1 text-xs`}>
                  <option value="update">تحديث المنتج والكمية</option>
                  <option value="add_stock">إضافة الكمية فوق المخزون الحالي</option>
                  <option value="skip">تخطي الصف المكرر</option>
                </select>
              </div>
              <GlowButton onClick={runPreview} disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                فحص ومعاينة البيانات قبل الحفظ
              </GlowButton>
            </div>
          </div>
        )}

        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-[var(--radius-control)] border border-border bg-transparent p-3 text-center">
                <p className="text-xs text-muted-foreground">الإجمالي</p>
                <p className="num-tabular text-lg font-bold text-foreground">{number(preview.summary.total)}</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--success-border)] bg-[var(--success-soft)] p-3 text-center">
                <p className="text-xs text-success">منتجات جديدة</p>
                <p className="num-tabular text-lg font-bold text-success">{number(preview.summary.newItems)}</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3 text-center">
                <p className="text-xs text-warning">مكرر في القاعدة</p>
                <p className="num-tabular text-lg font-bold text-warning">{number(preview.summary.duplicateDb)}</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] p-3 text-center">
                <p className="text-xs text-destructive">صفوف بأخطاء</p>
                <p className="num-tabular text-lg font-bold text-destructive">{number(preview.summary.errors)}</p>
              </div>
            </div>

            {preview.summary.errors > 0 && (
              <div className={ALERT_WARNING_CLS}>
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className="text-xs">سيتم تخطي الصفوف التي بها أخطاء تلقائياً عند التأكيد.</span>
              </div>
            )}

            <div className="max-h-72 overflow-auto rounded-[var(--radius-card)] border border-border">
              <table className="w-full min-w-[700px] text-start text-xs">
                <thead className="sticky top-0 border-b border-border bg-muted text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-semibold">#</th>
                    <th className="px-3 py-2 font-semibold">الحالة</th>
                    <th className="px-3 py-2 font-semibold">الاسم</th>
                    <th className="px-3 py-2 font-semibold">الباركود</th>
                    <th className="px-3 py-2 font-semibold">البيع</th>
                    <th className="px-3 py-2 font-semibold">الكمية</th>
                    <th className="px-3 py-2 font-semibold">ملاحظات / أخطاء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.rows.slice(0, 100).map((r) => (
                    <tr key={r.rowIndex} className={r.errors.length ? 'bg-[var(--destructive-soft)]/50' : ''}>
                      <td className="num-tabular px-3 py-2 text-muted-foreground">{r.rowIndex}</td>
                      <td className="px-3 py-2">
                        {r.errors.length > 0 ? (
                          <span className={BADGE_DANGER_CLS}>خطأ</span>
                        ) : r.status === 'duplicate_db' ? (
                          <span className={BADGE_WARNING_CLS}>مكرر</span>
                        ) : (
                          <span className={BADGE_SUCCESS_CLS}>جديد</span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-medium text-foreground">{r.normalized.name || '—'}</td>
                      <td className="num-tabular px-3 py-2 font-mono text-muted-foreground" dir="ltr">{r.normalized.barcode || '—'}</td>
                      <td className="num-tabular px-3 py-2 text-primary">{r.normalized.sell_price}</td>
                      <td className="num-tabular px-3 py-2">{r.normalized.stock_quantity}</td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {r.errors.length > 0 ? (
                          <span className="font-semibold text-destructive">{r.errors.join(' · ')}</span>
                        ) : r.warnings.length > 0 ? (
                          <span className="text-warning">{r.warnings.join(' · ')}</span>
                        ) : (
                          'جاهز'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 border-t border-border pt-4">
              <button type="button" disabled={busy} onClick={() => setPreview(null)} className={SECONDARY_BTN_CLS}>
                العودة لربط الأعمدة
              </button>
              <GlowButton disabled={busy || preview.summary.valid === 0} onClick={confirmImport}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                تأكيد استيراد {number(preview.summary.valid)} صف صالح
              </GlowButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AddProductTab({ onProductChanged }) {
  const [mode, setMode] = useState('scan'); // scan | full | import
  const [fullSuccess, setFullSuccess] = useState('');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          <button type="button" onClick={() => setMode('scan')} className={segmentBtnCls(mode === 'scan')}>
            <Barcode className="h-4 w-4" strokeWidth={1.75} /> المسح المتواصل (الأسرع)
          </button>
          <button type="button" onClick={() => setMode('full')} className={segmentBtnCls(mode === 'full')}>
            <PackagePlus className="h-4 w-4" strokeWidth={1.75} /> النموذج الكامل
          </button>
          <button type="button" onClick={() => setMode('import')} className={segmentBtnCls(mode === 'import')}>
            <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} /> استيراد Excel / CSV
          </button>
        </div>
      </div>

      {mode === 'scan' && <ContinuousScanMode onChanged={onProductChanged} />}

      {mode === 'full' && (
        <div className={`${CARD_CLS} p-4`}>
          <h3 className="mb-1 text-base font-bold text-foreground">إضافة منتج جديد (النموذج الكامل)</h3>
          <p className="mb-4 text-xs text-muted-foreground">الحقول المطلوبة فقط: اسم المنتج وسعر البيع. الحقول المتقدمة مطوية أدناه.</p>
          {fullSuccess && (
            <div className={`mb-4 ${ALERT_SUCCESS_CLS}`}>
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{fullSuccess}</span>
            </div>
          )}
          <ProductFormFields
            embedded
            onSaved={(saved) => {
              setFullSuccess(`تم حفظ المنتج "${saved.name}" بنجاح.`);
              onProductChanged?.();
            }}
          />
        </div>
      )}

      {mode === 'import' && <ImportSpreadsheetSection onImported={onProductChanged} />}
    </div>
  );
}
