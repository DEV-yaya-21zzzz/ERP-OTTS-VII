import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Megaphone,
  Percent,
  Plus,
  Printer,
  RefreshCw,
  Tag,
  Trash2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { encodeCode128B } from '../../lib/barcode128';
import { encodeEan13Bits, isValidEan13 } from '../../lib/ean13';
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

const LABEL_PRESETS = [
  { id: 'label_40x30', label: '40×30 مم', w: 40, h: 30 },
  { id: 'label_50x30', label: '50×30 مم', w: 50, h: 30 },
  { id: 'label_58x30', label: '58×30 مم', w: 58, h: 30 },
  { id: 'label_58x40', label: '58×40 مم', w: 58, h: 40 },
  { id: 'custom', label: 'مقاس مخصص', w: 50, h: 30 },
  { id: 'a4', label: 'ورقة A4 (24 ملصق)', w: 63, h: 34 },
];

function BarcodePreviewSvg({ code, width = 180, height = 42 }) {
  const clean = String(code || '').trim() || '000000';
  const ean = isValidEan13(clean) ? encodeEan13Bits(clean) : null;

  if (ean) {
    const bits = ean.bits;
    return (
      <div className="flex flex-col items-center">
        <svg viewBox={`0 0 ${bits.length} 36`} style={{ width, height }} className="max-w-full" aria-label={ean.text}>
          {Array.from(bits).map((b, i) =>
            b === '1' ? (
              <rect
                key={i}
                x={i}
                y={0}
                width={1.05}
                height={i < 3 || (i >= 45 && i < 50) || i >= 92 ? 36 : 31}
                fill="#0B0F0D"
              />
            ) : null
          )}
        </svg>
        <span className="num-tabular font-mono text-[10px] tracking-wider text-black" dir="ltr">
          {ean.text}
        </span>
      </div>
    );
  }

  const encoded = encodeCode128B(clean);
  let x = 0;
  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${encoded.totalModules} 34`} style={{ width, height }} className="max-w-full" aria-label={encoded.text}>
        {encoded.widths.map((w, idx) => {
          const curX = x;
          x += w;
          return idx % 2 === 0 ? <rect key={idx} x={curX} y={0} width={w} height={34} fill="#0B0F0D" /> : null;
        })}
      </svg>
      <span className="num-tabular font-mono text-[10px] text-black" dir="ltr">
        {encoded.text}
      </span>
    </div>
  );
}

function LabelsGeneratorSubView({ products, onChanged }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState({});
  const [paper, setPaper] = useState('label_58x40');
  const [customW, setCustomW] = useState(50);
  const [customH, setCustomH] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products.slice(0, 60);
    return products
      .filter((p) => p.name.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q))
      .slice(0, 60);
  }, [products, search]);

  const noBarcodeCount = useMemo(
    () => products.filter((p) => !p.barcode || !String(p.barcode).trim()).length,
    [products]
  );

  const chosenProducts = useMemo(
    () =>
      Object.entries(selected)
        .filter(([, qty]) => Number(qty) > 0)
        .map(([id, qty]) => ({ product: products.find((p) => p.id === id), qty: Number(qty) }))
        .filter((x) => x.product),
    [selected, products]
  );

  const totalLabels = chosenProducts.reduce((s, x) => s + x.qty, 0);
  const preset = LABEL_PRESETS.find((p) => p.id === paper) || LABEL_PRESETS[2];
  const previewWmm = paper === 'custom' ? Math.max(20, Math.min(150, Number(customW) || 50)) : preset.w;
  const previewHmm = paper === 'custom' ? Math.max(15, Math.min(150, Number(customH) || 30)) : preset.h;
  const sampleProduct = chosenProducts[0]?.product || filtered[0] || null;

  const toggleProduct = (p) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[p.id]) delete next[p.id];
      else next[p.id] = 1;
      return next;
    });
  };

  const generateMissingBarcodes = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.products.generateBarcodes(null);
      setNotice(`تم توليد ${number(res.count)} باركود داخلي EAN-13 (يبدأ بـ 2) دون تكرار.`);
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const printDirect = async () => {
    if (chosenProducts.length === 0) {
      setError('اختر منتجاً واحداً على الأقل لطباعة الملصقات.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const items = chosenProducts.map((x) => ({
        product_id: x.product.id,
        quantity: Math.min(200, Math.round(x.qty)),
      }));
      const job = await api.print.printLabels({
        items,
        paperSize: paper,
        ...(paper === 'custom' ? { widthMm: Number(customW) || 50, heightMm: Number(customH) || 30 } : {}),
      });
      setNotice(`تم إرسال ${number(totalLabels)} ملصق مباشرة إلى الطابعة (${job.printer_target || job.engine}).`);
    } catch (err) {
      setError(err.message || 'تعذرت الطباعة المباشرة للملصقات');
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async () => {
    if (chosenProducts.length === 0) {
      setError('اختر منتجاً واحداً على الأقل لطباعة الملصقات.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const spec = chosenProducts.map((x) => `${x.product.id}:${Math.min(200, Math.round(x.qty))}`).join(',');
      const url = api.print.labelsPdfUrl(spec, paper, true, paper === 'custom' ? { widthMm: customW, heightMm: customH } : {});
      await api.print.downloadPdf(url, `barcode-labels-${paper}.pdf`);
      setNotice(`تم تجهيز ملف PDF لـ ${number(totalLabels)} ملصق بالسعر الفعلي المطابق لنقطة البيع.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {error && <div className={ALERT_ERROR_CLS}><AlertTriangle className="h-4 w-4 shrink-0" /><span>{error}</span></div>}
      {notice && <div className={ALERT_SUCCESS_CLS}><CheckCircle2 className="h-4 w-4 shrink-0" /><span>{notice}</span></div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={`${CARD_CLS} space-y-4 p-4 lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-foreground">اختيار المنتجات والنسخ</h3>
            {noBarcodeCount > 0 && (
              <button type="button" disabled={busy} onClick={generateMissingBarcodes} className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1 text-xs`}>
                توليد باركود EAN-13 ({number(noBarcodeCount)} بدون باركود)
              </button>
            )}
          </div>

          <GlowSearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم أو الباركود…" />

          <div className="max-h-96 divide-y divide-border overflow-y-auto rounded-[var(--radius-control)] border border-border">
            {filtered.map((p) => {
              const qty = selected[p.id] || 0;
              return (
                <div key={p.id} className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm ${qty > 0 ? 'bg-accent/50' : 'bg-card'}`}>
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input type="checkbox" checked={qty > 0} onChange={() => toggleProduct(p)} className="h-4 w-4 shrink-0 accent-primary" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{p.name}</p>
                      <p className="num-tabular flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono" dir="ltr">{p.barcode || 'بدون باركود'}</span>
                        <span className="font-semibold text-primary">{currency(p.effective_sell_price ?? p.sell_price)}</span>
                        {p.active_promo && <span className={BADGE_DANGER_CLS}>عرض -{p.active_promo.discount_percent}%</span>}
                      </p>
                    </div>
                  </label>
                  {qty > 0 && (
                    <input
                      type="number"
                      min="1"
                      max="200"
                      value={qty}
                      onChange={(e) => setSelected({ ...selected, [p.id]: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                      className={`${INPUT_CLS} num-tabular min-h-8 w-16 px-2 py-1 text-center text-xs`}
                      aria-label="عدد النسخ"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className={`${CARD_CLS} space-y-5 p-4 lg:col-span-5`}>
          <div>
            <label className={LABEL_CLS}>مقاس الملصق</label>
            <div className="grid grid-cols-2 gap-2">
              {LABEL_PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => setPaper(pr.id)}
                  className={`min-h-10 rounded-[var(--radius-control)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    paper === pr.id
                      ? 'border-primary bg-accent text-accent-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>
            {paper === 'custom' && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">العرض (مم)</label>
                  <input type="number" min="20" max="150" value={customW} onChange={(e) => setCustomW(e.target.value)} className={`${INPUT_CLS} num-tabular min-h-9 text-xs`} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">الارتفاع (مم)</label>
                  <input type="number" min="15" max="150" value={customH} onChange={(e) => setCustomH(e.target.value)} className={`${INPUT_CLS} num-tabular min-h-9 text-xs`} />
                </div>
              </div>
            )}
          </div>

          {/* True-proportion Label Preview */}
          <div>
            <label className={LABEL_CLS}>معاينة بالحجم النسبي الحقيقي ({previewWmm}×{previewHmm} مم)</label>
            <div className="flex items-center justify-center rounded-[var(--radius-control)] border border-dashed border-border bg-transparent p-4">
              {sampleProduct ? (
                <div
                  className="flex flex-col justify-between overflow-hidden rounded border border-neutral-300 bg-white p-2 text-black shadow-sm"
                  style={{
                    width: `${Math.min(280, Math.round(previewWmm * 3.8))}px`,
                    minHeight: `${Math.max(96, Math.round(previewHmm * 3.8))}px`,
                  }}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[10px] font-bold text-neutral-600">ERP-OTTS</span>
                    <span className="num-tabular shrink-0 text-sm font-black text-[#0F2A1D]">
                      {currency(sampleProduct.effective_sell_price ?? sampleProduct.sell_price)}
                    </span>
                  </div>
                  {sampleProduct.active_promo && (
                    <p className="num-tabular text-end text-[9px] font-semibold text-[#A63226] line-through">
                      {currency(sampleProduct.sell_price)}
                    </p>
                  )}
                  <p className="truncate text-center text-xs font-semibold text-black">{sampleProduct.name}</p>
                  <BarcodePreviewSvg
                    code={sampleProduct.barcode || sampleProduct.sku || sampleProduct.id.slice(0, 8)}
                    width={Math.min(220, Math.round(previewWmm * 3.1))}
                    height={34}
                  />
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">اختر منتجاً للمعاينة</p>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              مصدر حقيقة واحد: السعر الظاهر على الملصق يطابق تماماً السعر المطبق في نقطة البيع (POS) بما فيها العروض النشطة.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <GlowButton onClick={printDirect} disabled={busy || totalLabels === 0} className="w-full">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" strokeWidth={1.75} />}
              طباعة مباشرة ({number(totalLabels)} ملصق)
            </GlowButton>
            <button
              type="button"
              onClick={downloadPdf}
              disabled={busy || totalLabels === 0}
              className={`${SECONDARY_BTN_CLS} w-full justify-center`}
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              توليد وتحميل PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PromotionsAndPostersSubView({ products, onChanged }) {
  const [promos, setPromos] = useState([]);
  const [selectedProdId, setSelectedProdId] = useState('');
  const [headline, setHeadline] = useState('عرض خاص لفترة محدودة');
  const [promoPrice, setPromoPrice] = useState('');
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [endsAt, setEndsAt] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [posterSize, setPosterSize] = useState('a4');
  const [posterTpl, setPosterTpl] = useState('otts');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadPromos = useCallback(async () => {
    try {
      setPromos(await api.inventory.promotions());
    } catch {
      setPromos([]);
    }
  }, []);

  useEffect(() => { loadPromos(); }, [loadPromos]);

  const activeProd = products.find((p) => p.id === selectedProdId) || null;
  const oldPriceNum = Number(activeProd?.sell_price || 0);
  const newPriceNum = Number(promoPrice || 0);
  const calcDiscount =
    oldPriceNum > 0 && newPriceNum > 0 && newPriceNum < oldPriceNum
      ? Math.round(((oldPriceNum - newPriceNum) / oldPriceNum) * 100)
      : 0;

  const createPromo = async (e) => {
    e.preventDefault();
    if (!activeProd) { setError('اختر منتجاً أولاً'); return; }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api.inventory.createPromotion({
        product_id: activeProd.id,
        title: headline.trim(),
        promo_price: Number(promoPrice),
        starts_at: startsAt,
        ends_at: endsAt,
      });
      setNotice('تم حفظ العرض! سيُطبَّق تلقائياً في POS والملصقات حتى تاريخ الانتهاء، وأُضيف المنتج لقائمة إعادة الطباعة.');
      await loadPromos();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const deletePromo = async (id) => {
    try {
      await api.inventory.deletePromotion(id);
      await loadPromos();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const downloadPoster = async (productId = selectedProdId, extra = {}) => {
    if (!productId) { setError('اختر منتجاً أولاً لتوليد البوستر'); return; }
    setBusy(true);
    setError('');
    try {
      const url = api.print.promoPosterPdfUrl({
        productId,
        paper: posterSize,
        template: posterTpl,
        headline: extra.headline ?? headline,
        promoPrice: extra.promoPrice ?? (promoPrice || undefined),
        endsAt: extra.endsAt ?? endsAt,
      }, true);
      await api.print.downloadPdf(url, `promo-poster-${posterSize}.pdf`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {error && <div className={ALERT_ERROR_CLS}><AlertTriangle className="h-4 w-4 shrink-0" /><span>{error}</span></div>}
      {notice && <div className={ALERT_SUCCESS_CLS}><CheckCircle2 className="h-4 w-4 shrink-0" /><span>{notice}</span></div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form onSubmit={createPromo} className={`${CARD_CLS} space-y-4 p-4 lg:col-span-6`}>
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
            إنشاء عرض وتوليد بوستر (A4 / A5)
          </h3>

          <div>
            <label className={LABEL_CLS}>المنتج *</label>
            <select
              required
              value={selectedProdId}
              onChange={(e) => {
                setSelectedProdId(e.target.value);
                const found = products.find((p) => p.id === e.target.value);
                if (found) setPromoPrice(String(Math.round(found.sell_price * 0.85)));
              }}
              className={INPUT_CLS}
            >
              <option value="">اختر منتجاً…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({currency(p.sell_price)})</option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL_CLS}>عنوان العرض</label>
            <input value={headline} onChange={(e) => setHeadline(e.target.value)} className={INPUT_CLS} placeholder="تخفيض نهاية الأسبوع" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>سعر العرض الجديد (دج) *</label>
              <input required type="number" min="0" step="0.01" value={promoPrice} onChange={(e) => setPromoPrice(e.target.value)} className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div>
              <label className={LABEL_CLS}>نسبة التخفيض (تلقائي)</label>
              <div className="flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-control)] border border-border bg-muted/50 text-sm font-bold text-destructive">
                <Percent className="h-4 w-4" strokeWidth={1.75} /> {calcDiscount}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>تاريخ البداية</label>
              <input type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={INPUT_CLS} />
            </div>
            <div>
              <label className={LABEL_CLS}>تاريخ النهاية</label>
              <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={INPUT_CLS} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>حجم البوستر</label>
              <select value={posterSize} onChange={(e) => setPosterSize(e.target.value)} className={INPUT_CLS}>
                <option value="a4">A4 (جدار / واجهة)</option>
                <option value="a5">A5 (رف / طاولة)</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>قالب البوستر</label>
              <select value={posterTpl} onChange={(e) => setPosterTpl(e.target.value)} className={INPUT_CLS}>
                <option value="otts">OTTS Forest & Lime</option>
                <option value="bold">أحمر ترويجي بارز</option>
                <option value="minimal">أبيض وأسود مبسط</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <GlowButton type="submit" disabled={busy || !activeProd}>
              <Plus className="h-4 w-4" /> تفعيل العرض (POS + ملصقات)
            </GlowButton>
            <button type="button" disabled={busy || !activeProd} onClick={() => downloadPoster()} className={SECONDARY_BTN_CLS}>
              <Download className="h-4 w-4" /> تنزيل البوستر PDF
            </button>
          </div>
        </form>

        {/* Live Poster Preview */}
        <div className={`${CARD_CLS} flex flex-col items-center justify-center p-4 lg:col-span-6`}>
          <p className="mb-3 self-start text-xs font-bold text-muted-foreground">معاينة البوستر ({posterSize.toUpperCase()})</p>
          <div
            className="flex w-full max-w-[310px] flex-col overflow-hidden rounded-[var(--radius-card)] border border-border shadow-md"
            style={{
              aspectRatio: posterSize === 'a5' ? '148/210' : '210/297',
              background: posterTpl === 'otts' ? '#F7F5EF' : '#FFFFFF',
            }}
          >
            <div
              className="px-4 py-4 text-center"
              style={{
                background: posterTpl === 'otts' ? '#0F2A1D' : posterTpl === 'bold' ? '#A63226' : '#FFFFFF',
                borderBottom: `4px solid ${posterTpl === 'otts' ? '#B6E04A' : posterTpl === 'bold' ? '#E8C07A' : '#0F2A1D'}`,
              }}
            >
              <p className={`text-[10px] font-bold ${posterTpl === 'minimal' ? 'text-[#0F2A1D]' : 'text-[#F7F5EF]'}`}>ERP-OTTS</p>
              <p className={`mt-1 text-base font-black ${posterTpl === 'otts' ? 'text-[#B6E04A]' : posterTpl === 'bold' ? 'text-[#E8C07A]' : 'text-[#0F2A1D]'}`}>
                {headline || 'عرض خاص'}
              </p>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center">
              {calcDiscount > 0 && (
                <span className="rounded px-3 py-1 text-lg font-black" style={{ background: posterTpl === 'otts' ? '#0F2A1D' : '#A63226', color: posterTpl === 'otts' ? '#B6E04A' : '#FFFFFF' }}>
                  -{calcDiscount}%
                </span>
              )}
              <p className="line-clamp-2 text-lg font-black text-[#0B0F0D]">{activeProd?.name || 'اسم المنتج'}</p>
              <div className="w-full rounded-[var(--radius-control)] border-2 border-[#1F5A3A] bg-white p-3">
                {oldPriceNum > 0 && calcDiscount > 0 && (
                  <p className="num-tabular text-sm text-neutral-400 line-through">{currency(oldPriceNum)}</p>
                )}
                <p className="num-tabular text-2xl font-black text-[#1F5A3A]">
                  {currency(newPriceNum || oldPriceNum || 0)}
                </p>
              </div>
              {endsAt && <p className="text-xs font-bold text-[#A63226]">صالح حتى: {endsAt}</p>}
            </div>
          </div>
        </div>
      </div>

      {/* Promotions list */}
      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="border-b border-border px-5 py-3">
          <h4 className="text-sm font-bold text-foreground">العروض المسجلة (تُطبَّق وتنتهي تلقائياً في POS)</h4>
        </div>
        {promos.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">لا توجد عروض مسجلة بعد.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-start text-xs">
              <thead className="border-b border-border bg-muted/60 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">المنتج</th>
                  <th className="px-4 py-2.5 font-semibold">السعر الأصلي ← العرض</th>
                  <th className="px-4 py-2.5 font-semibold">الفترة</th>
                  <th className="px-4 py-2.5 font-semibold">الحالة</th>
                  <th className="px-4 py-2.5 text-end font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {promos.map((pr) => (
                  <tr key={pr.id}>
                    <td className="px-4 py-2.5 font-semibold text-foreground">{pr.product_name}</td>
                    <td className="num-tabular px-4 py-2.5">
                      <span className="text-muted-foreground line-through">{currency(pr.original_price)}</span> →{' '}
                      <strong className="text-primary">{currency(pr.promo_price)}</strong> (-{pr.discount_percent}%)
                    </td>
                    <td className="num-tabular px-4 py-2.5 text-muted-foreground">{pr.starts_at} → {pr.ends_at}</td>
                    <td className="px-4 py-2.5">
                      {pr.state === 'active' ? <span className={BADGE_SUCCESS_CLS}>نشط الآن</span> : pr.state === 'upcoming' ? <span className={BADGE_WARNING_CLS}>قادم</span> : <span className={BADGE_NEUTRAL_CLS}>منتهي</span>}
                    </td>
                    <td className="px-4 py-2.5 text-end">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => downloadPoster(pr.product_id, { headline: pr.title, promoPrice: pr.promo_price, endsAt: pr.ends_at })}
                          className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                        >
                          <Download className="h-3.5 w-3.5" /> بوستر
                        </button>
                        <button type="button" onClick={() => deletePromo(pr.id)} className="rounded-[var(--radius-control)] p-1.5 text-destructive hover:bg-[var(--destructive-soft)]" aria-label="حذف العرض">
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const REPRINT_REASON_LABELS = {
  price_change: 'تغيير سعر البيع',
  promotion_started: 'بداية عرض ترويجي',
  promotion_updated: 'تعديل عرض ترويجي',
  promotion_ended: 'نهاية عرض ترويجي',
  import_price_change: 'تحديث سعر بالاستيراد',
};

function ReprintQueueSubView({ onChanged }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.inventory.reprints('pending'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const printAll = async () => {
    if (rows.length === 0) return;
    setError('');
    try {
      const spec = rows.map((r) => `${r.product_id}:1`).join(',');
      await api.print.downloadPdf(api.print.labelsPdfUrl(spec, 'label_58x40', true), 'reprint-labels.pdf');
      await api.inventory.markReprintsPrinted(rows.map((r) => r.id));
      setNotice('تم تنزيل الملصقات المحدّثة وتحديث حالة القائمة.');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const dismissOne = async (id) => {
    try {
      await api.inventory.dismissReprints([id]);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
      {notice && <div className={ALERT_SUCCESS_CLS}>{notice}</div>}

      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div>
          <h3 className="text-sm font-bold text-foreground">ملصقات يجب إعادة طباعتها بعد تغيير السعر</h3>
          <p className="text-xs text-muted-foreground">أي تعديل في سعر البيع أو العروض يضيف المنتج تلقائياً إلى هذه القائمة.</p>
        </div>
        {rows.length > 0 && (
          <GlowButton onClick={printAll}>
            <Download className="h-4 w-4" strokeWidth={1.75} /> طباعة الكل ({number(rows.length)}) وتحديد كمطبوع
          </GlowButton>
        )}
      </div>

      {loading ? (
        <div className={`${CARD_CLS} py-12 text-center text-sm text-muted-foreground`}>جارٍ التحميل…</div>
      ) : rows.length === 0 ? (
        <div className={`${CARD_CLS} py-12 text-center text-sm text-muted-foreground`}>
          <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-success" strokeWidth={1.75} />
          كل الملصقات مطابقة للأسعار الحالية — لا توجد عناصر بانتظار إعادة الطباعة.
        </div>
      ) : (
        <div className={`${CARD_CLS} overflow-x-auto`}>
          <table className="w-full min-w-[680px] text-start text-sm">
            <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">المنتج</th>
                <th className="px-4 py-3 font-semibold">السعر السابق ← الجديد</th>
                <th className="px-4 py-3 font-semibold">السبب</th>
                <th className="px-4 py-3 font-semibold">التاريخ</th>
                <th className="px-4 py-3 text-end font-semibold">إزالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold text-foreground">{r.product_name}</td>
                  <td className="num-tabular px-4 py-3">
                    <span className="text-muted-foreground line-through">{currency(r.old_price)}</span> →{' '}
                    <strong className="text-primary">{currency(r.new_price)}</strong>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{REPRINT_REASON_LABELS[r.reason] || r.reason}</td>
                  <td className="num-tabular px-4 py-3 text-xs text-muted-foreground">{r.created_at}</td>
                  <td className="px-4 py-3 text-end">
                    <button type="button" onClick={() => dismissOne(r.id)} className="text-xs font-semibold text-muted-foreground hover:text-destructive">
                      تجاهل
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function PrintLabelsTab({ onChanged }) {
  const [sub, setSub] = useState('labels'); // labels | posters | reprints
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reprintCount, setReprintCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, meta] = await Promise.all([
        api.products.list({ includeFrozen: '0' }),
        api.products.meta(),
      ]);
      setProducts(Array.isArray(prods) ? prods : []);
      setReprintCount(meta?.pendingReprints || 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleChanged = () => {
    load();
    onChanged?.();
  };

  return (
    <div className="space-y-5">
      <div className={SEGMENT_WRAP_CLS}>
        <button type="button" onClick={() => setSub('labels')} className={segmentBtnCls(sub === 'labels')}>
          <Tag className="h-4 w-4" strokeWidth={1.75} /> ملصقات الأسعار والباركود
        </button>
        <button type="button" onClick={() => setSub('posters')} className={segmentBtnCls(sub === 'posters')}>
          <Megaphone className="h-4 w-4" strokeWidth={1.75} /> العروض وبوسترات A4/A5
        </button>
        <button type="button" onClick={() => setSub('reprints')} className={segmentBtnCls(sub === 'reprints')}>
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} /> إعادة طباعة الأسعار {reprintCount > 0 ? `(${number(reprintCount)})` : ''}
        </button>
      </div>

      {loading ? (
        <div className={`${CARD_CLS} py-16 text-center text-sm text-muted-foreground`}>جارٍ تحميل المنتجات…</div>
      ) : (
        <>
          {sub === 'labels' && <LabelsGeneratorSubView products={products} onChanged={handleChanged} />}
          {sub === 'posters' && <PromotionsAndPostersSubView products={products} onChanged={handleChanged} />}
          {sub === 'reprints' && <ReprintQueueSubView onChanged={handleChanged} />}
        </>
      )}
    </div>
  );
}
