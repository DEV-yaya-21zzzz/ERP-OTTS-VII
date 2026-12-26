import { useCallback, useEffect, useState } from 'react';
import { Calculator, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { currency, number } from '../../lib/format';
import { PAYMENT_LABELS } from '../../lib/fiscal';
import { ALERT_ERROR_CLS, CARD_CLS, INPUT_AUTO_CLS, SECONDARY_BTN_CLS } from '../../lib/ui';

export default function AccountantPanel() {
  const [month, setMonth] = useState(() => new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSummary(await api.invoices.accountantSummary(month));
    } catch (err) {
      setError(err.message || 'تعذر تحميل ملخص المحاسب');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Calculator className="h-5 w-5 text-primary" strokeWidth={1.75} />
          <div>
            <h2 className="text-base font-semibold text-foreground">الملخص الشهري للمحاسب والضرائب (DGI)</h2>
            <p className="text-xs text-muted-foreground">
              أرقام المبيعات الصافية (HT)، الضريبة TVA، الطابع الجبائي، المشتريات، المصاريف والربح الصافي الحقيقي
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={INPUT_AUTO_CLS} />
          <button type="button" onClick={load} className={SECONDARY_BTN_CLS}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} /> تحديث
          </button>
        </div>
      </div>

      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

      {summary && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-muted-foreground">صافي رقم الأعمال (CA HT)</p>
              <p className="num-tabular mt-1.5 text-2xl font-bold text-primary">{currency(summary.netSalesHt)}</p>
              <p className="num-tabular mt-1 text-xs text-muted-foreground">
                {number(summary.invoiceCount)} فاتورة بيع · {number(summary.returnCount)} مرتجع (-{currency(summary.returnsHt)})
              </p>
            </div>
            <div className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-muted-foreground">TVA المحصّلة والطابع (Timbre)</p>
              <p className="num-tabular mt-1.5 text-2xl font-bold text-foreground">{currency(summary.tvaCollected)}</p>
              <p className="num-tabular mt-1 text-xs text-muted-foreground">
                الطابع الجبائي: {currency(summary.timbreTotal)} · TTC: {currency(summary.ttcTotal)}
              </p>
            </div>
            <div className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-muted-foreground">تكلفة المبيعات والمشتريات</p>
              <p className="num-tabular mt-1.5 text-2xl font-bold text-foreground">{currency(summary.cogs)}</p>
              <p className="num-tabular mt-1 text-xs text-muted-foreground">
                مشتريات الشهر: {currency(summary.purchasesTotal)} (TVA: {currency(summary.purchasesTva)})
              </p>
            </div>
            <div className={`${CARD_CLS} p-4`}>
              <p className="text-xs text-muted-foreground">صافي النتيجة بعد المصاريف</p>
              <p
                className={`num-tabular mt-1.5 text-2xl font-bold ${
                  summary.netProfitAfterExpenses >= 0 ? 'text-success' : 'text-destructive'
                }`}
              >
                {currency(summary.netProfitAfterExpenses)}
              </p>
              <p className="num-tabular mt-1 text-xs text-muted-foreground">
                الربح الإجمالي {currency(summary.grossProfit)} − المصاريف {currency(summary.expensesTotal)}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={`${CARD_CLS} p-4`}>
              <h3 className="mb-4 text-sm font-semibold text-foreground">توزيع المداخيل حسب وسيلة الدفع</h3>
              <div className="space-y-2.5 text-sm">
                {Object.entries(summary.byMethod || {}).map(([m, val]) => (
                  <div key={m} className="flex items-center justify-between rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-2.5">
                    <span className="font-medium text-foreground">{PAYMENT_LABELS[m] || m}</span>
                    <span className="num-tabular font-semibold text-primary">{currency(val)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className={`${CARD_CLS} p-4`}>
              <h3 className="mb-4 text-sm font-semibold text-foreground">تفصيل المصاريف التشغيلية للشهر</h3>
              {Object.keys(summary.expensesByCategory || {}).length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">لا توجد مصاريف مسجلة في هذا الشهر</p>
              ) : (
                <div className="space-y-2.5 text-sm">
                  {Object.entries(summary.expensesByCategory).map(([cat, val]) => (
                    <div key={cat} className="flex items-center justify-between rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-2.5">
                      <span className="font-medium text-foreground">{cat}</span>
                      <span className="num-tabular font-semibold text-destructive">{currency(val)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
