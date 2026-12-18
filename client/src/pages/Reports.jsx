import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FileText,
  Printer,
  Calendar,
  CalendarDays,
  RefreshCw,
  Receipt,
  BarChart3,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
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
import GlowButton from '../components/GlowButton';

const today = () => new Date().toLocaleDateString('en-CA');

export default function Reports() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const type = searchParams.get('type') === 'monthly' ? 'monthly' : 'daily';

  const [date, setDate] = useState(today());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [print, setPrint] = useState(null);
  const [query, setQuery] = useState('');

  const setType = (nextType) => {
    setSearchParams({ type: nextType }, { replace: true });
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const paramDate = type === 'monthly' ? date.slice(0, 7) : date.length === 7 ? `${date}-01` : date;
        setReport(await api.invoices.report({ type, date: paramDate }));
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [type, date]);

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
    if (type === 'monthly' && report.from && report.to) {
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

  const typeLabel = type === 'daily' ? 'اليومي' : 'الشهري';

  return (
    <div className="space-y-6">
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
        </div>

        <input
          type={type === 'daily' ? 'date' : 'month'}
          value={type === 'monthly' ? date.slice(0, 7) : date}
          onChange={(e) => {
            const v = e.target.value;
            setDate(type === 'monthly' && v.length === 7 ? `${v}-01` : v);
          }}
          className={INPUT_AUTO_CLS}
        />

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
                />
                <Bar
                  dataKey="profit"
                  name={t('dashboard.charts.profitSeries')}
                  fill="var(--chart-profit)"
                  radius={[5, 5, 0, 0]}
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
                      <th className="px-5 py-3.5 font-semibold">رقم الفاتورة</th>
                      <th className="px-5 py-3.5 font-semibold">التاريخ والوقت</th>
                      <th className="px-5 py-3.5 font-semibold">عدد العناصر</th>
                      <th className="px-5 py-3.5 font-semibold">المداخيل</th>
                      <th className="px-5 py-3.5 font-semibold">صافي الربح</th>
                      <th className="px-5 py-3.5 text-end font-semibold">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="transition-colors hover:bg-muted/40">
                        <td className="num-tabular px-5 py-3.5 font-mono text-xs font-semibold text-foreground">
                          {inv.invoice_number}
                        </td>
                        <td className="num-tabular px-5 py-3.5 text-muted-foreground">{inv.created_at}</td>
                        <td className="num-tabular px-5 py-3.5 text-muted-foreground">
                          {number(inv.items.reduce((s, i) => s + i.quantity, 0))}
                        </td>
                        <td className="num-tabular px-5 py-3.5 font-semibold text-foreground">
                          {currency(inv.total_sell_amount)}
                        </td>
                        <td className="num-tabular px-5 py-3.5 font-semibold text-success">
                          {currency(inv.total_sell_amount - inv.total_buy_amount)}
                        </td>
                        <td className="px-5 py-3.5 text-end">
                          <button
                            type="button"
                            onClick={() => setPrint([inv])}
                            className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
                          >
                            <Receipt className="h-4 w-4" strokeWidth={1.75} /> عرض وطباعة
                          </button>
                        </td>
                      </tr>
                    ))}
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
          title={
            print.length > 1
              ? `التقرير ${typeLabel} — ${report.label}`
              : `فاتورة ${print[0].invoice_number}`
          }
          onClose={() => setPrint(null)}
        />
      )}
    </div>
  );
}
