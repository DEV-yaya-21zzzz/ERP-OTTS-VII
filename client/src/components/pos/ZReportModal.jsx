import { useState } from 'react';
import { Boxes, CalendarDays, Download, Loader2, Printer, X } from 'lucide-react';
import { api } from '../../lib/api';
import { currency, number } from '../../lib/format';
import { PAYMENT_LABELS } from '../../lib/fiscal';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  INPUT_AUTO_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../../lib/ui';
import GlowButton from '../GlowButton';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';

export default function ZReportModal({ zdate, onChangeDate, zreport, zloading, onClose }) {
  const [zPaperSize, setZPaperSize] = useState('thermal_80');
  const [zPrinting, setZPrinting] = useState(false);
  const [zDownloading, setZDownloading] = useState(false);
  const [zPrintStatus, setZPrintStatus] = useState(null);
  const [zPrintError, setZPrintError] = useState('');

  const doZprint = async () => {
    setZPrinting(true);
    setZPrintError('');
    setZPrintStatus(null);
    try {
      const job = await api.print.printZReport({ date: zdate, paperSize: zPaperSize });
      setZPrintStatus(job);
    } catch (e) {
      setZPrintError(e.message || 'فشلت طباعة تقرير الإقفال');
    } finally {
      setZPrinting(false);
    }
  };

  const handleZDownload = async (url, filename) => {
    setZDownloading(true);
    setZPrintError('');
    try {
      await api.print.downloadPdf(url, filename);
    } catch (e) {
      setZPrintError(e.message || 'تعذر تنزيل PDF');
    } finally {
      setZDownloading(false);
    }
  };

  return (
    <div className={MODAL_OVERLAY_CLS} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex h-[90vh] w-full max-w-2xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-4">
          <h3 className="text-lg font-bold text-foreground">تقرير إقفال اليومية (Z)</h3>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <div className="relative">
              <CalendarDays className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="date"
                value={zdate}
                onChange={(e) => onChangeDate(e.target.value)}
                className={`${INPUT_AUTO_CLS} min-h-9 py-1.5 ps-9`}
              />
            </div>
            <select
              value={zPaperSize}
              onChange={(e) => setZPaperSize(e.target.value)}
              className={`${INPUT_AUTO_CLS} min-h-9 py-1.5 text-xs`}
            >
              <option value="thermal_58">58mm</option>
              <option value="thermal_80">80mm</option>
              <option value="a4">A4</option>
            </select>
            <button
              type="button"
              disabled={zDownloading}
              onClick={() => handleZDownload(api.print.zreportPdfUrl(zdate, zPaperSize, true), `zreport-${zdate}.pdf`)}
              className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
            >
              {zDownloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} PDF
            </button>
            <GlowButton onClick={doZprint} disabled={zPrinting} className="min-h-9 px-3.5 py-1.5 text-xs">
              {zPrinting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> جاري الطباعة…
                </>
              ) : (
                <>
                  <Printer className="h-4 w-4" /> طباعة
                </>
              )}
            </GlowButton>
            <button
              type="button"
              aria-label="إغلاق"
              onClick={onClose}
              className="rounded-xl p-2 text-muted-foreground hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        {zPrintError && (
          <div className="border-b border-border px-6 py-2.5">
            <div className={ALERT_ERROR_CLS}>{zPrintError}</div>
          </div>
        )}
        {zPrintStatus && (
          <div className="border-b border-border px-6 py-2.5">
            <div className={`justify-between text-xs ${ALERT_SUCCESS_CLS}`}>
              <span>تمت الطباعة عبر {zPrintStatus.engine} ({zPrintStatus.printer_target})</span>
              {zPrintStatus.output_path && (
                <button
                  type="button"
                  onClick={() => handleZDownload(api.print.jobFileUrl(zPrintStatus.id), `zreport-${zdate}.pdf`)}
                  className="font-semibold underline"
                >
                  تنزيل PDF
                </button>
              )}
            </div>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto bg-white">
          {zloading && !zreport && (
            <div className="flex h-full items-center justify-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          )}
          {zreport && <ZReportDoc report={zreport} />}
        </div>
      </div>
    </div>
  );
}

function ZReportDoc({ report }) {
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
  const rc = settings.rc || store?.rc || '';
  const taxId = settings.taxId || store?.tax_id || '';
  const receiptFooter = settings.receiptFooter || store?.receipt_footer || '';

  const methodRows = ['cash', 'card', 'baridimob', 'cheque', 'credit'].map((k) => ({
    key: k,
    label: PAYMENT_LABELS[k] || k,
    ...(report.methods[k] || { count: 0, total: 0 }),
  }));

  const drawerCash =
    (report.methods?.cash?.total || 0) +
    (report.totals?.debtCash || 0) +
    (report.shift
      ? (report.shift.opening_float || 0) +
        (report.shift.movements?.in || 0) -
        (report.shift.movements?.out || 0)
      : 0);

  return (
    <div dir="rtl" className="mx-auto w-full max-w-2xl p-6 text-slate-900">
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
        <div>
          {storeLogo ? (
            <img src={storeLogo} alt={storeName} className="mb-1 h-12 w-12 object-contain" />
          ) : (
            <p className="flex items-center gap-2 text-2xl font-black">
              <Boxes className="h-6 w-6" /> {storeName}
            </p>
          )}
          {fullAddress && <p className="text-xs text-slate-500">{fullAddress}</p>}
          {storePhone && <p className="num-tabular text-xs text-slate-500">الهاتف: {storePhone}</p>}
          {rc && <p className="num-tabular text-xs text-slate-500">RC: {rc}</p>}
          {taxId && <p className="num-tabular text-xs text-slate-500">NIF: {taxId}</p>}
        </div>
        <div className="text-end">
          <p className="text-lg font-black">تقرير إقفال اليومية (Z)</p>
          <p className="num-tabular text-sm text-slate-500">{report.date}</p>
        </div>
      </div>

      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-start text-xs text-slate-500">
            <th className="py-2 font-semibold">طريقة الدفع</th>
            <th className="py-2 text-end font-semibold">الفواتير</th>
            <th className="py-2 text-end font-semibold">المبلغ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {methodRows.map((m) => (
            <tr key={m.key}>
              <td className="py-2 font-medium">{m.label}</td>
              <td className="num-tabular py-2 text-end">{number(m.count)}</td>
              <td className="num-tabular py-2 text-end font-semibold">{currency(m.total)}</td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className="py-2">الإجمالي المحصّل + الآجل</td>
            <td className="num-tabular py-2 text-end">{number(report.totals.invoices)}</td>
            <td className="num-tabular py-2 text-end">
              {currency((report.totals.collected || 0) + (report.totals.credit || 0))}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-300 p-4">
          <p className="text-xs font-bold text-slate-500">ملخص المبيعات والصافي</p>
          <div className="mt-2 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span>صافي مبيعات السلع</span>
              <span className="num-tabular font-semibold">{currency(report.totals.sell)}</span>
            </div>
            {(report.totals.tax || 0) > 0 && (
              <div className="flex justify-between">
                <span>ضريبة TVA</span>
                <span className="num-tabular">{currency(report.totals.tax)}</span>
              </div>
            )}
            {(report.totals.timbre || 0) > 0 && (
              <div className="flex justify-between">
                <span>الطابع الجبائي</span>
                <span className="num-tabular">{currency(report.totals.timbre)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>التخفيضات</span>
              <span className="num-tabular text-emerald-700">−{currency(report.totals.discount)}</span>
            </div>
            {(report.totals.returns || 0) > 0 && (
              <div className="flex justify-between text-rose-700">
                <span>المرتجعات</span>
                <span className="num-tabular">−{currency(report.totals.returns)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>رسوم التوصيل</span>
              <span className="num-tabular">{currency(report.totals.delivery)}</span>
            </div>
            <div className="flex justify-between">
              <span>تكلفة السلع</span>
              <span className="num-tabular">{currency(report.totals.buy)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold">
              <span>إجمالي الربح</span>
              <span className="num-tabular">{currency(report.totals.profit)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-300 p-4">
          <p className="text-xs font-bold text-slate-500">صندوق النقد والوردية</p>
          <div className="mt-2 space-y-1.5 text-sm">
            {report.shift && (
              <>
                <div className="flex justify-between">
                  <span>الرصيد الافتتاحي</span>
                  <span className="num-tabular">{currency(report.shift.opening_float)}</span>
                </div>
                <div className="flex justify-between">
                  <span>إيداع / سحب الصندوق</span>
                  <span className="num-tabular">
                    +{currency(report.shift.movements?.in || 0)} / −{currency(report.shift.movements?.out || 0)}
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span>مبيعات نقدية</span>
              <span className="num-tabular">{currency(report.methods.cash.total)}</span>
            </div>
            {(report.totals.debtCash || 0) > 0 && (
              <div className="flex justify-between">
                <span>تحصيل ديون نقداً</span>
                <span className="num-tabular">{currency(report.totals.debtCash)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold">
              <span>الرصيد المتوقع في الدرج</span>
              <span className="num-tabular">{currency(Math.max(0, drawerCash))}</span>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-6 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500">
        <span className="num-tabular">
          {number(report.totals.items)} قطعة عبر {number(report.totals.invoices)} فاتورة
        </span>
        <span>{receiptFooter ? `${receiptFooter} — ${storeName}` : `${storeName} — ${report.date}`}</span>
      </p>
    </div>
  );
}
