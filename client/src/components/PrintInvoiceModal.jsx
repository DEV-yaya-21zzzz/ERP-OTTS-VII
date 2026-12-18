import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ChevronUp,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import {
  middleEllipsis,
  openPathInExplorer,
  pickInvoicesDirectory,
  resolveDefaultInvoicesPath,
} from '../lib/invoicesFolder';
import './PrintInvoiceModal.css';

const PRINT_PREFS_KEY = 'erp-otts:print-modal-prefs-v2';

// Paper dimensions at 96 DPI (width x height in CSS px)
const PAPER_SPECS = {
  a4: { label: 'A4', width: 794, height: 1123, thermal: false, defaultMarginMm: 10 },
  a5: { label: 'A5', width: 559, height: 794, thermal: false, defaultMarginMm: 10 },
  a6: { label: 'A6', width: 397, height: 559, thermal: false, defaultMarginMm: 10 },
  letter: { label: 'Letter', width: 816, height: 1056, thermal: false, defaultMarginMm: 10 },
  thermal_80: { label: '80mm', width: 302, height: null, thermal: true, defaultMarginMm: 3 },
  thermal_58: { label: '58mm', width: 219, height: null, thermal: true, defaultMarginMm: 3 },
};

function mmToPx96(mm) {
  return Math.round((Number(mm) || 0) * (96 / 25.4));
}

function normalizePaperSize(val) {
  const clean = String(val || '').trim().toLowerCase();
  if (clean === 'thermal' || clean === '80mm') return 'thermal_80';
  if (clean === '58mm') return 'thermal_58';
  if (PAPER_SPECS[clean]) return clean;
  return 'thermal_80';
}

function loadLocalPrefs() {
  try {
    const raw = localStorage.getItem(PRINT_PREFS_KEY);
    if (raw) return JSON.parse(raw);
    const legacy = localStorage.getItem('erp-otts:print-size');
    if (legacy) return { paperSize: normalizePaperSize(legacy) };
  } catch {
    /* ignore storage errors */
  }
  return {};
}

function collectDocumentStylesText() {
  const chunks = [];
  for (const sheet of Array.from(document.styleSheets || [])) {
    try {
      const rules = sheet.cssRules;
      if (rules) {
        chunks.push(Array.from(rules).map((r) => r.cssText).join('\n'));
      }
    } catch {
      /* ignore cross-origin stylesheets */
    }
  }
  return chunks.join('\n');
}

function buildStandalonePaperHtml({ innerHtml, widthPx, dir, docStyles }) {
  return `<!doctype html>
<html dir="${dir}">
<head>
  <meta charset="utf-8" />
  <style>
    ${docStyles}
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #0f172a !important;
      width: ${widthPx}px !important;
    }
    .pim-margin-guide { display: none !important; }
  </style>
</head>
<body>
  <div style="width:${widthPx}px;background:#ffffff;color:#0f172a;overflow:hidden;">
    ${innerHtml}
  </div>
</body>
</html>`;
}

async function renderHtmlViaBrowserCanvasFallback(htmlString, widthPx, heightPx) {
  const w = Math.max(160, Math.round(widthPx));
  const h = Math.max(160, Math.round(heightPx));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <foreignObject width="100%" height="100%">
      <div xmlns="http://www.w3.org/1999/xhtml">${htmlString}</div>
    </foreignObject>
  </svg>`;
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function InvoiceDoc({ invoice, items, size, marginsPx, contentScale }) {
  const { settings } = useSettings();
  const { store } = useAuth();
  const storeName = settings.storeName || store?.store_name || 'ERP-OTTS';
  const storeLogo = settings.storeLogo || store?.store_logo || '';
  const storePhone = settings.phone || store?.phone || '';
  const fullAddress = [
    settings.address || store?.address,
    settings.commune || store?.commune,
    settings.wilaya || store?.wilaya,
  ]
    .filter(Boolean)
    .join('، ');
  const taxId = settings.taxId || store?.tax_id || '';
  const rc = settings.rc || store?.rc || '';
  const nis = settings.nis || store?.nis || '';
  const ai = settings.ai || store?.ai || '';
  const email = settings.email || store?.email || '';
  const website = settings.website || store?.website || '';
  const legalForm = settings.legalForm || store?.legal_form || '';
  const capitalSocial = settings.capitalSocial || store?.capital_social || '';
  const receiptFooter = settings.receiptFooter || store?.receipt_footer || '';

  const spec = PAPER_SPECS[size] || PAPER_SPECS.thermal_80;
  const thermal = spec.thermal;
  const isCompact = !thermal && size === 'a6';
  const isReturn = invoice.doc_type === 'return';
  const hasCustomerBlock = !!(invoice.customer_name || invoice.shipping_address);
  const deliveryFee = Number(invoice.delivery_fee) || 0;
  const goodsTotal = Number(invoice.total_sell_amount) || 0;
  const taxAmount = Number(invoice.tax_amount) || 0;
  const taxRate = Number(invoice.tax_rate) || 0;
  const timbreAmount = Number(invoice.timbre_amount) || 0;
  const creditAmount = Number(invoice.credit_amount) || 0;
  const discount = Number(invoice.discount_amount) || 0;
  const paymentLabel =
    {
      cash: 'نقداً',
      card: 'بطاقة بنكية',
      baridimob: 'بريدي موب',
      cheque: 'شيك',
      credit: 'آجل (كارني)',
    }[invoice.payment_method] || 'نقداً';

  const brandLogos = [...new Set(items.map((it) => it.brand_logo).filter(Boolean))];
  const singleBrandLogo = brandLogos.length === 1 ? brandLogos[0] : null;
  const singleBrandName = singleBrandLogo
    ? items.find((it) => it.brand_logo === singleBrandLogo)?.brand_name || null
    : null;
  const mixedBrands = items.length > 0 && brandLogos.length > 1;

  const displayTitle = invoice.display_name || invoice.invoice_number;

  return (
    <div
      dir="rtl"
      className="w-full text-slate-900"
      style={{
        paddingTop: `${marginsPx.top}px`,
        paddingRight: `${marginsPx.right}px`,
        paddingBottom: `${marginsPx.bottom}px`,
        paddingLeft: `${marginsPx.left}px`,
        transform: contentScale !== 1 ? `scale(${contentScale})` : undefined,
        transformOrigin: 'top center',
      }}
    >
      <div
        className={`flex items-start justify-between border-slate-900 ${
          thermal ? 'border-b pb-2' : 'border-b-2 pb-4'
        }`}
      >
        <div className={thermal ? 'text-[10px]' : isCompact ? 'text-[10px]' : 'text-xs'}>
          {storeLogo ? (
            <img
              src={storeLogo}
              alt={storeName}
              className={`mb-1 object-contain ${thermal ? 'h-8 w-8' : isCompact ? 'h-9 w-9' : 'h-12 w-12'}`}
            />
          ) : (
            <p
              className={`flex items-center gap-2 font-black ${
                thermal ? 'text-sm' : isCompact ? 'text-base' : 'text-2xl'
              }`}
            >
              <Boxes className={thermal ? 'h-4 w-4' : 'h-5 w-5'} strokeWidth={1.75} />
              {storeName}
            </p>
          )}
          {!thermal && legalForm && (
            <p className="text-[11px] text-slate-500">
              {legalForm}{capitalSocial ? ` · رأس المال: ${capitalSocial}` : ''}
            </p>
          )}
          {fullAddress && (
            <p className="text-[11px] text-slate-500">{fullAddress}</p>
          )}
          {storePhone && <p className="num-tabular text-[11px] text-slate-500">الهاتف: {storePhone}</p>}
          {!thermal && email && <p className="text-[11px] text-slate-500">{email}</p>}
          {!thermal && website && <p className="text-[11px] text-slate-500">{website}</p>}
          {!thermal && rc && <p className="num-tabular text-[11px] text-slate-500">RC: {rc}</p>}
          {!thermal && taxId && <p className="num-tabular text-[11px] text-slate-500">NIF: {taxId}</p>}
          {!thermal && nis && <p className="num-tabular text-[11px] text-slate-500">NIS: {nis}</p>}
          {!thermal && ai && <p className="num-tabular text-[11px] text-slate-500">AI: {ai}</p>}
        </div>

        {singleBrandLogo && (
          <div className={`flex flex-col items-center ${thermal ? 'px-1.5' : 'px-3'}`}>
            <img
              src={singleBrandLogo}
              alt={singleBrandName || 'العلامة التجارية'}
              className={`object-contain ${thermal ? 'h-8 w-8' : isCompact ? 'h-10 w-10' : 'h-14 w-14'}`}
            />
            {singleBrandName && (
              <p
                className={`mt-0.5 max-w-[90px] truncate text-center font-bold ${
                  thermal ? 'text-[9px]' : 'mt-1 max-w-[120px] text-xs'
                }`}
              >
                {singleBrandName}
              </p>
            )}
          </div>
        )}

        <div className={`text-end ${thermal ? 'text-[10px]' : isCompact ? 'text-xs' : 'text-sm'}`}>
          <p className={`font-bold ${thermal ? 'text-xs' : isCompact ? 'text-sm' : 'text-lg'}`}>
            {displayTitle}
          </p>
          <p className="num-tabular text-slate-500">{invoice.created_at}</p>
          <span
            className={`mt-1 inline-block rounded border border-slate-400 font-bold ${
              thermal ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-xs'
            }`}
          >
            {isReturn
              ? 'إشعار مرتجع'
              : invoice.shipping_address
                ? 'طلبية توصيل'
                : creditAmount > 0
                  ? 'بيع بالآجل'
                  : 'وصل بيع'}
          </span>
        </div>
      </div>

      {hasCustomerBlock && (
        <div
          className={`grid grid-cols-2 border border-slate-300 ${
            thermal ? 'mt-2 gap-1.5 p-1.5 text-[10px]' : isCompact ? 'mt-2 gap-2 p-2 text-xs' : 'mt-4 gap-4 p-3 text-sm'
          }`}
        >
          <div>
            <p className={`font-bold text-slate-500 ${thermal ? 'text-[9px]' : 'text-xs'}`}>
              الزبون
            </p>
            <p className={`font-bold ${thermal ? 'mt-0.5' : 'mt-1'}`}>{invoice.customer_name}</p>
            {invoice.customer_phone && (
              <p className="num-tabular text-slate-600">{invoice.customer_phone}</p>
            )}
            {invoice.shipping_address && (
              <p className="mt-0.5 text-slate-600">إلى: {invoice.shipping_address}</p>
            )}
          </div>
          {(invoice.delivery_company || invoice.tracking_number || deliveryFee > 0) && (
            <div>
              <p className={`font-bold text-slate-500 ${thermal ? 'text-[9px]' : 'text-xs'}`}>
                الشحن والتوصيل
              </p>
              {invoice.delivery_company && (
                <p className={`font-bold ${thermal ? 'mt-0.5' : 'mt-1'}`}>{invoice.delivery_company}</p>
              )}
              {invoice.tracking_number && (
                <p className="num-tabular font-mono text-xs text-slate-600">
                  التتبع: {invoice.tracking_number}
                </p>
              )}
              {deliveryFee > 0 && (
                <p className="num-tabular mt-0.5 text-slate-600">
                  التوصيل: {currency(deliveryFee)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <table className={`w-full ${thermal || isCompact ? 'mt-2 text-[10px]' : 'mt-4 text-sm'}`}>
        <thead>
          <tr
            className={`border-b border-slate-300 text-start text-slate-500 ${
              thermal || isCompact ? 'text-[9px]' : 'text-xs'
            }`}
          >
            <th className={thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}>#</th>
            <th className={thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}>الصنف</th>
            <th className={`text-end ${thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}`}>الكمية</th>
            <th className={`text-end ${thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}`}>
              {thermal || isCompact ? 'السعر' : 'سعر الوحدة'}
            </th>
            <th className={`text-end ${thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}`}>المجموع</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {items.map((it, i) => (
            <tr key={it.id || i}>
              <td className={`num-tabular ${thermal ? 'py-0.5' : 'py-2'}`}>{i + 1}</td>
              <td className={`font-medium ${thermal ? 'py-0.5' : 'py-2'}`}>
                <div className={`flex items-center ${thermal ? 'gap-1.5' : 'gap-2.5'}`}>
                  {mixedBrands && it.brand_logo && (
                    <img
                      src={it.brand_logo}
                      alt={it.brand_name || 'ماركة'}
                      className={`shrink-0 object-contain ${thermal ? 'h-5 w-5' : 'h-8 w-8'}`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate">{it.product_name || 'عنصر محذوف'}</p>
                    {mixedBrands && it.brand_name && (
                      <p className={`font-semibold text-slate-500 ${thermal ? 'text-[8px]' : 'text-xs'}`}>
                        {it.brand_name}
                      </p>
                    )}
                  </div>
                </div>
              </td>
              <td className={`num-tabular text-end ${thermal ? 'py-0.5' : 'py-2'}`}>{number(it.quantity)}</td>
              <td className={`num-tabular text-end ${thermal ? 'py-0.5' : 'py-2'}`}>
                {currency(it.unit_sell_price)}
              </td>
              <td className={`num-tabular text-end font-semibold ${thermal ? 'py-0.5' : 'py-2'}`}>
                {currency(it.unit_sell_price * it.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className={`flex justify-end ${thermal || isCompact ? 'mt-2' : 'mt-4'}`}>
        <div className={thermal ? 'w-44 space-y-0.5 text-[10px]' : isCompact ? 'w-48 space-y-0.5 text-xs' : 'w-64 space-y-1 text-sm'}>
          <div className="flex justify-between">
            <span className="text-slate-600">مجموع السلع</span>
            <span className="num-tabular">{currency(goodsTotal)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>التخفيض</span>
              <span className="num-tabular">−{currency(discount)}</span>
            </div>
          )}
          {taxAmount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span className="num-tabular">TVA ({taxRate}%)</span>
              <span className="num-tabular">{currency(taxAmount)}</span>
            </div>
          )}
          {timbreAmount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>الطابع الجبائي</span>
              <span className="num-tabular">{currency(timbreAmount)}</span>
            </div>
          )}
          {deliveryFee > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">رسوم التوصيل</span>
              <span className="num-tabular">{currency(deliveryFee)}</span>
            </div>
          )}
          <div
            className={`flex justify-between border-t border-slate-900 ${
              thermal ? 'pt-1' : 'border-t-2 pt-2'
            }`}
          >
            <span className="font-bold">الإجمالي النهائي</span>
            <span className={`num-tabular font-black ${thermal ? 'text-sm' : isCompact ? 'text-base' : 'text-lg'}`}>
              {currency(goodsTotal + taxAmount + timbreAmount + deliveryFee)}
            </span>
          </div>
          {creditAmount > 0 && (
            <div className="flex justify-between text-xs font-bold text-rose-700">
              <span>مسجّل كدين (آجل)</span>
              <span className="num-tabular">{currency(creditAmount)}</span>
            </div>
          )}
          {!thermal && (
            <>
              <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 text-xs text-slate-600">
                <span>الدفع</span>
                <span className="font-semibold">{paymentLabel}</span>
              </div>
              {invoice.amount_received != null && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>المبلغ المستلم</span>
                  <span className="num-tabular">{currency(invoice.amount_received)}</span>
                </div>
              )}
              {invoice.change_due != null && invoice.change_due > 0 && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>الباقي</span>
                  <span className="num-tabular">{currency(invoice.change_due)}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div
        className={`border-t border-slate-200 text-center text-slate-500 ${
          thermal ? 'mt-4 pt-1.5 text-[9px]' : 'mt-6 pt-3 text-xs'
        }`}
      >
        <p>{receiptFooter ? `${receiptFooter} — ${storeName}` : `شكراً لزيارتكم — ${storeName}`}</p>
        <p className="num-tabular mt-1 font-mono text-[8px] leading-tight text-slate-400" dir="ltr">
          Ref: {invoice.invoice_number}
          {invoice.serial_code ? ` · SN: ${invoice.serial_code}` : ''}
          {invoice.integrity_code ? ` · HMAC: ${invoice.integrity_code}` : ''}
        </p>
      </div>
    </div>
  );
}

export default function PrintInvoiceModal({ invoices, title, reportLabel = '', onClose }) {
  const { settings, persist } = useSettings();
  const { t } = useTranslation();

  const initialPrefs = useMemo(() => loadLocalPrefs(), []);
  const [hydratedInvoices, setHydratedInvoices] = useState(invoices || []);
  const [loadingDocs, setLoadingDocs] = useState(() =>
    (invoices || []).some((inv) => !Array.isArray(inv.items))
  );
  const [showSkeleton, setShowSkeleton] = useState(false);

  const [printers, setPrinters] = useState([]);
  const [selectedPrinter, setSelectedPrinter] = useState(initialPrefs.printerName ?? '');
  const [loadingPrinters, setLoadingPrinters] = useState(false);
  const [paperSize, setPaperSize] = useState(() => normalizePaperSize(initialPrefs.paperSize));
  const [orientation, setOrientation] = useState(
    initialPrefs.orientation === 'landscape' ? 'landscape' : 'portrait'
  );
  const [copies, setCopies] = useState(() =>
    Math.max(1, Math.min(99, Number(initialPrefs.copies) || 1))
  );
  const [marginsMode, setMarginsMode] = useState(
    ['default', 'none', 'custom'].includes(initialPrefs.marginsMode)
      ? initialPrefs.marginsMode
      : 'default'
  );
  const [customMarginsMm, setCustomMarginsMm] = useState(() => ({
    top: initialPrefs.customMarginsMm?.top ?? 10,
    right: initialPrefs.customMarginsMm?.right ?? 10,
    bottom: initialPrefs.customMarginsMm?.bottom ?? 10,
    left: initialPrefs.customMarginsMm?.left ?? 10,
  }));
  const [scaleMode, setScaleMode] = useState(
    ['fit', 'actual', 'custom'].includes(initialPrefs.scaleMode) ? initialPrefs.scaleMode : 'fit'
  );
  const [customScalePercent, setCustomScalePercent] = useState(() =>
    Math.max(25, Math.min(200, Number(initialPrefs.customScalePercent) || 100))
  );

  const [savePreview, setSavePreview] = useState(null);
  const [pendingOutsideFolder, setPendingOutsideFolder] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(''); // '' | 'print' | 'pdf' | 'png'
  const [statusFeedback, setStatusFeedback] = useState(null); // { type: 'success'|'warning'|'error', text, filePath?, showFolder? }

  const stageRef = useRef(null);
  const paperContentRef = useRef(null);
  const splitContainerRef = useRef(null);
  const [stageSize, setStageSize] = useState({ width: 580, height: 640 });
  const [measuredThermalHeight, setMeasuredThermalHeight] = useState(520);

  const spec = PAPER_SPECS[paperSize] || PAPER_SPECS.thermal_80;
  const isThermal = spec.thermal;
  const invoiceIds = useMemo(() => hydratedInvoices.map((inv) => inv.id), [hydratedInvoices]);
  const appDir = settings.language === 'fr' || settings.language === 'en' ? 'ltr' : 'rtl';

  // Delay skeleton indicator by 200ms as specified in Part A section 5
  useEffect(() => {
    if (!loadingDocs) {
      setShowSkeleton(false);
      return;
    }
    const timer = setTimeout(() => setShowSkeleton(true), 200);
    return () => clearTimeout(timer);
  }, [loadingDocs]);

  // Hydrate invoice line items when caller passed summary records without items
  useEffect(() => {
    let active = true;
    const list = invoices || [];
    const missingItems = list.some((inv) => !Array.isArray(inv.items));
    if (!missingItems) {
      setHydratedInvoices(list);
      setLoadingDocs(false);
      return;
    }
    setLoadingDocs(true);
    Promise.all(
      list.map((inv) =>
        Array.isArray(inv.items)
          ? Promise.resolve(inv)
          : api.invoices.get(inv.id).catch(() => ({ ...inv, items: [] }))
      )
    ).then((full) => {
      if (active) {
        setHydratedInvoices(full);
        setLoadingDocs(false);
      }
    });
    return () => {
      active = false;
    };
  }, [invoices]);

  // Persist local print preferences
  useEffect(() => {
    try {
      localStorage.setItem(
        PRINT_PREFS_KEY,
        JSON.stringify({
          printerName: selectedPrinter,
          paperSize,
          orientation,
          copies,
          marginsMode,
          customMarginsMm,
          scaleMode,
          customScalePercent,
        })
      );
    } catch {
      /* ignore */
    }
  }, [
    selectedPrinter,
    paperSize,
    orientation,
    copies,
    marginsMode,
    customMarginsMm,
    scaleMode,
    customScalePercent,
  ]);

  const fetchPrinters = useCallback(async () => {
    setLoadingPrinters(true);
    try {
      const [prnRes, srvPrintCfg] = await Promise.all([
        api.print.printers().catch(() => ({ printers: [] })),
        api.print.getSettings().catch(() => null),
      ]);
      const list = Array.isArray(prnRes?.printers) ? prnRes.printers : [];
      setPrinters(list);
      if (!selectedPrinter && srvPrintCfg?.printer_name) {
        setSelectedPrinter(srvPrintCfg.printer_name);
      }
    } finally {
      setLoadingPrinters(false);
    }
  }, [selectedPrinter]);

  useEffect(() => {
    fetchPrinters();
  }, [fetchPrinters]);

  // Sync expected save folder + filename preview whenever folder, invoiceIds, or reportLabel changes
  useEffect(() => {
    let active = true;
    api.print
      .previewSavePath({
        ids: invoiceIds,
        ext: '.pdf',
        reportLabel: reportLabel || title,
        folder: settings.invoicesFolder || '',
      })
      .then((res) => {
        if (active) setSavePreview(res);
      })
      .catch(() => {
        if (active) setSavePreview(null);
      });
    return () => {
      active = false;
    };
  }, [invoiceIds, reportLabel, settings.invoicesFolder, title]);

  // Observe preview stage container to scale paper cleanly with zero crop/overflow
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setStageSize({ width, height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure unscaled paper height when showing continuous thermal roll
  useEffect(() => {
    const el = paperContentRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateHeight = () => {
      const h = Math.max(240, el.scrollHeight || 320);
      setMeasuredThermalHeight(h);
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [paperSize, hydratedInvoices, marginsMode, customMarginsMm, scaleMode, customScalePercent]);

  // Close split dropdown menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onDocDown = (e) => {
      if (splitContainerRef.current && !splitContainerRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [menuOpen]);

  const effectiveOrientation = isThermal ? 'portrait' : orientation;
  const paperW =
    !isThermal && effectiveOrientation === 'landscape' ? spec.height : spec.width;
  const paperH = isThermal
    ? measuredThermalHeight
    : !isThermal && effectiveOrientation === 'landscape'
      ? spec.width
      : spec.height;

  const previewScale = isThermal
    ? Math.min(stageSize.width / paperW, 1)
    : Math.min(stageSize.width / paperW, stageSize.height / paperH, 1);
  const safeScale = Number.isFinite(previewScale) && previewScale > 0 ? previewScale : 0.4;

  const marginsPx = useMemo(() => {
    if (marginsMode === 'none') {
      return { top: 0, right: 0, bottom: 0, left: 0 };
    }
    if (marginsMode === 'custom') {
      return {
        top: mmToPx96(customMarginsMm.top),
        right: mmToPx96(customMarginsMm.right),
        bottom: mmToPx96(customMarginsMm.bottom),
        left: mmToPx96(customMarginsMm.left),
      };
    }
    const px = isThermal ? 11 : 38; // 10mm (38px) for sheets, 3mm (11px) for thermal
    return { top: px, right: px, bottom: px, left: px };
  }, [customMarginsMm, isThermal, marginsMode]);

  const contentScaleFactor = useMemo(() => {
    if (scaleMode === 'custom') {
      return Math.max(0.25, Math.min(2, customScalePercent / 100));
    }
    return 1;
  }, [customScalePercent, scaleMode]);

  const marginsPayload = useMemo(
    () =>
      marginsMode === 'custom'
        ? { mode: 'custom', ...customMarginsMm }
        : { mode: marginsMode },
    [customMarginsMm, marginsMode]
  );

  const scalePayload = useMemo(
    () =>
      scaleMode === 'custom'
        ? { mode: 'custom', percent: customScalePercent }
        : { mode: scaleMode },
    [customScalePercent, scaleMode]
  );

  const handlePrint = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('print');
    setMenuOpen(false);
    setStatusFeedback(null);
    try {
      const job = await api.print.printInvoices({
        invoiceIds,
        paperSize,
        printerName: selectedPrinter || undefined,
        copies,
        orientation: effectiveOrientation,
        margins: marginsPayload,
        scale: scalePayload,
        lang: settings.invoiceDocLang || 'ar',
        title: title || undefined,
      });
      setStatusFeedback({
        type: 'success',
        text: `${job.engine} (${job.printer_target})`,
      });
    } catch (err) {
      setStatusFeedback({
        type: 'error',
        text: err.message || 'Print failed',
      });
    } finally {
      setBusyAction('');
    }
  }, [
    busyAction,
    copies,
    effectiveOrientation,
    invoiceIds,
    marginsPayload,
    paperSize,
    scalePayload,
    selectedPrinter,
    settings.invoiceDocLang,
    title,
  ]);

  const handleDownloadPdf = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('pdf');
    setMenuOpen(false);
    setStatusFeedback(null);
    try {
      const res = await api.print.exportDocument({
        invoiceIds,
        format: 'pdf',
        paperSize,
        lang: settings.invoiceDocLang || 'ar',
        orientation: effectiveOrientation,
        margins: marginsPayload,
        scale: scalePayload,
        reportLabel: reportLabel || title || '',
        folderOverride: settings.invoicesFolder || '',
      });
      setStatusFeedback({
        type: res.usedFallback ? 'warning' : 'success',
        text: res.usedFallback
          ? `${t('settings.printer.dialog.fallbackUsed')} (${res.fileName})`
          : `${t('settings.printer.dialog.savedToFolder')} ${res.fileName}`,
        filePath: res.filePath,
        showFolder: Boolean(window.electronApp?.showInFolder),
      });
    } catch (err) {
      setStatusFeedback({
        type: 'error',
        text: err.message || 'Export PDF failed',
        filePath: savePreview?.targetDir,
        showFolder: Boolean(window.electronApp?.showInFolder && savePreview?.targetDir),
      });
    } finally {
      setBusyAction('');
    }
  }, [
    busyAction,
    effectiveOrientation,
    invoiceIds,
    marginsPayload,
    paperSize,
    reportLabel,
    savePreview?.targetDir,
    scalePayload,
    settings.invoiceDocLang,
    settings.invoicesFolder,
    t,
    title,
  ]);

  const handleDownloadImage = useCallback(async () => {
    if (busyAction || !paperContentRef.current) return;
    setBusyAction('png');
    setMenuOpen(false);
    setStatusFeedback(null);
    try {
      const docStyles = collectDocumentStylesText();
      const html = buildStandalonePaperHtml({
        innerHtml: paperContentRef.current.innerHTML,
        widthPx: paperW,
        dir: 'rtl',
        docStyles,
      });

      let pngBase64 = '';
      if (window.electronApp?.renderHtmlToPng) {
        const captured = await window.electronApp.renderHtmlToPng({
          html,
          widthPx: paperW,
          heightPx: paperH,
          autoHeight: isThermal,
        });
        pngBase64 = captured?.base64 || '';
      } else {
        pngBase64 = await renderHtmlViaBrowserCanvasFallback(html, paperW, paperH);
      }

      const res = await api.print.exportDocument({
        invoiceIds,
        format: 'png',
        pngBase64,
        paperSize,
        reportLabel: reportLabel || title || '',
        folderOverride: settings.invoicesFolder || '',
      });

      setStatusFeedback({
        type: res.usedFallback ? 'warning' : 'success',
        text: res.usedFallback
          ? `${t('settings.printer.dialog.fallbackUsed')} (${res.fileName})`
          : `${t('settings.printer.dialog.savedToFolder')} ${res.fileName}`,
        filePath: res.filePath,
        showFolder: Boolean(window.electronApp?.showInFolder),
      });
    } catch (err) {
      setStatusFeedback({
        type: 'error',
        text: err.message || 'Export image failed',
        filePath: savePreview?.targetDir,
        showFolder: Boolean(window.electronApp?.showInFolder && savePreview?.targetDir),
      });
    } finally {
      setBusyAction('');
    }
  }, [
    busyAction,
    invoiceIds,
    isThermal,
    paperH,
    paperSize,
    paperW,
    reportLabel,
    savePreview?.targetDir,
    settings.invoicesFolder,
    t,
    title,
  ]);

  const handleChangeSaveLocation = async () => {
    const fallbackDefault = savePreview?.defaultPath || (await resolveDefaultInvoicesPath());
    const picked = await pickInvoicesDirectory(settings.invoicesFolder || fallbackDefault);
    if (picked?.unsupportedNativePicker) {
      const next = window.prompt(t('settings.printer.dialog.saveLocation'), settings.invoicesFolder || fallbackDefault);
      if (next && next.trim()) {
        await persist({ invoicesFolder: next.trim(), invoicesFolderConfigured: true });
      }
      return;
    }
    if (!picked || picked.canceled || !picked.path) return;
    if (picked.outsideProfile) {
      setPendingOutsideFolder(picked.path);
      return;
    }
    await persist({ invoicesFolder: picked.path, invoicesFolderConfigured: true });
  };

  // Keyboard shortcuts: Enter = Primary Print, Esc = Close menu or Cancel
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (menuOpen) setMenuOpen(false);
        else onClose?.();
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'button' || tag === 'a') return;
        e.preventDefault();
        handlePrint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePrint, menuOpen, onClose]);

  const activeFolderPath = settings.invoicesFolder || savePreview?.rootPath || savePreview?.defaultPath || '';
  const finalFileDisplay =
    savePreview?.fileName ||
    `${hydratedInvoices[0]?.display_name || hydratedInvoices[0]?.invoice_number || 'Invoice'}.pdf`;

  return (
    <div
      className="pim-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('settings.printer.dialog.options')}
        dir="ltr"
        className="pim-shell"
      >
        {/* LEFT PANE: PAPER PREVIEW STAGE ONLY */}
        <section className="pim-preview-pane" aria-label="Print preview">
          <div ref={stageRef} className="pim-preview-stage">
            {loadingDocs && showSkeleton ? (
              <div
                className="pim-skeleton-paper"
                style={{
                  width: `${Math.round(paperW * safeScale)}px`,
                  height: `${Math.round(paperH * safeScale)}px`,
                }}
                aria-busy="true"
              >
                <div className="h-5 w-1/3 rounded bg-slate-200 animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-slate-200 animate-pulse" />
                <div className="my-2 h-px w-full bg-slate-200" />
                <div className="h-3 w-full rounded bg-slate-200 animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-slate-200 animate-pulse" />
                <div className="h-3 w-4/6 rounded bg-slate-200 animate-pulse" />
              </div>
            ) : (
              <div className="pim-paper-stack">
                {(isThermal ? [hydratedInvoices] : hydratedInvoices.map((inv) => [inv])).map((pageInvoices, pageIdx) => (
                  <div
                    key={pageInvoices[0]?.id || pageIdx}
                    className="pim-paper-frame"
                    style={{
                      width: `${Math.round(paperW * safeScale)}px`,
                      height: `${Math.round(paperH * safeScale)}px`,
                    }}
                  >
                    <div
                      ref={pageIdx === 0 ? paperContentRef : undefined}
                      className="pim-paper-scale-box"
                      style={{
                        width: `${paperW}px`,
                        minHeight: `${paperH}px`,
                        height: isThermal ? 'auto' : `${paperH}px`,
                        transform: `scale(${safeScale})`,
                      }}
                    >
                      <div
                        aria-hidden="true"
                        className="pim-margin-guide"
                        style={{
                          top: `${marginsPx.top}px`,
                          right: `${marginsPx.right}px`,
                          bottom: `${marginsPx.bottom}px`,
                          left: `${marginsPx.left}px`,
                        }}
                      />
                      {pageInvoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="border-b border-dashed border-slate-300 last:border-0"
                        >
                          <InvoiceDoc
                            invoice={inv}
                            items={inv.items || []}
                            size={paperSize}
                            marginsPx={marginsPx}
                            contentScale={contentScaleFactor}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANE: HEADER + SCROLLABLE 6 ROWS + STICKY FOOTER */}
        <aside className="pim-options-pane" dir={appDir}>
          <header className="pim-header">
            <h2 className="pim-header-title">{t('settings.printer.dialog.options')}</h2>
            <button
              type="button"
              tabIndex={-1}
              onClick={onClose}
              aria-label={t('settings.printer.dialog.close')}
              className="pim-close-btn"
            >
              <X className="size-4" strokeWidth={1.75} />
            </button>
          </header>

          <div className="pim-options-list">
            {/* Row 1: Printer + Refresh */}
            <div className="pim-row">
              <label htmlFor="pim-printer" className="pim-label">
                {t('settings.printer.dialog.printer')}
              </label>
              <div className="pim-printer-group">
                <select
                  id="pim-printer"
                  value={selectedPrinter}
                  disabled={!!busyAction}
                  onChange={(e) => setSelectedPrinter(e.target.value)}
                  className="pim-control pim-printer-select"
                >
                  <option value="">{t('settings.printer.dialog.defaultPrinter')}</option>
                  {printers.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={loadingPrinters || !!busyAction}
                  onClick={fetchPrinters}
                  title={t('settings.printer.dialog.refreshPrinters')}
                  aria-label={t('settings.printer.dialog.refreshPrinters')}
                  className="pim-icon-btn"
                >
                  <RefreshCw className={`size-4 ${loadingPrinters ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Row 2: Paper size */}
            <div className="pim-row">
              <label htmlFor="pim-paper" className="pim-label">
                {t('settings.printer.dialog.paperSize')}
              </label>
              <select
                id="pim-paper"
                value={paperSize}
                disabled={!!busyAction}
                onChange={(e) => setPaperSize(normalizePaperSize(e.target.value))}
                className="pim-control"
              >
                <option value="a4">{t('settings.printer.papers.a4')}</option>
                <option value="a5">{t('settings.printer.papers.a5')}</option>
                <option value="a6">{t('settings.printer.papers.a6')}</option>
                <option value="letter">{t('settings.printer.papers.letter')}</option>
                <option value="thermal_80">{t('settings.printer.papers.thermal_80')}</option>
                <option value="thermal_58">{t('settings.printer.papers.thermal_58')}</option>
              </select>
            </div>

            {/* Row 3: Orientation (hidden for thermal) + Copies */}
            <div className="pim-orientation-copies-row">
              {!isThermal && (
                <div className="pim-orientation-col">
                  <span className="pim-label">{t('settings.printer.dialog.orientation')}</span>
                  <div
                    className="pim-segmented"
                    role="radiogroup"
                    aria-label={t('settings.printer.dialog.orientation')}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                        e.preventDefault();
                        setOrientation((cur) => (cur === 'portrait' ? 'landscape' : 'portrait'));
                      }
                    }}
                  >
                    <button
                      type="button"
                      role="radio"
                      tabIndex={orientation === 'portrait' ? 0 : -1}
                      aria-checked={orientation === 'portrait'}
                      disabled={!!busyAction}
                      onClick={() => setOrientation('portrait')}
                      className={`pim-seg-btn ${orientation === 'portrait' ? 'is-active' : ''}`}
                    >
                      {t('settings.printer.dialog.portrait')}
                    </button>
                    <button
                      type="button"
                      role="radio"
                      tabIndex={orientation === 'landscape' ? 0 : -1}
                      aria-checked={orientation === 'landscape'}
                      disabled={!!busyAction}
                      onClick={() => setOrientation('landscape')}
                      className={`pim-seg-btn ${orientation === 'landscape' ? 'is-active' : ''}`}
                    >
                      {t('settings.printer.dialog.landscape')}
                    </button>
                  </div>
                </div>
              )}

              <div className="pim-copies-col">
                <label htmlFor="pim-copies" className="pim-label">
                  {t('settings.printer.dialog.copies')}
                </label>
                <div className="pim-stepper" dir="ltr">
                  <button
                    type="button"
                    tabIndex={-1}
                    disabled={!!busyAction || copies <= 1}
                    onClick={() => setCopies((c) => Math.max(1, c - 1))}
                    aria-label="Decrease copies"
                    className="pim-stepper-btn"
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <input
                    id="pim-copies"
                    type="number"
                    min={1}
                    max={99}
                    disabled={!!busyAction}
                    value={copies}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                      setCopies(v);
                    }}
                    className="pim-stepper-input"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    disabled={!!busyAction || copies >= 99}
                    onClick={() => setCopies((c) => Math.min(99, c + 1))}
                    aria-label="Increase copies"
                    className="pim-stepper-btn"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Row 4: Margins + smooth 200ms 2x2 Custom grid */}
            <div className="pim-row">
              <label htmlFor="pim-margins" className="pim-label">
                {t('settings.printer.dialog.margins')}
              </label>
              <select
                id="pim-margins"
                value={marginsMode}
                disabled={!!busyAction}
                onChange={(e) => setMarginsMode(e.target.value)}
                className="pim-control"
              >
                <option value="default">{t('settings.printer.dialog.marginsDefault')}</option>
                <option value="none">{t('settings.printer.dialog.marginsNone')}</option>
                <option value="custom">{t('settings.printer.dialog.marginsCustom')}</option>
              </select>

              <div
                className="pim-custom-margins-wrap"
                style={{
                  maxHeight: marginsMode === 'custom' ? '120px' : '0px',
                  opacity: marginsMode === 'custom' ? 1 : 0,
                }}
                aria-hidden={marginsMode !== 'custom'}
              >
                <div className="pim-custom-margins-grid">
                  {(['top', 'right', 'bottom', 'left']).map((edge) => (
                    <input
                      key={edge}
                      type="number"
                      min={0}
                      max={50}
                      step={1}
                      disabled={marginsMode !== 'custom' || !!busyAction}
                      tabIndex={marginsMode === 'custom' ? 0 : -1}
                      value={customMarginsMm[edge]}
                      onChange={(e) =>
                        setCustomMarginsMm((m) => ({
                          ...m,
                          [edge]: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                        }))
                      }
                      aria-label={t(`settings.printer.dialog.margin${edge[0].toUpperCase()}${edge.slice(1)}`)}
                      title={t(`settings.printer.dialog.margin${edge[0].toUpperCase()}${edge.slice(1)}`)}
                      className="pim-margin-input"
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Row 5: Scale */}
            <div className="pim-row">
              <label htmlFor="pim-scale" className="pim-label">
                {t('settings.printer.dialog.scale')}
              </label>
              <select
                id="pim-scale"
                value={scaleMode}
                disabled={!!busyAction}
                onChange={(e) => setScaleMode(e.target.value)}
                className="pim-control"
              >
                <option value="fit">{t('settings.printer.dialog.scaleFit')}</option>
                <option value="actual">{t('settings.printer.dialog.scale100')}</option>
                <option value="custom">{t('settings.printer.dialog.scaleCustom')}</option>
              </select>
              {scaleMode === 'custom' && (
                <input
                  type="number"
                  min={25}
                  max={200}
                  step={5}
                  disabled={!!busyAction}
                  value={customScalePercent}
                  onChange={(e) =>
                    setCustomScalePercent(Math.max(25, Math.min(200, Number(e.target.value) || 100)))
                  }
                  aria-label={t('settings.printer.dialog.scaleCustom')}
                  className="pim-control"
                />
              )}
            </div>

            {/* Row 6: Save location + Change + final file helper */}
            <div className="pim-row">
              <label className="pim-label">{t('settings.printer.dialog.saveLocation')}</label>
              <div className="pim-save-row">
                <div
                  title={activeFolderPath}
                  dir="ltr"
                  className="pim-path-readonly"
                >
                  {middleEllipsis(activeFolderPath || 'Documents\\ERP-OTTS\\Invoices', 28)}
                </div>
                <button
                  type="button"
                  disabled={!!busyAction}
                  onClick={handleChangeSaveLocation}
                  className="pim-change-btn"
                >
                  {t('settings.printer.dialog.change')}
                </button>
              </div>
              <div className="pim-helper-col">
                <p className="pim-helper-text" title={finalFileDisplay}>
                  {t('settings.printer.dialog.finalFile')} {finalFileDisplay}
                </p>
              </div>
            </div>

            {/* Outside profile confirmation when selecting outside user directory */}
            {pendingOutsideFolder && (
              <div className="pim-status-box is-warning">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>{t('settings.printer.outsideProfileConfirm')}</span>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingOutsideFolder('')}
                    className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground"
                  >
                    {t('settings.printer.cancelAction')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = pendingOutsideFolder;
                      setPendingOutsideFolder('');
                      await persist({ invoicesFolder: next, invoicesFolderConfigured: true });
                    }}
                    className="rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                  >
                    {t('settings.printer.confirmContinue')}
                  </button>
                </div>
              </div>
            )}

            {/* Save / Conflict / Print Status Feedback */}
            {statusFeedback && (
              <div
                className={`pim-status-box ${
                  statusFeedback.type === 'error'
                    ? 'is-error'
                    : statusFeedback.type === 'warning'
                      ? 'is-warning'
                      : 'is-success'
                }`}
              >
                <div className="flex items-start gap-2">
                  {statusFeedback.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  )}
                  <span className="min-w-0 flex-1 break-words">{statusFeedback.text}</span>
                </div>
                {statusFeedback.showFolder && statusFeedback.filePath && (
                  <button
                    type="button"
                    onClick={() => openPathInExplorer(statusFeedback.filePath)}
                    className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold underline"
                  >
                    <FolderOpen className="size-3.5" />
                    {t('settings.printer.dialog.showInFolder')}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* STICKY FOOTER — Fixed physical L-to-R: [Download image: 104] [Cancel: 84] [Print: 128] */}
          <footer className="pim-footer" dir="ltr">
            <div className="pim-footer-actions">
              <button
                type="button"
                disabled={!!busyAction}
                onClick={handleDownloadImage}
                className="pim-btn pim-btn-image"
                title={t('settings.printer.dialog.downloadImage')}
              >
                {busyAction === 'png' ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <span>{t('settings.printer.dialog.downloadImage')}</span>
                )}
              </button>

              <button
                type="button"
                disabled={!!busyAction}
                onClick={onClose}
                className="pim-btn pim-btn-cancel"
              >
                <span>{t('settings.printer.dialog.cancel')}</span>
              </button>

              <div ref={splitContainerRef} className="pim-primary-split">
                <button
                  type="button"
                  disabled={!!busyAction}
                  onClick={handlePrint}
                  className="pim-primary-main"
                >
                  {busyAction === 'print' || busyAction === 'pdf' ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <span>{t('settings.printer.dialog.print')}</span>
                  )}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!!busyAction}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label="More export options"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="pim-primary-chevron"
                >
                  <ChevronUp className="size-4" />
                </button>

                {menuOpen && (
                  <div className="pim-split-menu" role="menu" dir={appDir}>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleDownloadPdf}
                      className="pim-split-menu-item"
                    >
                      <FileText className="size-4" strokeWidth={1.75} />
                      <span>{t('settings.printer.dialog.downloadPdf')}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleDownloadImage}
                      className="pim-split-menu-item"
                    >
                      <ImageIcon className="size-4" strokeWidth={1.75} />
                      <span>{t('settings.printer.dialog.downloadImage')}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </footer>
        </aside>
      </div>
    </div>
  );
}
