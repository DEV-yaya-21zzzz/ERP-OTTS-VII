import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Flame, Settings, Snowflake, TrendingUp } from 'lucide-react';
import { api } from '../../lib/api';
import { currency, number } from '../../lib/format';
import { useSettings } from '../../context/SettingsContext';
import {
  ALERT_ERROR_CLS,
  BADGE_DANGER_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../../lib/ui';

export default function MovementTab() {
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [view, setView] = useState('hot'); // hot | stagnant
  const [period, setPeriod] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const configuredStagnant = Number(settings.stagnantDays) || 60;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.inventory.movement(period, configuredStagnant));
    } catch (err) {
      setError(err.message || 'تعذر تحميل بيانات حركة المنتجات');
    } finally {
      setLoading(false);
    }
  }, [period, configuredStagnant]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          <button type="button" onClick={() => setView('hot')} className={segmentBtnCls(view === 'hot')}>
            <Flame className="h-4 w-4" strokeWidth={1.75} /> الأكثر مبيعاً (النشطة)
          </button>
          <button type="button" onClick={() => setView('stagnant')} className={segmentBtnCls(view === 'stagnant')}>
            <Snowflake className="h-4 w-4" strokeWidth={1.75} /> الراكدة (المجمدة بالرف)
          </button>
        </div>

        {view === 'hot' ? (
          <div className={SEGMENT_WRAP_CLS}>
            {[7, 30, 90].map((d) => (
              <button key={d} type="button" onClick={() => setPeriod(d)} className={segmentBtnCls(period === d)}>
                آخر {number(d)} يوم
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/settings?tab=general')}
            className={SECONDARY_BTN_CLS}
          >
            <Settings className="h-4 w-4" strokeWidth={1.75} /> تعديل مدة الركود ({number(configuredStagnant)} يوم)
          </button>
        )}
      </div>

      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className={`${CARD_CLS} p-4`}>
            <p className="text-xs text-muted-foreground">الأصناف الأكثر مبيعاً ({number(period)} يوم)</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-success">{number(data.summary.hotCount)}</p>
          </div>
          <div className={`${CARD_CLS} p-4`}>
            <p className="text-xs text-muted-foreground">المنتجات الراكدة (أكثر من {number(data.stagnantDays)} يوم)</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-warning">{number(data.summary.stagnantCount)}</p>
          </div>
          <div className={`${CARD_CLS} p-4`}>
            <p className="text-xs text-destructive">رأس المال المجمد في الراكد</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-destructive">{currency(data.summary.totalTiedValue)}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className={`${CARD_CLS} py-16 text-center text-sm text-muted-foreground`}>جارٍ تحليل حركة المبيعات…</div>
      ) : view === 'hot' ? (
        !data?.hotProducts?.length ? (
          <div className={`${CARD_CLS} flex flex-col items-center justify-center py-16 text-center`}>
            <TrendingUp className="mb-2 h-8 w-8 text-muted-foreground" strokeWidth={1.75} />
            <p className="font-semibold text-foreground">لا توجد مبيعات في آخر {number(period)} يوم</p>
            <p className="mt-1 text-xs text-muted-foreground">ستظهر المنتجات الأكثر مبيعاً هنا تلقائياً بعد تسجيل فواتير.</p>
          </div>
        ) : (
          <div className={`${CARD_CLS} overflow-x-auto`}>
            <table className="w-full min-w-[760px] text-start text-sm">
              <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">المنتج</th>
                  <th className="px-4 py-3 font-semibold">الكمية المباعة</th>
                  <th className="px-4 py-3 font-semibold">المداخيل</th>
                  <th className="px-4 py-3 font-semibold">المخزون الحالي</th>
                  <th className="px-4 py-3 font-semibold">آخر بيع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.hotProducts.map((p, idx) => (
                  <tr key={p.id || idx} className="hover:bg-transparent">
                    <td className="num-tabular px-4 py-3 text-xs text-muted-foreground">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{[p.category, p.location].filter(Boolean).join(' · ') || '—'}</p>
                    </td>
                    <td className="num-tabular px-4 py-3">
                      <span className={BADGE_SUCCESS_CLS}>{number(p.sold_qty)} {p.unit || ''}</span>
                    </td>
                    <td className="num-tabular px-4 py-3 font-semibold text-primary">{currency(p.revenue)}</td>
                    <td className="num-tabular px-4 py-3 text-xs">{number(p.stock_quantity)}</td>
                    <td className="num-tabular px-4 py-3 text-xs text-muted-foreground">{(p.last_sale_at || '').slice(0, 10) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : !data?.stagnantProducts?.length ? (
        <div className={`${CARD_CLS} flex flex-col items-center justify-center py-16 text-center`}>
          <Snowflake className="mb-2 h-8 w-8 text-success" strokeWidth={1.75} />
          <p className="font-semibold text-foreground">لا توجد منتجات راكدة حالياً</p>
          <p className="mt-1 text-xs text-muted-foreground">
            المنتجات المضافة منذ أقل من {number(configuredStagnant)} يوم لا تُصنَّف راكدة أبداً.
          </p>
        </div>
      ) : (
        <div className={`${CARD_CLS} overflow-x-auto`}>
          <table className="w-full min-w-[780px] text-start text-sm">
            <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">المنتج</th>
                <th className="px-4 py-3 font-semibold">الموقع</th>
                <th className="px-4 py-3 font-semibold">المخزون المتبقي</th>
                <th className="px-4 py-3 font-semibold">آخر تاريخ بيع</th>
                <th className="px-4 py-3 font-semibold">القيمة المجمدة (التكلفة)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.stagnantProducts.map((p) => (
                <tr key={p.id} className="hover:bg-transparent">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">{p.name}</p>
                    <p className="num-tabular font-mono text-xs text-muted-foreground" dir="ltr">{p.barcode || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{p.location || '—'}</td>
                  <td className="num-tabular px-4 py-3 font-semibold">{number(p.stock_quantity)} {p.unit}</td>
                  <td className="num-tabular px-4 py-3 text-xs">
                    {p.last_sale_at ? p.last_sale_at.slice(0, 10) : <span className={BADGE_DANGER_CLS}>لم يُبَع أبداً</span>}
                  </td>
                  <td className="num-tabular px-4 py-3 font-bold text-destructive">{currency(p.tied_value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
