import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Package,
  Box,
  Coins,
  TrendingUp,
  Flame,
  Snowflake,
  AlertTriangle,
  RefreshCw,
  Eye,
  EyeOff,
  ShoppingCart,
  ArrowUpLeft,
  BarChart3,
  PieChart as PieChartIcon,
  LineChart,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_WARNING_CLS,
  CARD_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import GlowButton from '../components/GlowButton';

function EyeToggle({ hidden, onToggle, label }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={hidden ? `إظهار ${label}` : `إخفاء ${label}`}
      aria-label={hidden ? `إظهار ${label}` : `إخفاء ${label}`}
      className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {hidden ? (
        <Eye className="h-4 w-4" strokeWidth={1.75} />
      ) : (
        <EyeOff className="h-4 w-4" strokeWidth={1.75} />
      )}
    </button>
  );
}

function StatCard({ icon: Icon, label, value, sub, to, accent = 'primary' }) {
  const iconTone =
    accent === 'success'
      ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-success'
      : accent === 'warning'
        ? 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-warning'
        : 'border-primary/20 bg-accent text-accent-foreground';

  const inner = (
    <div
      className={`${CARD_CLS} flex h-full flex-col justify-between p-5 transition-all hover:border-primary/40 hover:shadow-sm`}
    >
      <div className="flex items-center justify-between gap-3 pb-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconTone}`}>
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </div>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="num-tabular text-2xl font-bold tracking-tight text-foreground">{value}</p>
          {to && <ArrowUpLeft className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />}
        </div>
        {sub && <p className="mt-1.5 text-xs text-muted-foreground">{sub}</p>}
      </div>
    </div>
  );

  return to ? (
    <Link to={to} className="block h-full rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {inner}
    </Link>
  ) : (
    inner
  );
}

function ProductList({ title, icon: Icon, items, renderRight, hidden, onToggle, emptyLabel, onItemClick }) {
  return (
    <div className={CARD_CLS}>
      <div className="flex items-center gap-2.5 border-b border-border px-5 py-4">
        <Icon className="h-4 w-4 text-primary" strokeWidth={1.75} />
        <h2 className="font-semibold text-foreground">{title}</h2>
        <span className="ms-auto">
          <EyeToggle hidden={hidden} onToggle={onToggle} label={title} />
        </span>
      </div>
      {!hidden &&
        (items.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((p, i) => (
              <li
                key={p.id ?? i}
                onClick={() => onItemClick?.(p)}
                className="flex cursor-pointer items-center gap-3 px-5 py-3.5 transition-colors hover:bg-muted/50"
              >
                <span className="num-tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{p.name || 'عنصر محذوف'}</p>
                  <p className="num-tabular text-xs text-muted-foreground">
                    {currency(p.sell_price)} · {number(p.stock_quantity)} وحدة
                  </p>
                </div>
                {renderRight(p)}
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}

export default function Dashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [period, setPeriod] = useState('7d');
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('erp-otts:dashboard-hidden')) || {};
    } catch {
      return {};
    }
  });

  const toggle = (key) => {
    setHidden((h) => {
      const next = { ...h, [key]: !h[key] };
      localStorage.setItem('erp-otts:dashboard-hidden', JSON.stringify(next));
      return next;
    });
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStats(await api.dashboard.stats(period));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const inventorySegments = useMemo(() => {
    const h = stats?.inventoryHealth;
    if (!h) return [];
    return [
      { key: 'healthy', name: t('dashboard.charts.healthy'), value: h.healthy, color: 'var(--chart-profit)', to: '/products' },
      { key: 'low', name: t('dashboard.charts.low'), value: h.low, color: 'var(--chart-warning)', to: '/products?filter=low' },
      { key: 'outOfStock', name: t('dashboard.charts.outOfStock'), value: h.outOfStock, color: 'var(--chart-danger)', to: '/products?filter=low' },
      { key: 'services', name: t('dashboard.charts.services'), value: h.services, color: 'var(--chart-neutral)', to: '/products?filter=services' },
      { key: 'bundles', name: t('dashboard.charts.bundles'), value: h.bundles, color: 'var(--chart-primary)', to: '/products?filter=bundles' },
    ].filter((s) => s.value > 0);
  }, [stats, t]);

  const trendSubtitle =
    period === 'today'
      ? t('dashboard.charts.salesTrendSubToday')
      : period === '7d'
        ? t('dashboard.charts.salesTrendSub7d')
        : t('dashboard.charts.salesTrendSubMonth');

  const outOfStockCount = stats?.lowStock?.filter((p) => p.stock_quantity === 0).length || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className={SEGMENT_WRAP_CLS}>
          {[
            { id: 'today', label: t('dashboard.periods.today') },
            { id: '7d', label: t('dashboard.periods.7d') },
            { id: 'month', label: t('dashboard.periods.month') },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={segmentBtnCls(period === p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <EyeToggle hidden={hidden.stats} onToggle={() => toggle('stats')} label="الإحصائيات" />
          <button type="button" onClick={load} className={SECONDARY_BTN_CLS}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            {t('dashboard.refresh')}
          </button>
          <Link to="/pos">
            <GlowButton>
              <ShoppingCart className="h-4 w-4" strokeWidth={1.75} />
              {t('dashboard.openPos')}
            </GlowButton>
          </Link>
        </div>
      </div>

      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {stats && (
        <>
          {!hidden.stats && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                icon={Package}
                label={t('dashboard.kpis.activeProducts')}
                value={number(stats.totalProducts)}
                sub={`${number(stats.totalStock)} ${t('dashboard.kpis.unitsInStock')}`}
                to="/products"
              />
              <StatCard
                icon={Coins}
                label={t('dashboard.kpis.revenue')}
                value={currency(stats.total_sell)}
                sub={`${t('dashboard.kpis.cost')} ${currency(stats.total_buy)} · ${number(stats.invoiceCount || 0)} ${t('dashboard.kpis.invoices')}${
                  stats.sell_delta_pct !== undefined
                    ? ` · ${stats.sell_delta_pct >= 0 ? `+${stats.sell_delta_pct}%` : `${stats.sell_delta_pct}%`}`
                    : ''
                }`}
                to={period === 'month' ? '/reports?type=monthly' : '/reports?type=daily'}
              />
              <StatCard
                icon={TrendingUp}
                label={t('dashboard.kpis.profit')}
                value={currency(stats.profit)}
                sub={`${number(stats.total_sell > 0 ? Math.round((stats.profit / stats.total_sell) * 100) : 0)}% ${t('dashboard.kpis.margin')}${
                  stats.profit_delta_pct !== undefined
                    ? ` · ${stats.profit_delta_pct >= 0 ? `+${stats.profit_delta_pct}%` : `${stats.profit_delta_pct}%`}`
                    : ''
                }`}
                to="/reports?type=monthly"
                accent="success"
              />
              <StatCard
                icon={AlertTriangle}
                label={t('dashboard.kpis.lowStock')}
                value={number(stats.lowStock.length)}
                sub={
                  stats.lowStock.length > 0
                    ? `${number(outOfStockCount)} ${t('dashboard.kpis.outOfStockCount')}`
                    : t('dashboard.kpis.allHealthy')
                }
                to="/products?filter=low"
                accent={stats.lowStock.length > 0 ? 'warning' : 'success'}
              />
            </div>
          )}

          {!hidden.stats && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Link to="/reports?section=expenses" className={`${CARD_CLS} flex items-center justify-between px-5 py-3.5 hover:border-primary/40`}>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{t('dashboard.kpis.expensesPeriod')}</p>
                  <p className="num-tabular mt-0.5 text-lg font-bold text-foreground">{currency(stats.expenses_total || 0)}</p>
                </div>
                <Wallet className="h-5 w-5 text-primary" strokeWidth={1.75} />
              </Link>
              <Link to="/reports?section=cod" className={`${CARD_CLS} flex items-center justify-between px-5 py-3.5 hover:border-primary/40`}>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{t('dashboard.kpis.codPending')}</p>
                  <p className="num-tabular mt-0.5 text-lg font-bold text-warning">
                    {number(stats.cod_pending_count || 0)} {t('dashboard.kpis.parcels')} · {currency(stats.cod_pending_total || 0)}
                  </p>
                </div>
                <Truck className="h-5 w-5 text-warning" strokeWidth={1.75} />
              </Link>
              <Link to="/products" className={`${CARD_CLS} flex items-center justify-between px-5 py-3.5 hover:border-primary/40`}>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{t('dashboard.kpis.expiryLossAlerts')}</p>
                  <p className="num-tabular mt-0.5 text-lg font-bold text-destructive">
                    {number((stats.expiringCount || 0) + (stats.lossAlerts?.length || 0))} {t('dashboard.kpis.alertCount')}
                  </p>
                </div>
                <AlertTriangle className="h-5 w-5 text-destructive" strokeWidth={1.75} />
              </Link>
            </div>
          )}

          {/* Primary Sales & Profit Area Curve */}
          <div className={`${CARD_CLS} p-5 sm:p-6`}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-accent text-primary">
                  <LineChart className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">
                    {t('dashboard.charts.salesTrendTitle')}
                  </h2>
                  <p className="text-xs text-muted-foreground">{trendSubtitle}</p>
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

            <ChartContainer height={270}>
              <AreaChart data={stats.trend || []} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-primary)" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="var(--chart-primary)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-profit)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--chart-profit)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                  minTickGap={20}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={60}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <Tooltip content={<ChartTooltip valueFormatter={(val) => currency(val)} />} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name={t('dashboard.charts.revenueSeries')}
                  stroke="var(--chart-primary)"
                  strokeWidth={2.25}
                  fillOpacity={1}
                  fill="url(#revFill)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  name={t('dashboard.charts.profitSeries')}
                  stroke="var(--chart-profit)"
                  strokeWidth={2.25}
                  fillOpacity={1}
                  fill="url(#profitFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ChartContainer>
          </div>

          {/* Secondary Analytics: Category Breakdown & Inventory Health Donut */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className={`${CARD_CLS} p-5 sm:p-6 xl:col-span-2`}>
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-accent text-primary">
                  <BarChart3 className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">{t('dashboard.charts.categoryTitle')}</h2>
                  <p className="text-xs text-muted-foreground">{t('dashboard.charts.categorySub')}</p>
                </div>
              </div>

              {(stats.categoryBreakdown || []).length === 0 ? (
                <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
                  {t('dashboard.charts.noCategorySales')}
                </div>
              ) : (
                <ChartContainer height={220}>
                  <BarChart
                    data={stats.categoryBreakdown}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="category"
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
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={false}
                      className="cursor-pointer"
                      onClick={(entry) => {
                        if (entry?.category && entry.category !== 'Uncategorized') {
                          navigate(`/products?search=${encodeURIComponent(entry.category)}`);
                        }
                      }}
                    />
                    <Bar
                      dataKey="profit"
                      name={t('dashboard.charts.profitSeries')}
                      fill="var(--chart-profit)"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ChartContainer>
              )}
            </div>

            <div className={`${CARD_CLS} flex flex-col p-5 sm:p-6`}>
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-accent text-primary">
                  <PieChartIcon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground">{t('dashboard.charts.inventoryTitle')}</h2>
                  <p className="text-xs text-muted-foreground">{t('dashboard.charts.inventorySub')}</p>
                </div>
              </div>

              {inventorySegments.length === 0 ? (
                <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                  {t('dashboard.lists.noData')}
                </div>
              ) : (
                <>
                  <ChartContainer height={175}>
                    <PieChart>
                      <Pie
                        data={inventorySegments}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={72}
                        paddingAngle={3}
                        stroke="none"
                        isAnimationActive={false}
                      >
                        {inventorySegments.map((seg) => (
                          <Cell key={seg.key} fill={seg.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip valueFormatter={(val) => `${number(val)}`} />} />
                    </PieChart>
                  </ChartContainer>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {inventorySegments.map((seg) => (
                      <Link
                        key={seg.key}
                        to={seg.to}
                        className="flex items-center justify-between rounded-xl border border-border bg-muted/50 px-3 py-2 text-xs transition-colors hover:bg-muted"
                      >
                        <span className="flex items-center gap-2 truncate text-muted-foreground">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                          <span className="truncate">{seg.name}</span>
                        </span>
                        <span className="num-tabular font-bold text-foreground">{number(seg.value)}</span>
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ProductList
              title={t('dashboard.lists.hotTitle')}
              icon={Flame}
              items={stats.hotProducts}
              hidden={hidden.hot}
              onToggle={() => toggle('hot')}
              emptyLabel={t('dashboard.lists.noData')}
              onItemClick={(p) => p?.name && navigate(`/products?search=${encodeURIComponent(p.name)}`)}
              renderRight={(p) => (
                <div className="text-end">
                  <p className="num-tabular text-sm font-semibold text-success">
                    {number(p.sold_qty)} {t('dashboard.lists.sold')}
                  </p>
                  <p className="num-tabular text-xs text-muted-foreground">{currency(p.revenue)}</p>
                </div>
              )}
            />
            <ProductList
              title={t('dashboard.lists.stagnantTitle')}
              icon={Snowflake}
              items={stats.stagnantProducts}
              hidden={hidden.stagnant}
              onToggle={() => toggle('stagnant')}
              emptyLabel={t('dashboard.lists.noData')}
              onItemClick={(p) => p?.name && navigate(`/products?search=${encodeURIComponent(p.name)}`)}
              renderRight={(p) => (
                <div className="text-end">
                  <p className="num-tabular text-sm font-semibold text-foreground">
                    {number(p.sold_qty || 0)} {t('dashboard.lists.sold')}
                  </p>
                  <p className="num-tabular text-xs text-muted-foreground">{currency(p.sell_price)}</p>
                </div>
              )}
            />
          </div>

          <div className={`overflow-hidden ${CARD_CLS}`}>
            <div className="flex flex-wrap items-center gap-2.5 border-b border-border px-5 py-4">
              <AlertTriangle className="h-4 w-4 text-warning" strokeWidth={1.75} />
              <h2 className="font-semibold text-foreground">{t('dashboard.lists.lowStockTitle')}</h2>
              <span className="ms-auto flex flex-wrap items-center gap-2">
                <Link
                  to="/products?filter=low"
                  className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  {t('dashboard.lists.manageInventory')} <ArrowUpLeft className="h-4 w-4" strokeWidth={1.75} />
                </Link>
                <span className={BADGE_NEUTRAL_CLS}>
                  {number(stats.lowStock.length)} {t('dashboard.lists.items')}
                </span>
                <EyeToggle hidden={hidden.low} onToggle={() => toggle('low')} label={t('dashboard.lists.lowStockTitle')} />
              </span>
            </div>
            {!hidden.low &&
              (stats.lowStock.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                  {t('dashboard.lists.allStockOk')}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-sm">
                    <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-5 py-3.5 font-semibold">{t('dashboard.lists.product')}</th>
                        <th className="px-5 py-3.5 font-semibold">{t('dashboard.lists.sellPrice')}</th>
                        <th className="px-5 py-3.5 font-semibold">{t('dashboard.lists.buyPrice')}</th>
                        <th className="px-5 py-3.5 font-semibold">{t('dashboard.lists.qty')}</th>
                        <th className="px-5 py-3.5 font-semibold">{t('dashboard.lists.status')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {stats.lowStock.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => navigate(`/products?filter=low&search=${encodeURIComponent(p.name)}`)}
                          className="cursor-pointer transition-colors hover:bg-muted/40"
                        >
                          <td className="px-5 py-3.5 font-semibold text-foreground">{p.name}</td>
                          <td className="num-tabular px-5 py-3.5 text-muted-foreground">{currency(p.sell_price)}</td>
                          <td className="num-tabular px-5 py-3.5 text-muted-foreground">{currency(p.buy_price)}</td>
                          <td className="num-tabular px-5 py-3.5 font-semibold text-foreground">{number(p.stock_quantity)}</td>
                          <td className="px-5 py-3.5">
                            {p.stock_quantity === 0 ? (
                              <span className={BADGE_DANGER_CLS}>
                                {t('dashboard.lists.outOfStockBadge')}
                              </span>
                            ) : (
                              <span className={BADGE_WARNING_CLS}>
                                {t('dashboard.lists.lowStockBadge')}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
          </div>
        </>
      )}

      {loading && !stats && (
        <div className="flex h-64 items-center justify-center text-muted-foreground">
          <Box className="h-8 w-8 animate-pulse text-primary" strokeWidth={1.75} />
        </div>
      )}
    </div>
  );
}
