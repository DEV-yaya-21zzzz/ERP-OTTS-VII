import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  CheckCircle2,
  Printer,
  Layers,
  PackageX,
  Barcode,
  FileText,
  User,
  UserPlus,
  X,
  Infinity as InfinityIcon,
  Percent,
  Save,
  FolderOpen,
  ReceiptText,
  CalendarDays,
  Monitor,
  Wrench,
  BookOpen,
  PenTool,
  Cpu,
  KeyRound,
  Loader2,
  Boxes,
  Download,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  CARD_CLS,
  INPUT_AUTO_CLS,
  INPUT_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import PrintInvoiceModal from '../components/PrintInvoiceModal';
import CheckoutModal from '../components/CheckoutModal';
import GlowButton from '../components/GlowButton';
import GlowSearchInput from '../components/GlowSearchInput';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';

const PAYMENT_LABELS = {
  cash: 'نقداً',
  card: 'بطاقة بنكية',
  baridimob: 'بريدي موب',
  cheque: 'شيك',
};

const QUICK_SERVICES = [
  { key: 'os-install', label: 'تثبيت نظام', price: 2500, icon: Monitor },
  { key: 'computer-repair', label: 'صيانة حاسوب', price: 1500, icon: Wrench },
  { key: 'paper-printing', label: 'طباعة أوراق', price: 100, icon: Printer },
  { key: 'research-printing', label: 'طباعة بحوث', price: 300, icon: BookOpen },
  { key: 'notebook-custom', label: 'كراس مخصص', price: 400, icon: PenTool },
  { key: 'electronics', label: 'إلكترونيات', price: 2000, icon: Cpu },
  { key: 'license-key', label: 'مفتاح تفعيل', price: 500, icon: KeyRound },
];

function CategoryAvatar({ product }) {
  const letter = (product.name || '؟').trim().charAt(0).toUpperCase();
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-muted/70 text-primary">
      <span className="text-2xl font-bold leading-none">{letter || '؟'}</span>
      {product.category && (
        <span className="mt-1.5 max-w-[85%] truncate rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          {product.category}
        </span>
      )}
    </div>
  );
}

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1240;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);
    setTimeout(() => ctx.close().catch(() => {}), 150);
  } catch {
    /* Web Audio unavailable */
  }
}

export default function POS() {
  const { settings } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [cart, setCart] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const [printInvoice, setPrintInvoice] = useState(null);
  const [checkout, setCheckout] = useState(false);
  const [payment] = useState('cash');
  const [discountMode, setDiscountMode] = useState('percent');
  const [discountInput, setDiscountInput] = useState('');
  const [customers, setCustomers] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [custQuery, setCustQuery] = useState('');
  const [custOpen, setCustOpen] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [saveOpen, setSaveOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplNote, setTplNote] = useState('');
  const [tplSearch, setTplSearch] = useState('');
  const [zopen, setZopen] = useState(() => searchParams.get('z') === '1');
  const [zdate, setZdate] = useState(() => new Date().toISOString().slice(0, 10));
  const [zreport, setZreport] = useState(null);
  const [zloading, setZloading] = useState(false);
  const [zPaperSize, setZPaperSize] = useState('thermal_80');
  const [zPrinting, setZPrinting] = useState(false);
  const [zDownloading, setZDownloading] = useState(false);
  const [zPrintStatus, setZPrintStatus] = useState(null);
  const [zPrintError, setZPrintError] = useState('');
  const searchRef = useRef(null);

  useEffect(() => {
    if (searchParams.get('z') === '1') {
      setZdate(new Date().toISOString().slice(0, 10));
      setZopen(true);
    }
  }, [searchParams]);

  // --- Barcode Scanner Logic ---
  const barcodeBuffer = useRef('');
  const lastKeyTime = useRef(0);
  const allProductsRef = useRef([]);

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (checkout || saveOpen || tplOpen || success || printInvoice) return;

      const now = Date.now();
      if (now - lastKeyTime.current > 75) {
        barcodeBuffer.current = '';
      }

      if (e.key === 'Enter') {
        const code = barcodeBuffer.current.trim().toLowerCase();
        if (code.length >= 2) {
          e.preventDefault();
          e.stopPropagation();

          const pool = allProductsRef.current.length > 0 ? allProductsRef.current : products;
          const hit = pool.find((p) => (p.barcode || '').trim().toLowerCase() === code);

          if (hit) {
            if (settings.barcodeSound) playScanBeep();
            addToCart(hit);
            if (document.activeElement === searchRef.current) {
              setSearch('');
            }
          } else {
            setError(`المنتج ذو الباركود (${barcodeBuffer.current}) غير مسجل في النظام`);
          }

          barcodeBuffer.current = '';
          lastKeyTime.current = 0;
          return;
        }
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        barcodeBuffer.current += e.key;
      }
      lastKeyTime.current = now;
    };

    window.addEventListener('keydown', handleGlobalKeyDown, true);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown, true);
  }, [products, checkout, saveOpen, tplOpen, success, printInvoice]);

  const load = useCallback(async () => {
    try {
      const ps = await api.products.list();
      setProducts(ps);
      allProductsRef.current = ps;
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.customers
      .list()
      .then(setCustomers)
      .catch(() => {});
  }, []);

  const loadTemplates = useCallback(() => {
    api.templates
      .list()
      .then(setTemplates)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (!zopen) return;
    setZloading(true);
    api.dashboard
      .zreport(zdate)
      .then(setZreport)
      .catch((e) => setError(e.message))
      .finally(() => setZloading(false));
  }, [zopen, zdate]);

  useEffect(() => {
    const t = setTimeout(() => {
      api.products
        .list({ search })
        .then(setProducts)
        .catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const addToCart = (p) => {
    setError('');
    setCart((c) => {
      const existing = c.find((l) => l.product_id === p.id);
      if (existing) {
        return c.map((l) =>
          l.product_id === p.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [
        ...c,
        {
          product_id: p.id,
          name: p.name,
          sell_price: p.sell_price,
          quantity: 1,
          is_bundle: p.is_bundle,
          is_service: p.is_service,
        },
      ];
    });
  };

  const changeQty = (productId, delta) => {
    const line = cart.find((l) => l.product_id === productId);
    if (!line) return;
    if (delta < 0 && line.quantity <= 1) {
      setCart((c) => c.filter((l) => l.product_id !== productId));
      return;
    }
    setCart((c) =>
      c.map((l) => {
        if (l.product_id !== productId) return l;
        return { ...l, quantity: l.quantity + delta };
      })
    );
  };

  const clearCart = () => {
    if (cart.length === 0) return;
    if (window.confirm('هل تريد تفريغ السلة بالكامل؟')) {
      setCart([]);
      setDiscountInput('');
      setError('');
    }
  };

  const subtotal = useMemo(() => cart.reduce((s, l) => s + l.sell_price * l.quantity, 0), [cart]);
  const itemCount = useMemo(() => cart.reduce((s, l) => s + l.quantity, 0), [cart]);

  const maxDiscountPct = Math.min(100, Math.max(0, Number(settings.maxDiscountPercent ?? 100)));
  const taxRate = Math.min(100, Math.max(0, Number(settings.taxRate) || 0));

  const discountAmount = useMemo(() => {
    if (!discountInput) return 0;
    const v = Math.max(0, Number(discountInput) || 0);
    if (discountMode === 'percent') {
      const cappedPct = Math.min(v, maxDiscountPct);
      return Math.min(subtotal, (subtotal * cappedPct) / 100);
    }
    const maxAllowedAmount = (subtotal * maxDiscountPct) / 100;
    return Math.min(subtotal, maxAllowedAmount, v);
  }, [subtotal, discountInput, discountMode, maxDiscountPct]);

  const taxableTotal = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round(taxableTotal * (taxRate / 100) * 100) / 100;
  const grandTotal = Math.round((taxableTotal + taxAmount) * 100) / 100;

  const confirmSale = async (orderInfo = {}) => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    setError('');
    let created;
    try {
      created = await api.invoices.create({
        items: cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity })),
        tax_rate: taxRate,
        ...orderInfo,
        customer_id: customer?.id || null,
        customer_name: orderInfo.customer_name || customer?.name || null,
        customer_phone: orderInfo.customer_phone || customer?.phone || null,
      });
    } catch (e) {
      setError(e.message);
      setSubmitting(false);
      throw e;
    }
    setCart([]);
    setDiscountInput('');
    setSuccess(created);
    setSubmitting(false);
    try {
      await load();
    } catch {
      /* sale succeeded — ignore refresh failure */
    }
  };

  const openPrint = async () => {
    try {
      const detail = await api.invoices.get(success.id);
      setPrintInvoice([detail]);
    } catch (e) {
      setError(e.message);
    }
  };

  const onSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      const q = search.trim().toLowerCase();
      if (!q) return;
      const pool = allProductsRef.current.length > 0 ? allProductsRef.current : products;
      const hit = pool.find((p) => (p.barcode || '').trim().toLowerCase() === q);
      if (hit) {
        e.preventDefault();
        addToCart(hit);
        setSearch('');
      }
    }
  };

  const pickCustomer = (c) => {
    setCustomer(c);
    setCustOpen(false);
    setCustQuery('');
  };

  const quickAddCustomer = async () => {
    const name = custQuery.trim();
    if (!name) return;
    try {
      const created = await api.customers.create({ name });
      setCustomers((cs) => [...cs, created]);
      pickCustomer(created);
    } catch (e) {
      setError(e.message);
    }
  };

  const ensureQuickService = async (svc) => {
    const pool = allProductsRef.current.length > 0 ? allProductsRef.current : products;
    const existing = pool.find((p) => (p.barcode || '') === `QSV-${svc.key}`);
    if (existing) return existing;
    try {
      const created = await api.products.create({
        name: svc.label,
        category: 'خدمات',
        barcode: `QSV-${svc.key}`,
        description: 'خدمة سريعة من نقطة البيع',
        sell_price: svc.price,
        buy_price: 0,
        is_service: true,
      });
      setProducts((ps) => [...ps, created]);
      allProductsRef.current = [...allProductsRef.current, created];
      return created;
    } catch (e) {
      setError(e.message);
      return null;
    }
  };

  const quickAddService = async (svc) => {
    const p = await ensureQuickService(svc);
    if (p) addToCart(p);
  };

  const saveTemplate = async () => {
    if (cart.length === 0) return;
    if (!tplName.trim()) {
      setError('اسم القالب مطلوب');
      return;
    }
    try {
      await api.templates.create({
        name: tplName.trim(),
        note: tplNote.trim(),
        items: cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity })),
        discount_mode: discountMode,
        discount_value: Number(discountInput) || 0,
      });
      setSaveOpen(false);
      setTplName('');
      setTplNote('');
      loadTemplates();
    } catch (e) {
      setError(e.message);
    }
  };

  const loadTemplate = (t) => {
    if (cart.length > 0 && !window.confirm('سيتم استبدال السلة الحالية بمحتوى القالب. هل تريد المتابعة؟')) {
      return;
    }
    const pool = allProductsRef.current.length > 0 ? allProductsRef.current : products;
    const loaded = t.items
      .map((i) => ({ product: pool.find((p) => p.id === i.product_id), qty: i.quantity }))
      .filter((x) => x.product)
      .map(({ product, qty }) => ({
        product_id: product.id,
        name: product.name,
        sell_price: product.sell_price,
        quantity: qty,
        is_bundle: product.is_bundle,
        is_service: product.is_service,
      }));
    setCart(loaded);
    setDiscountMode(t.discount_mode || 'percent');
    setDiscountInput(t.discount_value ? String(t.discount_value) : '');
    setTplOpen(false);
  };

  const deleteTemplate = async (t) => {
    if (!window.confirm(`هل تريد حذف القالب "${t.name}"؟`)) return;
    try {
      await api.templates.remove(t.id);
      loadTemplates();
    } catch (e) {
      setError(e.message);
    }
  };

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

  const availableCategories = useMemo(() => {
    const fromProducts = products.map((p) => (p.category || '').trim()).filter(Boolean);
    return [...new Set(fromProducts)];
  }, [products]);

  const q = search.trim().toLowerCase();
  const filtered = products.filter((p) => {
    if (q) {
      const hit =
        (p.name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    if (category) {
      if ((p.category || '').trim().toLowerCase() !== category.trim().toLowerCase()) {
        return false;
      }
    }
    return true;
  });

  const filteredCustomers = customers.filter((c) =>
    `${c.name} ${c.phone}`.toLowerCase().includes(custQuery.toLowerCase())
  );

  return (
    <div className="flex h-full flex-col gap-6 lg:flex-row">
      <div className="min-w-0 flex-1">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-foreground">كتالوج البيع السريع</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/reports" className={`${SECONDARY_BTN_CLS} min-h-10 px-3.5 py-2 text-xs`}>
              <FileText className="h-4 w-4 text-primary" strokeWidth={1.75} /> التقارير والفواتير
            </Link>
            <button
              type="button"
              onClick={() => {
                setZdate(new Date().toISOString().slice(0, 10));
                setZopen(true);
              }}
              className={`${SECONDARY_BTN_CLS} min-h-10 px-3.5 py-2 text-xs`}
            >
              <ReceiptText className="h-4 w-4 text-primary" strokeWidth={1.75} /> إقفال اليومية (Z)
            </button>
          </div>
        </div>

        <div className="mb-4">
          <GlowSearchInput
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="ابحث عن منتج أو امسح الباركود مباشرة…"
            rightElement={
              <button
                type="button"
                onClick={() => searchRef.current?.focus()}
                title="قارئ الباركود — امسح الرمز أو اكتبه واضغط Enter للإضافة"
                aria-label="تركيز على الباركود"
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
              >
                <Barcode className="h-4 w-4" strokeWidth={1.75} />
              </button>
            }
          />
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategory('')}
            className={`min-h-9 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
              category === ''
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            الكل
          </button>
          {availableCategories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(category === c ? '' : c)}
              className={`min-h-9 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                category === c
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          {QUICK_SERVICES.map(({ label, price, icon: Icon, key }) => (
            <button
              key={key}
              type="button"
              onClick={() => quickAddService({ label, price, key })}
              title={`إضافة "${label}" — ${currency(price)}`}
              className="flex min-h-10 items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground shadow-xs transition-colors hover:border-primary/40 hover:bg-accent hover:text-accent-foreground"
            >
              <Icon className="h-4 w-4 text-primary" strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card py-16 text-muted-foreground">
            <PackageX className="mb-2 h-8 w-8" strokeWidth={1.75} />
            <p className="font-semibold text-foreground">لا توجد منتجات أو خدمات مطابقة</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {filtered.map((p) => {
              const inCart = cart.find((l) => l.product_id === p.id);
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className={`group relative flex h-full flex-col overflow-hidden text-start ${CARD_CLS} ${
                    inCart
                      ? 'border-primary ring-2 ring-ring/30'
                      : 'hover:border-primary/40 hover:shadow-sm'
                  }`}
                >
                  <div className="relative flex h-24 w-full shrink-0 items-center justify-center border-b border-border bg-muted/40">
                    {p.image_url ? (
                      <img
                        src={p.image_url}
                        alt={p.name}
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <CategoryAvatar product={p} />
                    )}
                    {p.is_bundle && (
                      <span className={`absolute start-2 top-2 ${BADGE_NEUTRAL_CLS}`}>
                        <Layers className="h-4 w-4" strokeWidth={1.75} /> حزمة
                      </span>
                    )}
                    {inCart && (
                      <span className="num-tabular absolute end-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground shadow">
                        {inCart.quantity}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <p className="line-clamp-2 text-sm font-semibold text-foreground">{p.name}</p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="num-tabular text-sm font-bold text-primary">
                        {currency(p.sell_price)}
                      </span>
                      {p.is_service ? (
                        <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          <InfinityIcon className="h-4 w-4" strokeWidth={1.75} /> خدمة
                        </span>
                      ) : (
                        <span
                          className={`num-tabular text-xs font-semibold ${
                            p.stock_quantity <= 0
                              ? 'text-destructive'
                              : p.stock_quantity <= (p.min_stock || 0)
                                ? 'text-warning'
                                : 'text-success'
                          }`}
                        >
                          {p.is_bundle ? 'حزمة' : `متاح ${number(p.stock_quantity)}`}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <aside className={`flex w-full shrink-0 flex-col lg:sticky lg:top-0 lg:h-[calc(100dvh-7.5rem)] lg:w-96 ${CARD_CLS}`}>
        <div className="flex items-center gap-2.5 border-b border-border px-5 py-4">
          <ShoppingCart className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <h2 className="font-bold text-foreground">سلة المبيعات</h2>
          <span className="ms-auto flex items-center gap-2">
            <span className={BADGE_PRIMARY_CLS}>
              <span className="num-tabular">{number(itemCount)}</span> عناصر
            </span>
            <button
              type="button"
              onClick={clearCart}
              disabled={cart.length === 0}
              title="تفريغ السلة"
              aria-label="تفريغ السلة"
              className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-[var(--destructive-soft)] hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </span>
        </div>

        <div className="flex gap-2 border-b border-border px-5 py-3">
          <button
            type="button"
            onClick={() => setSaveOpen(true)}
            disabled={cart.length === 0}
            title="حفظ السلة كقالب متكرر"
            className={`min-h-9 flex-1 py-1.5 text-xs ${SECONDARY_BTN_CLS}`}
          >
            <Save className="h-4 w-4" strokeWidth={1.75} /> حفظ قالب
          </button>
          <button
            type="button"
            onClick={() => {
              loadTemplates();
              setTplOpen(true);
            }}
            title="تحميل قالب محفوظ"
            className={`min-h-9 flex-1 py-1.5 text-xs ${SECONDARY_BTN_CLS}`}
          >
            <FolderOpen className="h-4 w-4" strokeWidth={1.75} /> القوالب ({number(templates.length)})
          </button>
        </div>

        <div className="space-y-3 border-b border-border px-5 py-3.5">
          <div className="relative">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <User className="h-4 w-4" strokeWidth={1.75} /> الزبون
            </label>
            <div className="relative">
              <input
                value={customer ? customer.name : custQuery}
                onChange={(e) => {
                  setCustQuery(e.target.value);
                  setCustomer(null);
                  setCustOpen(true);
                }}
                onFocus={() => setCustOpen(true)}
                onBlur={() => setTimeout(() => setCustOpen(false), 150)}
                placeholder="زبون عابر"
                className={`${INPUT_CLS} min-h-10 pe-9`}
              />
              {customer && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setCustomer(null);
                  }}
                  title="رجوع لزبون عابر"
                  aria-label="إلغاء تحديد الزبون"
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-destructive"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              )}
            </div>
            {custOpen && (
              <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
                {filteredCustomers.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pickCustomer(c);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start hover:bg-muted"
                  >
                    <User className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <span className="truncate text-sm text-foreground">{c.name}</span>
                    {c.phone && <span className="num-tabular ms-auto shrink-0 text-xs text-muted-foreground">{c.phone}</span>}
                  </button>
                ))}
                {custQuery.trim() &&
                  !filteredCustomers.some(
                    (c) => c.name.toLowerCase() === custQuery.trim().toLowerCase()
                  ) && (
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        quickAddCustomer();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-semibold text-primary hover:bg-accent"
                    >
                      <UserPlus className="h-4 w-4 shrink-0" strokeWidth={1.75} /> إضافة &quot;{custQuery.trim()}&quot;
                    </button>
                  )}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Percent className="h-4 w-4" strokeWidth={1.75} /> التخفيض
            </label>
            <div className="flex items-center gap-2">
              <div className={`${SEGMENT_WRAP_CLS} shrink-0 flex-nowrap`}>
                <button
                  type="button"
                  onClick={() => setDiscountMode('percent')}
                  className={`min-h-8 px-3 py-1 text-xs whitespace-nowrap ${segmentBtnCls(discountMode === 'percent')}`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountMode('amount')}
                  className={`min-h-8 px-3 py-1 text-xs whitespace-nowrap ${segmentBtnCls(discountMode === 'amount')}`}
                >
                  دج
                </button>
              </div>
              <input
                type="number"
                min="0"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder={discountMode === 'percent' ? '0 – 100 %' : '0.00 دج'}
                className={`${INPUT_CLS} num-tabular min-h-10 min-w-0 flex-1`}
              />
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center text-muted-foreground">
              <ShoppingCart className="mb-2 h-8 w-8" strokeWidth={1.75} />
              <p className="text-sm">اضغط على المنتجات لإضافتها إلى السلة</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {cart.map((l) => (
                <li
                  key={l.product_id}
                  className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {l.name}
                      {l.is_bundle && (
                        <span className="ms-1.5 rounded-md border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          حزمة
                        </span>
                      )}
                      {l.is_service && (
                        <span className="ms-1.5 rounded-md border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          خدمة
                        </span>
                      )}
                    </p>
                    <p className="num-tabular text-xs text-muted-foreground">{currency(l.sell_price)} للوحدة</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => changeQty(l.product_id, -1)}
                      aria-label="إنقاص الكمية"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Minus className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <span className="num-tabular w-6 text-center text-sm font-bold text-foreground">{l.quantity}</span>
                    <button
                      type="button"
                      onClick={() => changeQty(l.product_id, 1)}
                      aria-label="زيادة الكمية"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  <span className="num-tabular w-20 text-end text-sm font-bold text-foreground">
                    {currency(l.sell_price * l.quantity)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCart((c) => c.filter((x) => x.product_id !== l.product_id))}
                    aria-label="حذف من السلة"
                    className="rounded-lg p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-border px-5 py-4">
          {error && (
            <div className={`mb-3 ${ALERT_ERROR_CLS}`}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <div className="mb-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>المجموع الفرعي</span>
              <span className="num-tabular text-foreground">{currency(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-success">
                <span>التخفيض</span>
                <span className="num-tabular">−{currency(discountAmount)}</span>
              </div>
            )}
            {taxAmount > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span className="num-tabular">الضريبة (TVA {taxRate}%)</span>
                <span className="num-tabular text-foreground">{currency(taxAmount)}</span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-border pt-2">
              <span className="font-semibold text-foreground">الإجمالي</span>
              <span className="num-tabular text-2xl font-bold text-primary">{currency(grandTotal)}</span>
            </div>
          </div>

          {settings.quickDirectSale ? (
            <div className="flex gap-2">
              <GlowButton
                onClick={() =>
                  confirmSale({
                    payment_method: payment,
                    discount: discountAmount,
                    tax_rate: taxRate,
                    amount_received: grandTotal,
                    change_due: 0,
                  }).catch(() => {})
                }
                disabled={cart.length === 0 || submitting}
                className="flex-1 py-3"
              >
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} /> بيع فوري ({currency(grandTotal)})
              </GlowButton>
              <button
                type="button"
                onClick={() => setCheckout(true)}
                disabled={cart.length === 0 || submitting}
                title="تفاصيل التوصيل والباقي"
                className={`${SECONDARY_BTN_CLS} px-3 text-xs`}
              >
                توصيل / باقي
              </button>
            </div>
          ) : (
            <GlowButton
              onClick={() => setCheckout(true)}
              disabled={cart.length === 0 || submitting}
              className="w-full py-3"
            >
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} /> تأكيد البيع ({currency(grandTotal)})
            </GlowButton>
          )}
        </div>
      </aside>

      {success && (
        <div className={MODAL_OVERLAY_CLS}>
          <div className={`w-full max-w-sm p-8 text-center ${MODAL_PANEL_CLS}`}>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[var(--success-border)] bg-[var(--success-soft)]">
              <CheckCircle2 className="h-8 w-8 text-success" strokeWidth={1.75} />
            </div>
            <h2 className="mt-4 text-xl font-bold text-foreground">تمت عملية البيع</h2>
            <p className="num-tabular mt-1 font-mono text-sm font-medium text-muted-foreground">
              {success.invoice_number}
            </p>
            <p className="num-tabular mt-1 text-2xl font-bold text-primary">
              {currency((success.total_sell_amount || 0) + (success.tax_amount || 0) + (success.delivery_fee || 0))}
            </p>
            {success.delivery_fee > 0 && (
              <p className="num-tabular mt-1 text-xs text-muted-foreground">
                شامل التوصيل {currency(success.delivery_fee)} · {success.customer_name}
              </p>
            )}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <GlowButton onClick={openPrint} className="w-full">
                <Printer className="h-4 w-4" strokeWidth={1.75} /> طباعة الوصل
              </GlowButton>
              <button
                type="button"
                onClick={() => setSuccess(null)}
                className={SECONDARY_BTN_CLS}
              >
                بيع جديد
              </button>
            </div>
          </div>
        </div>
      )}

      {checkout && (
        <CheckoutModal
          subtotal={subtotal}
          discountAmount={discountAmount}
          taxRate={taxRate}
          taxAmount={taxAmount}
          payment={payment}
          itemCount={itemCount}
          submitting={submitting}
          error={error}
          onConfirm={async (orderInfo) => {
            try {
              await confirmSale(orderInfo);
              setCheckout(false);
            } catch {
              /* keep modal open — error shown inside it */
            }
          }}
          onClose={() => setCheckout(false)}
        />
      )}

      {printInvoice && (
        <PrintInvoiceModal
          invoices={printInvoice}
          title={`فاتورة ${printInvoice[0].invoice_number}`}
          onClose={() => setPrintInvoice(null)}
        />
      )}

      {saveOpen && (
        <div className={MODAL_OVERLAY_CLS}>
          <div className={`w-full max-w-sm p-6 ${MODAL_PANEL_CLS}`}>
            <h3 className="text-lg font-bold text-foreground">حفظ السلة كقالب</h3>
            <p className="num-tabular mt-1 text-xs text-muted-foreground">
              {number(itemCount)} عناصر · {currency(subtotal)} · لإعادة الاستخدام السريع لاحقاً
            </p>
            <input
              autoFocus
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveTemplate();
              }}
              placeholder="اسم القالب — مثال: تعبئة حبر شهرية"
              className={`mt-4 ${INPUT_CLS}`}
            />
            <input
              value={tplNote}
              onChange={(e) => setTplNote(e.target.value)}
              placeholder="ملاحظة (اختياري)"
              className={`mt-2.5 ${INPUT_CLS}`}
            />
            <div className="mt-5 flex gap-2.5">
              <GlowButton
                onClick={saveTemplate}
                disabled={!tplName.trim()}
                className="flex-1"
              >
                <Save className="h-4 w-4" strokeWidth={1.75} /> حفظ القالب
              </GlowButton>
              <button
                type="button"
                onClick={() => setSaveOpen(false)}
                className={SECONDARY_BTN_CLS}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {tplOpen && (
        <div className={MODAL_OVERLAY_CLS}>
          <div className={`flex max-h-[85vh] w-full max-w-lg flex-col ${MODAL_PANEL_CLS}`}>
            <div className="flex items-center gap-3 border-b border-border px-6 py-4">
              <h3 className="text-lg font-bold text-foreground">قوالب الفواتير المحفوظة</h3>
              <input
                value={tplSearch}
                onChange={(e) => setTplSearch(e.target.value)}
                placeholder="بحث في القوالب…"
                className={`ms-auto min-h-9 w-44 ${INPUT_CLS}`}
              />
              <button
                type="button"
                onClick={() => setTplOpen(false)}
                aria-label="إغلاق"
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {templates.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  لا توجد قوالب بعد — أضف منتجات للسلة ثم اختر &quot;حفظ قالب&quot;
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {templates
                    .filter((t) =>
                      `${t.name} ${t.note}`.toLowerCase().includes(tplSearch.toLowerCase())
                    )
                    .map((t) => {
                      const total = t.items.reduce((s, i) => {
                        const p = products.find((x) => x.id === i.product_id);
                        return s + (p ? p.sell_price * i.quantity : 0);
                      }, 0);
                      return (
                        <li
                          key={t.id}
                          className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">{t.name}</p>
                            <p className="num-tabular text-xs text-muted-foreground">
                              {number(t.items.reduce((s, i) => s + i.quantity, 0))} عناصر · {currency(total)}
                              {t.note && ` · ${t.note}`}
                            </p>
                          </div>
                          <GlowButton
                            onClick={() => loadTemplate(t)}
                            className="min-h-9 px-3 py-1.5 text-xs"
                          >
                            <ShoppingCart className="h-4 w-4" strokeWidth={1.75} /> تحميل
                          </GlowButton>
                          <button
                            type="button"
                            onClick={() => deleteTemplate(t)}
                            title="حذف القالب"
                            aria-label="حذف القالب"
                            className="rounded-xl p-2 text-muted-foreground hover:bg-[var(--destructive-soft)] hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {zopen && (
        <div className={MODAL_OVERLAY_CLS}>
          <div className={`flex h-[90vh] w-full max-w-2xl flex-col ${MODAL_PANEL_CLS}`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-4">
              <h3 className="text-lg font-bold text-foreground">تقرير إقفال اليومية (Z)</h3>
              <div className="ms-auto flex flex-wrap items-center gap-2">
                <div className="relative">
                  <CalendarDays className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
                  <input
                    type="date"
                    value={zdate}
                    onChange={(e) => setZdate(e.target.value)}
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
                  onClick={() =>
                    handleZDownload(
                      api.print.zreportPdfUrl(zdate, zPaperSize, true),
                      `zreport-${zdate}.pdf`
                    )
                  }
                  className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
                >
                  {zDownloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Download className="h-4 w-4" strokeWidth={1.75} />
                  )}{' '}
                  PDF
                </button>
                <GlowButton onClick={doZprint} disabled={zPrinting} className="min-h-9 px-3.5 py-1.5 text-xs">
                  {zPrinting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> جاري الطباعة…
                    </>
                  ) : (
                    <>
                      <Printer className="h-4 w-4" strokeWidth={1.75} /> طباعة
                    </>
                  )}
                </GlowButton>
                <button
                  type="button"
                  aria-label="إغلاق"
                  onClick={() => {
                    setZopen(false);
                    setZPrintError('');
                    setZPrintStatus(null);
                    if (searchParams.get('z')) {
                      const next = new URLSearchParams(searchParams);
                      next.delete('z');
                      setSearchParams(next, { replace: true });
                    }
                  }}
                  className="rounded-xl p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
            {zPrintError && (
              <div className="border-b border-border px-6 py-2.5">
                <div className={ALERT_ERROR_CLS}>
                  <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} /> {zPrintError}
                </div>
              </div>
            )}
            {zPrintStatus && (
              <div className="border-b border-border px-6 py-2.5">
                <div className={`justify-between text-xs ${ALERT_SUCCESS_CLS}`}>
                  <span className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    تمت الطباعة عبر {zPrintStatus.engine} ({zPrintStatus.printer_target})
                  </span>
                  {zPrintStatus.output_path && (
                    <button
                      type="button"
                      onClick={() =>
                        handleZDownload(
                          api.print.jobFileUrl(zPrintStatus.id),
                          `zreport-${zdate}.pdf`
                        )
                      }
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
                  <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.75} />
                </div>
              )}
              {zreport && <ZReportDoc report={zreport} />}
            </div>
          </div>
        </div>
      )}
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
  const methodRows = ['cash'].map((k) => ({
    key: k,
    label: PAYMENT_LABELS[k],
    ...report.methods[k],
  }));
  return (
    <div dir="rtl" className="mx-auto w-full max-w-2xl p-6 text-slate-900">
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
        <div>
          {storeLogo ? (
            <img
              src={storeLogo}
              alt={storeName}
              className="mb-1 h-12 w-12 object-contain"
            />
          ) : (
            <p className="flex items-center gap-2 text-2xl font-black">
              <Boxes className="h-6 w-6" strokeWidth={1.75} />
              {storeName}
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
            <th className="py-2 text-end font-semibold">الإجمالي</th>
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
            <td className="py-2">المجموع</td>
            <td className="num-tabular py-2 text-end">{number(report.totals.invoices)}</td>
            <td className="num-tabular py-2 text-end">{currency(report.totals.sell)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-300 p-4">
          <p className="text-xs font-bold text-slate-500">ملخص المبيعات</p>
          <div className="mt-2 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span>صافي المبيعات (السلع)</span>
              <span className="num-tabular font-semibold">{currency(report.totals.sell)}</span>
            </div>
            <div className="flex justify-between">
              <span>التخفيضات الممنوحة</span>
              <span className="num-tabular font-semibold text-emerald-700">−{currency(report.totals.discount)}</span>
            </div>
            <div className="flex justify-between">
              <span>رسوم التوصيل</span>
              <span className="num-tabular font-semibold">{currency(report.totals.delivery)}</span>
            </div>
            <div className="flex justify-between">
              <span>تكلفة السلع</span>
              <span className="num-tabular font-semibold">{currency(report.totals.buy)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5">
              <span className="font-bold">إجمالي الربح</span>
              <span className="num-tabular font-black">{currency(report.totals.profit)}</span>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-300 p-4">
          <p className="text-xs font-bold text-slate-500">صندوق النقد</p>
          <div className="mt-2 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span>الفواتير النقدية</span>
              <span className="num-tabular font-semibold">{number(report.methods.cash.count)}</span>
            </div>
            <div className="flex justify-between">
              <span>المبالغ المستلمة</span>
              <span className="num-tabular font-semibold">{currency(report.methods.cash.received)}</span>
            </div>
            <div className="flex justify-between">
              <span>الباقي المُرجع</span>
              <span className="num-tabular font-semibold">−{currency(report.methods.cash.change)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5">
              <span className="font-bold">الرصيد الصافي في الدرج</span>
              <span className="num-tabular font-black">
                {currency(Math.max(report.methods.cash.received - report.methods.cash.change, 0))}
              </span>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-6 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500">
        <span className="num-tabular">
          {number(report.totals.items)} قطعة مباعة عبر {number(report.totals.invoices)} فاتورة
        </span>
        <span className="num-tabular">{storeName} — {report.date}</span>
      </p>
    </div>
  );
}
