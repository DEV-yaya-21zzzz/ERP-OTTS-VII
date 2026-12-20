import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FileText,
  Printer,
  Calendar,
  CalendarDays,
  CalendarRange,
  RefreshCw,
  Receipt,
  RotateCcw,
  BarChart3,
  Search,
  AlertTriangle,
  Truck,
  Wallet,
  Calculator,
  LayoutGrid,
  FileSpreadsheet,
  Loader2,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import { PAYMENT_LABELS } from '../lib/fiscal';
import {
  ALERT_ERROR_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  CARD_CLS,
  INPUT_AUTO_CLS,
  INPUT_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import PrintInvoiceModal from '../components/PrintInvoiceModal';
import ReturnModal from '../components/ReturnModal';
import CodPanel from '../components/reports/CodPanel';
import ExpensesPanel from '../components/reports/ExpensesPanel';
import AccountantPanel from '../components/reports/AccountantPanel';
import GlowButton from '../components/GlowButton';

const InvoiceTemplatesPanel = lazy(() => import('../components/reports/InvoiceTemplatesPanel'));
const CustomInvoicesPanel = lazy(() => import('../components/reports/CustomInvoicesPanel'));

function TabFallback() {
  return (
    <div className="flex h-48 items-center justify-center text-muted-foreground">
      <Loader2 className="h-7 w-7 animate-spin text-primary" strokeWidth={1.75} />
    </div>
  );
}

const today = () => new Date().toLocaleDateString('en-CA');

export default function Reports() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramSection = searchParams.get('section');
  const section = ['sales', 'custom', 'templates', 'cod', 'expenses', 'accountant'].includes(paramSection)
    ? paramSection
    : 'sales';
  const paramType = searchParams.get('type');
  const type = paramType === 'monthly' || paramType === 'range' ? paramType : 'daily';

  const setSection = (nextSection) => {
    const next = new URLSearchParams(searchParams);
    if (nextSection === 'sales') next.delete('section');
    else next.set('section', nextSection);
    setSearchParams(next, { replace: true });
  };

  const [date, setDate] = useState(today());
  const [fromDate, setFromDate] = useState(() => `${today().slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(today());
  const [paymentFilter, setPaymentFilter] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [print, setPrint] = useState(null);
  const [returnTarget, setReturnTarget] = useState(null);
  const [query, setQuery] = useState('');

  const setType = (nextType) => {
    const next = new URLSearchParams(searchParams);
    next.set('section', 'sales');
    next.set('type', nextType);
    setSearchParams(next, { replace: true });
  };

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (paymentFilter) params.payment_method = paymentFilter;
      if (type === 'range') {
        params.type = 'range';
        params.from = fromDate;
        params.to = toDate;
      } else {
        params.type = type;
        params.date =
          type === 'monthly' ? date.slice(0, 7) : date.length === 7 ? `${date}-01` : date;
      }
      setReport(await api.invoices.report(params));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [type, date, fromDate, toDate, paymentFilter]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const invoicesWithItems = useMemo(() => {
    if (!report) return [];
    return report.invoices.map((inv) => ({
      ...inv,
      items: report.items.filter((it) => it.invoice_id === inv.id),
    }));
  }, [report]);

  const filteredInvoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return invoicesWithItems;
    return invoicesWithItems.filter(
      (inv) =>
        (inv.invoice_number || '').toLowerCase().includes(q) ||
        (inv.customer_name || '').toLowerCase().includes(q)
    );
  }, [invoicesWithItems, query]);

  const chartData = useMemo(() => {
    if (!report) return [];
    const buckets = new Map();
    if (type === 'range') {
      for (const inv of report.invoices) {
        const key = String(inv.created_at || '').slice(0, 10) || '—';
        const cur = buckets.get(key) || { label: key.slice(5), revenue: 0, profit: 0 };
        cur.revenue += Number(inv.total_sell_amount) || 0;
        cur.profit += (Number(inv.total_sell_amount) || 0) - (Number(inv.total_buy_amount) || 0);
        buckets.set(key, cur);
      }
    } else if (type === 'monthly' && report.from && report.to) {
      const startDay = Number(report.from.slice(8, 10)) || 1;
      const endDay = Number(report.to.slice(8, 10)) || 31;
      for (let d = startDay; d <= endDay; d += 1) {
        const key = String(d).padStart(2, '0');
        buckets.set(key, { label: key, revenue: 0, profit: 0 });
      }
      for (const inv of report.invoices) {
        const key = String(inv.created_at || '').slice(8, 10);
        const cur = buckets.get(key);
        if (cur) {
          cur.revenue += Number(inv.total_sell_amount) || 0;
          cur.profit += (Number(inv.total_sell_amount) || 0) - (Number(inv.total_buy_amount) || 0);
        }
      }
    } else {
      for (let h = 0; h < 24; h += 1) {
        const key = String(h).padStart(2, '0');
        buckets.set(key, { label: `${key}:00`, revenue: 0, profit: 0 });
      }
      for (const inv of report.invoices) {
        const key = String(inv.created_at || '').slice(11, 13);
        const cur = buckets.get(key);
        if (cur) {
          cur.revenue += Number(inv.total_sell_amount) || 0;
          cur.profit += (Number(inv.total_sell_amount) || 0) - (Number(inv.total_buy_amount) || 0);
        }
      }
    }
    return Array.from(buckets.values()).map((b) => ({
      ...b,
      revenue: Math.round(b.revenue * 100) / 100,
      profit: Math.round(b.profit * 100) / 100,
    }));
  }, [report, type]);

  const typeLabel = type === 'daily' ? 'اليومي' : type === 'monthly' ? 'الشهري' : 'المخصص';

  return (
    <div className="space-y-6">
      {/* Reports Sub-Sections */}
      <div className={SEGMENT_WRAP_CLS}>
        <button type="button" onClick={() => setSection('sales')} className={segmentBtnCls(section === 'sales')}>
          <FileText className="h-4 w-4" strokeWidth={1.75} /> المبيعات والفواتير
        </button>
        <button type="button" onClick={() => setSection('custom')} className={segmentBtnCls(section === 'custom')}>
          <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} /> الفواتير المخصصة
        </button>
        <button type="button" onClick={() => setSection('templates')} className={segmentBtnCls(section === 'templates')}>
          <LayoutGrid className="h-4 w-4" strokeWidth={1.75} /> قوالب الفواتير (24+)
        </button>
        <button type="button" onClick={() => setSection('cod')} className={segmentBtnCls(section === 'cod')}>
          <Truck className="h-4 w-4" strokeWidth={1.75} /> متابعة COD
        </button>
        <button type="button" onClick={() => setSection('expenses')} className={segmentBtnCls(section === 'expenses')}>
          <Wallet className="h-4 w-4" strokeWidth={1.75} /> المصاريف
        </button>
        <button type="button" onClick={() => setSection('accountant')} className={segmentBtnCls(section === 'accountant')}>
          <Calculator className="h-4 w-4" strokeWidth={1.75} /> المحاسب (DGI)
        </button>
      </div>

      {section === 'custom' && (
        <Suspense fallback={<TabFallback />}>
          <CustomInvoicesPanel />
        </Suspense>
      )}
      {section === 'templates' && (
        <Suspense fallback={<TabFallback />}>
          <InvoiceTemplatesPanel />
        </Suspense>
      )}
      {section === 'cod' && <CodPanel />}
      {section === 'expenses' && <ExpensesPanel />}
      {section === 'accountant' && <AccountantPanel />}

      {section === 'sales' && (
        <>
          <div className="flex flex-wrap items-center gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          <button
            type="button"
            onClick={() => setType('daily')}
            className={segmentBtnCls(type === 'daily')}
          >
            <Calendar className="h-4 w-4" strokeWidth={1.75} /> التقرير اليومي
          </button>
          <button
            type="button"
            onClick={() => setType('monthly')}
            className={segmentBtnCls(type === 'monthly')}
          >
            <CalendarDays className="h-4 w-4" strokeWidth={1.75} /> التقرير الشهري
          </button>
          <button
            type="button"
            onClick={() => setType('range')}
            className={segmentBtnCls(type === 'range')}
          >
            <CalendarRange className="h-4 w-4" strokeWidth={1.75} /> فترة مخصصة
          </button>
        </div>

        {type === 'range' ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={INPUT_AUTO_CLS}
            />
            <span className="text-xs text-muted-foreground">إلى</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={INPUT_AUTO_CLS}
            />
          </div>
        ) : (
          <input
            type={type === 'daily' ? 'date' : 'month'}
            value={type === 'monthly' ? date.slice(0, 7) : date}
            onChange={(e) => {
              const v = e.target.value;
              setDate(type === 'monthly' && v.length === 7 ? `${v}-01` : v);
            }}
            className={INPUT_AUTO_CLS}
          />
        )}

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className={INPUT_AUTO_CLS}
        >
          <option value="">كل طرق الدفع</option>
          {Object.entries(PAYMENT_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>

        {report && report.invoices.length > 0 && (
          <GlowButton onClick={() => setPrint(invoicesWithItems)} className="ms-auto">
            <Printer className="h-4 w-4" strokeWidth={1.75} /> طباعة التقرير {typeLabel} ({number(report.invoices.length)})
          </GlowButton>
        )}
      </div>

      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {loading && !report && (
        <div className="flex h-40 items-center justify-center text-muted-foreground">
          <RefreshCw className="h-8 w-8 animate-spin text-primary" strokeWidth={1.75} />
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className={`${CARD_CLS} p-5`}>
              <p className="text-sm font-medium text-muted-foreground">عدد الفواتير</p>
              <p className="num-tabular mt-1.5 text-2xl font-bold text-foreground">{number(report.invoices.length)}</p>
            </div>
            <div className={`${CARD_CLS} p-5`}>
              <p className="text-sm font-medium text-muted-foreground">إجمالي المداخيل</p>
              <p className="num-tabular mt-1.5 text-2xl font-bold text-primary">{currency(report.totals.total_sell)}</p>
            </div>
            <div className={`${CARD_CLS} p-5`}>
              <p className="text-sm font-medium text-muted-foreground">تكلفة السلع</p>
              <p className="num-tabular mt-1.5 text-2xl font-bold text-foreground">{currency(report.totals.total_buy)}</p>
            </div>
            <div className={`${CARD_CLS} p-5`}>
              <p className="text-sm font-medium text-muted-foreground">صافي الربح</p>
              <p className="num-tabular mt-1.5 text-2xl font-bold text-success">
                {currency(report.totals.profit)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className={`${CARD_CLS} px-4 py-3`}>
              <p className="text-xs text-muted-foreground">ضريبة القيمة المضافة (TVA)</p>
              <p className="num-tabular mt-0.5 text-base font-bold text-foreground">
                {currency(report.totals.tax_total || 0)}
              </p>
            </div>
            <div className={`${CARD_CLS} px-4 py-3`}>
              <p className="text-xs text-muted-foreground">الطابع الجبائي (Timbre)</p>
              <p className="num-tabular mt-0.5 text-base font-bold text-foreground">
                {currency(report.totals.timbre_total || 0)}
              </p>
            </div>
            <div className={`${CARD_CLS} px-4 py-3`}>
              <p className="text-xs text-muted-foreground">الآجل المسجل (كارني)</p>
              <p className="num-tabular mt-0.5 text-base font-bold text-warning">
                {currency(report.totals.credit_total || 0)}
              </p>
            </div>
            <div className={`${CARD_CLS} px-4 py-3`}>
              <p className="text-xs text-muted-foreground">إجمالي المرتجعات</p>
              <p className="num-tabular mt-0.5 text-base font-bold text-destructive">
                {currency(report.totals.returns_total || 0)}
              </p>
            </div>
          </div>

          <div className={`${CARD_CLS} p-5 sm:p-6`}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-accent text-primary">
                  <BarChart3 className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">{t('reports.chartTitle')}</h2>
                  <p className="text-xs text-muted-foreground">
                    {type === 'daily' ? t('reports.chartSubDaily') : t('reports.chartSubMonthly')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-full bg-[var(--chart-primary)]" />
                  {t('dashboard.charts.revenueSeries')}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-full bg-[var(--chart-profit)]" />
                  {t('dashboard.charts.profitSeries')}
                </span>
              </div>
            </div>

            <ChartContainer height={220}>
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={60}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'var(--muted)', opacity: 0.45 }}
                  content={<ChartTooltip valueFormatter={(val) => currency(val)} />}
                />
                <Bar
                  dataKey="revenue"
                  name={t('dashboard.charts.revenueSeries')}
                  fill="var(--chart-primary)"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="profit"
                  name={t('dashboard.charts.profitSeries')}
                  fill="var(--chart-profit)"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ChartContainer>
          </div>

          <div className={`overflow-hidden ${CARD_CLS}`}>
            <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" strokeWidth={1.75} />
                <h2 className="font-semibold text-foreground">
                  فواتير الفترة ({typeLabel}) — {report.label}
                </h2>
              </div>
              <div className="ms-auto flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('reports.searchPlaceholder')}
                    className={`${INPUT_CLS} min-h-9 w-56 py-1.5 ps-9 text-xs`}
                  />
                </div>
                <span className={BADGE_NEUTRAL_CLS}>
                  {number(filteredInvoices.length)} فاتورة
                </span>
              </div>
            </div>

            {filteredInvoices.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                لا توجد فواتير مسجلة في هذه الفترة
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3.5 font-semibold">رقم الفاتورة</th>
                      <th className="px-4 py-3.5 font-semibold">الزبون وطريقة الدفع</th>
                      <th className="px-4 py-3.5 font-semibold">التاريخ والوقت</th>
                      <th className="px-4 py-3.5 font-semibold">العناصر</th>
                      <th className="px-4 py-3.5 font-semibold">الصافي / TTC</th>
                      <th className="px-4 py-3.5 font-semibold">صافي الربح</th>
                      <th className="px-4 py-3.5 text-end font-semibold">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredInvoices.map((inv) => {
                      const isReturn = inv.doc_type === 'return';
                      const ttc =
                        (Number(inv.total_sell_amount) || 0) +
                        (Number(inv.tax_amount) || 0) +
                        (Number(inv.timbre_amount) || 0) +
                        (Number(inv.delivery_fee) || 0);
                      return (
                        <tr key={inv.id} className="transition-colors hover:bg-muted/40">
                          <td className="num-tabular px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-foreground">
                                {inv.invoice_number}
                              </span>
                              {isReturn && <span className={BADGE_DANGER_CLS}>مرتجع</span>}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <p className="font-medium text-foreground">{inv.customer_name || 'زبون عابر'}</p>
                            <p className="text-muted-foreground">
                              {PAYMENT_LABELS[inv.payment_method] || inv.payment_method || 'نقداً'}
                            </p>
                          </td>
                          <td className="num-tabular px-4 py-3.5 text-xs text-muted-foreground">
                            {inv.created_at}
                          </td>
                          <td className="num-tabular px-4 py-3.5 text-muted-foreground">
                            {number(inv.items.reduce((s, i) => s + i.quantity, 0))}
                          </td>
                          <td className="num-tabular px-4 py-3.5">
                            <p className="font-semibold text-foreground">
                              {currency(inv.total_sell_amount)}
                            </p>
                            {Math.abs(ttc - inv.total_sell_amount) > 0.01 && (
                              <p className="text-[11px] text-muted-foreground">TTC: {currency(ttc)}</p>
                            )}
                          </td>
                          <td
                            className={`num-tabular px-4 py-3.5 font-semibold ${
                              inv.total_sell_amount - inv.total_buy_amount < 0
                                ? 'text-destructive'
                                : 'text-success'
                            }`}
                          >
                            {currency(inv.total_sell_amount - inv.total_buy_amount)}
                          </td>
                          <td className="px-4 py-3.5 text-end">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {!isReturn && (
                                <button
                                  type="button"
                                  onClick={() => setReturnTarget(inv)}
                                  className={`${SECONDARY_BTN_CLS} min-h-9 px-2.5 py-1.5 text-xs`}
                                  title="إرجاع / إشعار دائن"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} /> إرجاع
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPrint([inv])}
                                className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
                              >
                                <Receipt className="h-4 w-4" strokeWidth={1.75} /> عرض وطباعة
                              </button>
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
        </>
      )}

      {print && (
        <PrintInvoiceModal
          invoices={print}
          reportLabel={
            print.length > 1
              ? `${typeLabel}-${report.label}`
              : ''
          }
          title={
            print.length > 1
              ? `التقرير ${typeLabel} — ${report.label}`
              : `فاتورة ${print[0].invoice_number}`
          }
          onClose={() => setPrint(null)}
        />
      )}

      {returnTarget && (
        <ReturnModal
          invoice={returnTarget}
          onClose={() => setReturnTarget(null)}
          onReturned={() => {
            setReturnTarget(null);
            loadReport();
          }}
        />
      )}
        </>
      )}
    </div>
  );
}
