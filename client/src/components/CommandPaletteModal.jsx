import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  LayoutDashboard,
  Package,
  Search,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency } from '../lib/format';
import { MODAL_OVERLAY_CLS, MODAL_PANEL_CLS } from '../lib/ui';

const QUICK_ROUTES = [
  { id: 'route-dash', type: 'route', label: 'لوحة التحكم', sub: 'المؤشرات والأداء اليومي', to: '/', icon: LayoutDashboard },
  { id: 'route-pos', type: 'route', label: 'نقطة البيع السريعة (POS)', sub: 'إصدار الفواتير والباركود', to: '/pos', icon: ShoppingCart },
  { id: 'route-prod', type: 'route', label: 'إدارة المنتجات والمخزون', sub: 'الكتالوج والأسعار والصلاحية', to: '/products', icon: Package },
  { id: 'route-cust', type: 'route', label: 'الزبائن والديون (الكارني)', sub: 'كشوف الحساب ونقاط الولاء', to: '/customers', icon: Users },
  { id: 'route-supp', type: 'route', label: 'الموردون والمشتريات', sub: 'توريد المخزون ومستحقات الموردين', to: '/suppliers', icon: Truck },
  { id: 'route-rep', type: 'route', label: 'الفواتير والتقارير والمرتجعات', sub: 'التقارير اليومية والشهرية', to: '/reports', icon: FileText },
  { id: 'route-set', type: 'route', label: 'الإعدادات والنظام', sub: 'الضرائب، الطابعة، المظهر والنسخ', to: '/settings', icon: Settings },
];

/**
 * Global Command Palette (Ctrl+K / Cmd+K) searching routes, products, customers, and invoices.
 */
export default function CommandPaletteModal({ open, onClose }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [data, setData] = useState({ products: [], customers: [], invoices: [] });

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());

    Promise.all([
      api.products.list({ includeFrozen: '0' }).catch(() => []),
      api.customers.list().catch(() => []),
      api.invoices.list({ limit: 40 }).catch(() => []),
    ]).then(([products, customers, invoices]) => {
      setData({
        products: Array.isArray(products) ? products : [],
        customers: Array.isArray(customers) ? customers : [],
        invoices: Array.isArray(invoices) ? invoices : [],
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = [];

    for (const r of QUICK_ROUTES) {
      if (!q || r.label.toLowerCase().includes(q) || r.sub.toLowerCase().includes(q)) {
        out.push(r);
      }
    }

    if (q) {
      for (const p of data.products) {
        if (
          (p.name || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q)
        ) {
          out.push({
            id: `prod-${p.id}`,
            type: 'product',
            label: p.name,
            sub: `${currency(p.sell_price)}${p.barcode ? ` · ${p.barcode}` : ''}`,
            to: `/products?search=${encodeURIComponent(p.name)}`,
            icon: Package,
          });
        }
        if (out.length >= 18) break;
      }

      for (const c of data.customers) {
        if (
          (c.name || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q)
        ) {
          out.push({
            id: `cust-${c.id}`,
            type: 'customer',
            label: c.name,
            sub: `${c.phone || 'بدون هاتف'}${Number(c.debt_balance) > 0 ? ` · دين ${currency(c.debt_balance)}` : ''}`,
            to: `/customers?search=${encodeURIComponent(c.name)}`,
            icon: Users,
          });
        }
        if (out.length >= 24) break;
      }

      for (const inv of data.invoices) {
        if (
          (inv.invoice_number || '').toLowerCase().includes(q) ||
          (inv.customer_name || '').toLowerCase().includes(q)
        ) {
          out.push({
            id: `inv-${inv.id}`,
            type: 'invoice',
            label: inv.invoice_number,
            sub: `${inv.customer_name || 'زبون عابر'} · ${currency(inv.total_sell_amount)}`,
            to: '/reports',
            icon: FileText,
          });
        }
        if (out.length >= 30) break;
      }
    }

    return out.slice(0, 12);
  }, [query, data]);

  useEffect(() => {
    setActiveIndex(0);
  }, [results.length]);

  const selectItem = (item) => {
    if (!item) return;
    onClose?.();
    navigate(item.to);
  };

  if (!open) return null;

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="بحث سريع في النظام"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose?.();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((i) => (results.length ? (i + 1) % results.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
          } else if (e.key === 'Enter' && results[activeIndex]) {
            e.preventDefault();
            selectItem(results[activeIndex]);
          }
        }}
        className={`w-full max-w-xl ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن صفحة، منتج، باركود، زبون، أو رقم فاتورة…"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              لا توجد نتائج مطابقة لـ &quot;{query}&quot;
            </p>
          ) : (
            <ul className="space-y-0.5">
              {results.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === activeIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectItem(item)}
                      className={`flex w-full items-center gap-3 rounded-[var(--radius-control)] px-3.5 py-2.5 text-start transition-colors ${
                        active ? 'bg-accent text-foreground' : 'text-foreground hover:bg-muted/60'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border ${
                          active
                            ? 'border-primary/25 bg-primary text-primary-foreground'
                            : 'border-border bg-muted/50 text-muted-foreground'
                        }`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{item.label}</p>
                        <p className="truncate text-xs text-muted-foreground">{item.sub}</p>
                      </div>
                      <span className="shrink-0 rounded-[var(--radius-control)] border border-border bg-card px-2 py-0.5 text-xs text-muted-foreground">
                        {item.type === 'route'
                          ? 'انتقال'
                          : item.type === 'product'
                            ? 'منتج'
                            : item.type === 'customer'
                              ? 'زبون'
                              : 'فاتورة'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-transparent px-4 py-2 text-xs text-muted-foreground">
          <span>تنقّل بالأسهم ↑ ↓ واضغط Enter</span>
          <span className="font-mono">Esc للإغلاق</span>
        </div>
      </div>
    </div>
  );
}
