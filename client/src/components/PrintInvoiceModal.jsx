import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Printer,
  X,
  Boxes,
  Receipt,
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Settings2,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from './GlowButton';

const PRINT_SIZE_KEY = 'erp-otts:print-size';

function normalizePaperSize(val) {
  if (val === 'thermal') return 'thermal_80';
  if (val === 'thermal_58' || val === 'thermal_80' || val === 'a4') return val;
  return 'thermal_80';
}

function SizeToggle({ value, onChange }) {
  return (
    <div className={SEGMENT_WRAP_CLS}>
      <button
        type="button"
        onClick={() => onChange('thermal_58')}
        className={`min-h-8 px-2.5 py-1 text-xs ${segmentBtnCls(value === 'thermal_58')}`}
        title="ورق حراري 58mm"
      >
        <Receipt className="h-4 w-4" strokeWidth={1.75} /> 58mm
      </button>
      <button
        type="button"
        onClick={() => onChange('thermal_80')}
        className={`min-h-8 px-2.5 py-1 text-xs ${segmentBtnCls(value === 'thermal_80')}`}
        title="ورق حراري 80mm"
      >
        <Receipt className="h-4 w-4" strokeWidth={1.75} /> 80mm
      </button>
      <button
        type="button"
        onClick={() => onChange('a4')}
        className={`min-h-8 px-2.5 py-1 text-xs ${segmentBtnCls(value === 'a4')}`}
        title="ورق A4 قياسي"
      >
        <FileText className="h-4 w-4" strokeWidth={1.75} /> A4
      </button>
    </div>
  );
}

function InvoiceDoc({ invoice, items, size }) {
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
  const receiptFooter = settings.receiptFooter || store?.receipt_footer || '';

  const thermal = size === 'thermal_80' || size === 'thermal_58';
  const is58 = size === 'thermal_58';
  const isOrder = !!(invoice.customer_name || invoice.shipping_address);
  const deliveryFee = Number(invoice.delivery_fee) || 0;
  const goodsTotal = Number(invoice.total_sell_amount) || 0;
  const taxAmount = Number(invoice.tax_amount) || 0;
  const taxRate = Number(invoice.tax_rate) || 0;
  const discount = Number(invoice.discount_amount) || 0;
  const paymentLabel =
    {
      cash: 'نقداً',
      card: 'بطاقة بنكية',
      baridimob: 'بريدي موب',
      cheque: 'شيك',
    }[invoice.payment_method] || 'نقداً';

  const brandLogos = [...new Set(items.map((it) => it.brand_logo).filter(Boolean))];
  const singleBrandLogo = brandLogos.length === 1 ? brandLogos[0] : null;
  const singleBrandName = singleBrandLogo
    ? items.find((it) => it.brand_logo === singleBrandLogo)?.brand_name || null
    : null;
  const mixedBrands = items.length > 0 && brandLogos.length > 1;

  return (
    <div
      dir="rtl"
      className={`mx-auto text-slate-900 ${
        is58 ? 'w-[58mm] p-2' : thermal ? 'w-[80mm] p-3' : 'w-full max-w-2xl p-6'
      }`}
    >
      <div
        className={`flex items-start justify-between border-slate-900 ${
          thermal ? 'border-b pb-2' : 'border-b-2 pb-4'
        }`}
      >
        <div className={thermal ? 'text-[11px]' : 'text-xs'}>
          {storeLogo ? (
            <img
              src={storeLogo}
              alt={storeName}
              className={`mb-1 object-contain ${thermal ? 'h-8 w-8' : 'h-12 w-12'}`}
            />
          ) : (
            <p
              className={`flex items-center gap-2 font-black ${
                thermal ? 'text-base' : 'text-2xl'
              }`}
            >
              <Boxes className={thermal ? 'h-4 w-4' : 'h-6 w-6'} strokeWidth={1.75} />
              {storeName}
            </p>
          )}
          {fullAddress && (
            <p className="text-xs text-slate-500">{fullAddress}</p>
          )}
          {storePhone && <p className="num-tabular text-xs text-slate-500">الهاتف: {storePhone}</p>}
          {!thermal && rc && <p className="num-tabular text-xs text-slate-500">RC: {rc}</p>}
          {!thermal && taxId && <p className="num-tabular text-xs text-slate-500">NIF: {taxId}</p>}
          {!thermal && nis && <p className="num-tabular text-xs text-slate-500">NIS: {nis}</p>}
          {!thermal && ai && <p className="num-tabular text-xs text-slate-500">AI: {ai}</p>}
        </div>

        {singleBrandLogo && (
          <div className={`flex flex-col items-center ${thermal ? 'px-2' : 'px-4'}`}>
            <img
              src={singleBrandLogo}
              alt={singleBrandName || 'العلامة التجارية'}
              className={`object-contain ${thermal ? 'h-9 w-9' : 'h-14 w-14'}`}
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

        <div className={`text-end ${thermal ? 'text-[10px]' : 'text-sm'}`}>
          <p className={`num-tabular font-mono font-bold ${thermal ? 'text-xs' : 'text-lg'}`}>
            {invoice.invoice_number}
          </p>
          <p className="num-tabular text-slate-500">{invoice.created_at}</p>
          <span
            className={`mt-1 inline-block rounded border border-slate-400 font-bold ${
              thermal ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-xs'
            }`}
          >
            {isOrder ? 'طلبية توصيل' : 'وصل بيع'}
          </span>
        </div>
      </div>

      {isOrder && (
        <div
          className={`grid grid-cols-2 border border-slate-300 ${
            thermal ? 'mt-2 gap-1.5 p-2 text-[10px]' : 'mt-4 gap-4 p-3 text-sm'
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
        </div>
      )}

      <table className={`w-full ${thermal ? 'mt-2 text-[10px]' : 'mt-4 text-sm'}`}>
        <thead>
          <tr
            className={`border-b border-slate-300 text-start text-slate-500 ${
              thermal ? 'text-[9px]' : 'text-xs'
            }`}
          >
            <th className={thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}>#</th>
            <th className={thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}>الصنف</th>
            <th className={`text-end ${thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}`}>الكمية</th>
            <th className={`text-end ${thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}`}>
              {thermal ? 'السعر' : 'سعر الوحدة'}
            </th>
            <th className={`text-end ${thermal ? 'py-0.5 font-bold' : 'py-2 font-semibold'}`}>المجموع</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {items.map((it, i) => (
            <tr key={it.id}>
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

      <div className={`flex justify-end ${thermal ? 'mt-2' : 'mt-4'}`}>
        <div className={thermal ? 'w-44 space-y-0.5 text-[10px]' : 'w-64 space-y-1 text-sm'}>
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
          {isOrder && (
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
            <span className={`num-tabular font-black ${thermal ? 'text-sm' : 'text-lg'}`}>
              {currency(goodsTotal + taxAmount + deliveryFee)}
            </span>
          </div>
          {!thermal && (
            <>
              <div className="flex justify-between text-xs text-slate-500">
                <span>تكلفة السلع</span>
                <span className="num-tabular">{currency(invoice.total_buy_amount)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>الربح الصافي</span>
                <span className="num-tabular">{currency(goodsTotal - invoice.total_buy_amount)}</span>
              </div>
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

      <p
        className={`border-t border-slate-200 text-center text-slate-500 ${
          thermal ? 'mt-4 pt-1.5 text-[9px]' : 'mt-8 pt-3 text-xs'
        }`}
      >
        {receiptFooter ? `${receiptFooter} — ${storeName}` : `شكراً لزيارتكم — ${storeName}`}
      </p>
    </div>
  );
}

export default function PrintInvoiceModal({ invoices, title, onClose }) {
  const allItems = invoices.map((inv) => ({ invoice: inv, items: inv.items || [] }));
  const invoiceIds = invoices.map((inv) => inv.id);
  const [printSize, setPrintSize] = useState(
    () => normalizePaperSize(localStorage.getItem(PRINT_SIZE_KEY))
  );
  const [printing, setPrinting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [jobResult, setJobResult] = useState(null);
  const [printError, setPrintError] = useState('');

  useEffect(() => {
    localStorage.setItem(PRINT_SIZE_KEY, printSize);
  }, [printSize]);

  const doPrint = async () => {
    setPrinting(true);
    setPrintError('');
    setJobResult(null);
    try {
      const job = await api.print.printInvoices({
        invoiceIds,
        paperSize: printSize,
        title: title || undefined,
      });
      setJobResult(job);
    } catch (err) {
      setPrintError(err.message || 'فشلت عملية الطباعة');
    } finally {
      setPrinting(false);
    }
  };

  const handleDownloadPdf = async (url, fallbackName) => {
    setDownloading(true);
    setPrintError('');
    try {
      await api.print.downloadPdf(url, fallbackName);
    } catch (err) {
      setPrintError(err.message || 'تعذر تحميل ملف PDF');
    } finally {
      setDownloading(false);
    }
  };

  const pdfUrl = api.print.invoicePdfUrl(invoiceIds, printSize, true);

  return (
    <div className={MODAL_OVERLAY_CLS}>
      <div className={`flex h-[90vh] w-full max-w-2xl flex-col ${MODAL_PANEL_CLS}`}>
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-6 py-4">
          <h2 className="text-lg font-bold text-foreground">{title || 'الفاتورة'}</h2>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <SizeToggle value={printSize} onChange={setPrintSize} />
            <button
              type="button"
              disabled={downloading}
              onClick={() => handleDownloadPdf(pdfUrl, `invoice-${invoiceIds[0]}.pdf`)}
              className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
              title="تنزيل ملف PDF مستقل"
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              ) : (
                <Download className="h-4 w-4" strokeWidth={1.75} />
              )}{' '}
              PDF
            </button>
            <GlowButton onClick={doPrint} disabled={printing} className="min-h-9 px-3.5 py-1.5 text-xs">
              {printing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> جاري الطباعة…
                </>
              ) : (
                <>
                  <Printer className="h-4 w-4" strokeWidth={1.75} /> طباعة
                </>
              )}
            </GlowButton>
            <Link
              to="/settings?tab=printer"
              onClick={onClose}
              title="إعدادات محرك الطباعة"
              className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Settings2 className="h-4 w-4" strokeWidth={1.75} />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {printError && (
          <div className="border-b border-border px-6 py-3">
            <div className={ALERT_ERROR_CLS}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="flex-1">{printError}</span>
              <Link to="/settings?tab=printer" onClick={onClose} className="font-semibold underline">
                ضبط الطابعة
              </Link>
            </div>
          </div>
        )}

        {jobResult && (
          <div className="border-b border-border px-6 py-3">
            <div className={`justify-between text-xs ${ALERT_SUCCESS_CLS}`}>
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                تمت الطباعة عبر {jobResult.engine} ({jobResult.printer_target})
              </span>
              {jobResult.output_path && (
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(api.print.jobFileUrl(jobResult.id), `print-job-${jobResult.id}.pdf`)}
                  className="font-semibold underline"
                >
                  تنزيل PDF
                </button>
              )}
            </div>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto bg-white">
          {allItems.map(({ invoice, items }) => (
            <div key={invoice.id} className="border-b border-dashed border-slate-300 last:border-0">
              <InvoiceDoc invoice={invoice} items={items} size={printSize} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
