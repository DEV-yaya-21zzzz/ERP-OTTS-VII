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
  PackagePlus,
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
  PauseCircle,
  Wallet,
  ExternalLink,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import { calculateCashTimbre, PAYMENT_LABELS, resolveUnitPrice, roundMoney } from '../lib/fiscal';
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
} from '../lib/ui';
import PrintInvoiceModal from '../components/PrintInvoiceModal';
import CheckoutModal from '../components/CheckoutModal';
import ShiftModal from '../components/ShiftModal';
import QuickProductModal from '../components/QuickProductModal';
import ConfirmDialog from '../components/ConfirmDialog';
import GlowButton from '../components/GlowButton';
import GlowSearchInput from '../components/GlowSearchInput';
import EntityAvatar from '../components/EntityAvatar';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';

const PARKED_KEY = 'erp-otts:parked-carts';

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
  const [parkedCarts, setParkedCarts] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(PARKED_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  });
  const [error, setError] = useState('');
  const [missingBarcode, setMissingBarcode] = useState('');
  const [quickProdModal, setQuickProdModal] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const [printInvoice, setPrintInvoice] = useState(null);
  const [checkout, setCheckout] = useState(false);
  const [payment, setPayment] = useState('cash');
  const [discountMode, setDiscountMode] = useState('percent');
  const [discountInput, setDiscountInput] = useState('');
  const [customers, setCustomers] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [custQuery, setCustQuery] = useState('');
  const [custOpen, setCustOpen] = useState(false);
  const [quickCustModal, setQuickCustModal] = useState(null);
  const [quickCustPhone, setQuickCustPhone] = useState('');
  const [templates, setTemplates] = useState([]);
  const [saveOpen, setSaveOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplNote, setTplNote] = useState('');
  const [tplSearch, setTplSearch] = useState('');
  const [shift, setShift] = useState(null);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [zopen, setZopen] = useState(() => searchParams.get('z') === '1');
  const [zdate, setZdate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [zreport, setZreport] = useState(null);
  const [zloading, setZloading] = useState(false);
  const [zPaperSize, setZPaperSize] = useState('thermal_80');
  const [zPrinting, setZPrinting] = useState(false);
  const [zDownloading, setZDownloading] = useState(false);
  const [zPrintStatus, setZPrintStatus] = useState(null);
  const [zPrintError, setZPrintError] = useState('');
  const searchRef = useRef(null);
  const cartAsideRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(PARKED_KEY, JSON.stringify(parkedCarts));
    } catch {
      /* ignore */
    }
  }, [parkedCarts]);

  useEffect(() => {
    if (searchParams.get('z') === '1') {
      setZdate(new Date().toLocaleDateString('en-CA'));
      setZopen(true);
    }
  }, [searchParams]);

  const loadShift = useCallback(() => {
    api.shifts
      .current()
      .then((res) => setShift(res.shift || null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadShift();
  }, [loadShift]);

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

  const refreshCustomers = useCallback(() => {
    api.customers
      .list({ limit: 1000 })
      .then((list) => {
        const arr = Array.isArray(list) ? list : list?.items || [];
        setCustomers(arr);
        const paramId = searchParams.get('customer');
        if (paramId) {
          const hit = arr.find((c) => c.id === paramId);
          if (hit) setCustomer(hit);
        }
      })
      .catch(() => {});
  }, [searchParams]);

  useEffect(() => {
    refreshCustomers();
  }, [refreshCustomers]);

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

  const addToCart = useCallback(
    (p) => {
      setError('');
      setMissingBarcode('');
      if (!settings.allowNegativeStock && !p.is_service && !p.is_bundle && (p.stock_quantity || 0) <= 0) {
        setError(`المنتج "${p.name}" نافد من المخزون (الكمية 0)`);
        return;
      }
      setCart((c) => {
        const existing = c.find((l) => l.product_id === p.id);
        const nextQty = existing ? existing.quantity + 1 : 1;
        if (!settings.allowNegativeStock && !p.is_service && !p.is_bundle && nextQty > (p.stock_quantity || 0)) {
          setError(`الكمية المتوفرة للمنتج "${p.name}" هي ${p.stock_quantity} فقط`);
          return c;
        }
        const unitPrice = resolveUnitPrice(p, customer, nextQty);
        if (existing) {
          return c.map((l) =>
            l.product_id === p.id
              ? { ...l, quantity: nextQty, sell_price: unitPrice }
              : l
          );
        }
        return [
          ...c,
          {
            product_id: p.id,
            name: p.name,
            sell_price: unitPrice,
            buy_price: p.buy_price || 0,
            stock_quantity: p.stock_quantity,
            wholesale_price: p.wholesale_price || 0,
            half_wholesale_price: p.half_wholesale_price || 0,
            wholesale_min_qty: p.wholesale_min_qty || 10,
            quantity: 1,
            is_bundle: p.is_bundle,
            is_service: p.is_service,
          },
        ];
      });
    },
    [customer, settings.allowNegativeStock]
  );

  // Park / Hold cart
  const parkCurrentCart = useCallback(() => {
    if (cart.length === 0) return;
    if (parkedCarts.length >= 5) {
      setError('الحد الأقصى للسلات المعلّقة هو 5 سلات');
      return;
    }
    const label = customer?.name || `سلة #${parkedCarts.length + 1}`;
    setParkedCarts((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        label,
        cart,
        customer,
        discountMode,
        discountInput,
        payment,
        at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setCart([]);
    setCustomer(null);
    setDiscountInput('');
    setError('');
  }, [cart, customer, discountMode, discountInput, payment, parkedCarts.length]);

  const resumeParkedCart = (parked) => {
    setCart(parked.cart || []);
    setCustomer(parked.customer || null);
    setDiscountMode(parked.discountMode || 'percent');
    setDiscountInput(parked.discountInput || '');
    setPayment(parked.payment || 'cash');
    setParkedCarts((prev) => prev.filter((x) => x.id !== parked.id));
  };

  // --- Barcode Scanner + Keyboard Shortcuts ---
  const barcodeBuffer = useRef('');
  const lastKeyTime = useRef(0);
  const allProductsRef = useRef([]);

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (checkout || saveOpen || tplOpen || success || printInvoice || quickProdModal || shiftModalOpen || confirmState || quickCustModal) {
        return;
      }

      if (e.key === 'F4') {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (e.key === 'F2' && cart.length > 0) {
        e.preventDefault();
        setCheckout(true);
        return;
      }
      if (e.key === 'F8' && cart.length > 0) {
        e.preventDefault();
        parkCurrentCart();
        return;
      }

      const now = Date.now();
      if (now - lastKeyTime.current > 75) {
        barcodeBuffer.current = '';
      }

      if (e.key === 'Enter') {
        const code = barcodeBuffer.current.trim();
        const codeLower = code.toLowerCase();
        if (code.length >= 2) {
          e.preventDefault();
          e.stopPropagation();

          const pool = allProductsRef.current.length > 0 ? allProductsRef.current : products;
          const hit = pool.find((p) => (p.barcode || '').trim().toLowerCase() === codeLower);

          if (hit) {
            if (settings.barcodeSound) playScanBeep();
            addToCart(hit);
            if (document.activeElement === searchRef.current) {
              setSearch('');
            }
          } else {
            setError(`المنتج ذو الباركود (${code}) غير مسجل في النظام`);
            setMissingBarcode(code);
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
  }, [
    products,
    cart.length,
    checkout,
    saveOpen,
    tplOpen,
    success,
    printInvoice,
    quickProdModal,
    shiftModalOpen,
    confirmState,
    quickCustModal,
    settings.barcodeSound,
    addToCart,
    parkCurrentCart,
  ]);

  const setLineQuantity = (productId, rawQty) => {
    const line = cart.find((l) => l.product_id === productId);
    if (!line) return;
    const qty = Math.round(Number(rawQty) || 0);
    if (qty <= 0) {
      setCart((c) => c.filter((l) => l.product_id !== productId));
      return;
    }
    if (!settings.allowNegativeStock && !line.is_service && !line.is_bundle && qty > (line.stock_quantity || 0)) {
      setError(`الكمية المتوفرة لـ "${line.name}" هي ${line.stock_quantity} فقط`);
      return;
    }
    setError('');
    setCart((c) =>
      c.map((l) => {
        if (l.product_id !== productId) return l;
        const nextPrice = resolveUnitPrice({ ...l, sell_price: l.sell_price }, customer, qty);
        return { ...l, quantity: qty, sell_price: nextPrice };
      })
    );
  };

  const changeQty = (productId, delta) => {
    const line = cart.find((l) => l.product_id === productId);
    if (!line) return;
    setLineQuantity(productId, line.quantity + delta);
  };

  const clearCart = () => {
    if (cart.length === 0) return;
    setConfirmState({
      title: 'تفريغ سلة المبيعات',
      message: 'هل تريد حذف جميع العناصر من السلة الحالية؟',
      danger: true,
      confirmLabel: 'تفريغ السلة',
      onConfirm: () => {
        setCart([]);
        setDiscountInput('');
        setError('');
        setMissingBarcode('');
        setConfirmState(null);
      },
    });
  };

  const subtotal = useMemo(() => roundMoney(cart.reduce((s, l) => s + l.sell_price * l.quantity, 0)), [cart]);
  const itemCount = useMemo(() => cart.reduce((s, l) => s + l.quantity, 0), [cart]);

  const maxDiscountPct = Math.min(100, Math.max(0, Number(settings.maxDiscountPercent ?? 100)));
  const taxRate =
    settings.taxRegime === 'ifu'
      ? 0
      : Math.min(100, Math.max(0, Number(settings.taxRate) || 0));

  const discountAmount = useMemo(() => {
    if (!discountInput) return 0;
    const v = Math.max(0, Number(discountInput) || 0);
    if (discountMode === 'percent') {
      const cappedPct = Math.min(v, maxDiscountPct);
      return roundMoney(Math.min(subtotal, (subtotal * cappedPct) / 100));
    }
    const maxAllowedAmount = (subtotal * maxDiscountPct) / 100;
    return roundMoney(Math.min(subtotal, maxAllowedAmount, v));
  }, [subtotal, discountInput, discountMode, maxDiscountPct]);

  const taxableTotal = Math.max(0, roundMoney(subtotal - discountAmount));
  const taxAmount = roundMoney(taxableTotal * (taxRate / 100));
  const preTimbreTotal = roundMoney(taxableTotal + taxAmount);
  const timbreAmount = calculateCashTimbre(preTimbreTotal, payment, !!settings.enableTimbreFiscal);
  const grandTotal = roundMoney(preTimbreTotal + timbreAmount);

  useEffect(() => {
    const payload = {
      items: cart.map((l) => ({
        product_id: l.product_id,
        name: l.name,
        quantity: l.quantity,
        unit_sell_price: l.sell_price,
      })),
      subtotal,
      discount: discountAmount,
      taxAmount,
      timbreAmount,
      deliveryFee: 0,
      grandTotal,
      paymentMethod: payment,
      customerName: customer?.name || '',
      completedInvoice: success && cart.length === 0 ? success : null,
    };
    try {
      localStorage.setItem('erp-otts:customer-display-state', JSON.stringify(payload));
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('erp-customer-display');
        ch.postMessage(payload);
        ch.close();
      }
    } catch {
      /* ignore broadcast errors */
    }
    window.electronApp?.syncCustomerDisplay?.(payload);
  }, [cart, subtotal, discountAmount, taxAmount, timbreAmount, grandTotal, payment, customer, success]);

  const confirmSale = async (orderInfo = {}) => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    setError('');
    let created;
    try {
      created = await api.invoices.create({
        items: cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity })),
        tax_rate: taxRate,
        shift_id: shift?.id || null,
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
    setCustomer(null);
    setSuccess(created);
    setSubmitting(false);
    loadShift();
    refreshCustomers();
    try {
      await load();
    } catch {
      /* ignore catalog refresh error after successful sale */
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
      const q = search.trim();
      const qLower = q.toLowerCase();
      if (!q) return;
      const pool = allProductsRef.current.length > 0 ? allProductsRef.current : products;
      const hit = pool.find((p) => (p.barcode || '').trim().toLowerCase() === qLower);
      if (hit) {
        e.preventDefault();
        if (settings.barcodeSound) playScanBeep();
        addToCart(hit);
        setSearch('');
      }
    }
  };

  const pickCustomer = (c) => {
    setCustomer(c);
    setCustOpen(false);
    setCustQuery('');
    if (c.discount_percent > 0 && !discountInput) {
      setDiscountMode('percent');
      setDiscountInput(String(Math.min(maxDiscountPct, c.discount_percent)));
    }
  };

  const openQuickAddCustomer = () => {
    const name = custQuery.trim();
    if (!name) return;
    setQuickCustModal({ name });
    setQuickCustPhone('');
    setCustOpen(false);
  };

  const submitQuickCustomer = async (e) => {
    e.preventDefault();
    if (!quickCustModal?.name) return;
    try {
      const created = await api.customers.create({
        name: quickCustModal.name,
        phone: quickCustPhone.trim(),
      });
      setCustomers((cs) => [...cs, created]);
      pickCustomer(created);
      setQuickCustModal(null);
      setQuickCustPhone('');
    } catch (err) {
      setError(err.message);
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

  const applyTemplateItems = (t) => {
    const pool = allProductsRef.current.length > 0 ? allProductsRef.current : products;
    const loaded = t.items
      .map((i) => ({ product: pool.find((p) => p.id === i.product_id), qty: i.quantity }))
      .filter((x) => x.product)
      .map(({ product, qty }) => ({
        product_id: product.id,
        name: product.name,
        sell_price: resolveUnitPrice(product, customer, qty),
        buy_price: product.buy_price || 0,
        stock_quantity: product.stock_quantity,
        quantity: qty,
        is_bundle: product.is_bundle,
        is_service: product.is_service,
      }));
    setCart(loaded);
    setDiscountMode(t.discount_mode || 'percent');
    setDiscountInput(t.discount_value ? String(t.discount_value) : '');
    setTplOpen(false);
  };

  const loadTemplate = (t) => {
    if (cart.length > 0) {
      setConfirmState({
        title: 'استبدال السلة بالقالب',
        message: 'سيتم استبدال السلة الحالية بمحتوى القالب. هل تريد المتابعة؟',
        confirmLabel: 'استبدال السلة',
        onConfirm: () => {
          applyTemplateItems(t);
          setConfirmState(null);
        },
      });
      return;
    }
    applyTemplateItems(t);
  };

  const deleteTemplate = (t) => {
    setConfirmState({
      title: 'حذف القالب',
      message: `هل تريد حذف القالب "${t.name}" نهائياً؟`,
      danger: true,
      confirmLabel: 'حذف القالب',
      onConfirm: async () => {
        try {
          await api.templates.remove(t.id);
          loadTemplates();
        } catch (e) {
          setError(e.message);
        } finally {
          setConfirmState(null);
        }
      },
    });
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

  const thresholdFallback = Number(settings.lowStockThreshold) || 5;
  const compact = !!settings.compactCards;

  const q = search.trim().toLowerCase();
  const filtered = products.filter((p) => {
    if (q) {
      const hit =
        (p.name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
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
    `${c.name} ${c.code || ''} ${c.phone || ''} ${c.phone2 || ''}`.toLowerCase().includes(custQuery.toLowerCase())
  );

  return (
    <div className="flex h-full flex-col gap-6 pb-20 lg:flex-row lg:pb-0">
      <div className="min-w-0 flex-1">
        {/* Top Toolbar: Shift Pill + Quick Reports + Z-Report */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-foreground">كتالوج البيع السريع</h2>
            <button
              type="button"
              onClick={() => setShiftModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                shift
                  ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-success hover:opacity-90'
                  : 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-warning hover:opacity-90'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" strokeWidth={1.75} />
              {shift
                ? `وردية مفتوحة · المتوقع ${currency(shift.summary?.expectedDrawer || 0)}`
                : 'فتح وردية صندوق'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickProdModal({ initialBarcode: search.trim() })}
              className={`${SECONDARY_BTN_CLS} min-h-10 px-3 py-2 text-xs`}
            >
              <PackagePlus className="h-4 w-4 text-primary" strokeWidth={1.75} /> منتج سريع
            </button>
            <Link to="/reports" className={`${SECONDARY_BTN_CLS} min-h-10 px-3.5 py-2 text-xs`}>
              <FileText className="h-4 w-4 text-primary" strokeWidth={1.75} /> التقارير والفواتير
            </Link>
            <button
              type="button"
              onClick={() => {
                setZdate(new Date().toLocaleDateString('en-CA'));
                setZopen(true);
              }}
              className={`${SECONDARY_BTN_CLS} min-h-10 px-3.5 py-2 text-xs`}
            >
              <ReceiptText className="h-4 w-4 text-primary" strokeWidth={1.75} /> إقفال اليومية (Z)
            </button>
          </div>
        </div>

        {/* Search + Barcode */}
        <div className="mb-4">
          <GlowSearchInput
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="ابحث عن منتج أو امسح الباركود مباشرة (F4)…"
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

        {/* Category Filter Pills */}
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

        {/* Toggleable Quick Services */}
        {settings.showQuickServicesBar !== false && (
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
        )}

        {/* Missing Barcode Prompt */}
        {missingBarcode && (
          <div className={`mb-4 justify-between ${ALERT_ERROR_CLS}`}>
            <span className="flex items-center gap-2 text-xs">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              الباركود &quot;{missingBarcode}&quot; غير مسجّل.
            </span>
            <button
              type="button"
              onClick={() => {
                setQuickProdModal({ initialBarcode: missingBarcode });
                setMissingBarcode('');
              }}
              className="rounded-lg border border-border bg-card px-3 py-1 text-xs font-bold text-primary hover:bg-muted"
            >
              + إنشاء منتج بهذا الباركود
            </button>
          </div>
        )}

        {/* Catalog Grid */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card py-16 text-muted-foreground">
            <PackageX className="mb-2 h-8 w-8" strokeWidth={1.75} />
            <p className="font-semibold text-foreground">لا توجد منتجات أو خدمات مطابقة</p>
          </div>
        ) : (
          <div
            className={`grid gap-3.5 ${
              compact
                ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'
                : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
            }`}
          >
            {filtered.map((p) => {
              const inCart = cart.find((l) => l.product_id === p.id);
              const outOfStock = !settings.allowNegativeStock && !p.is_service && !p.is_bundle && (p.stock_quantity || 0) <= 0;
              const minThres = (p.min_stock || 0) > 0 ? p.min_stock : thresholdFallback;
              return (
                <button
                  type="button"
                  key={p.id}
                  disabled={outOfStock}
                  onClick={() => addToCart(p)}
                  className={`group relative flex h-full flex-col overflow-hidden text-start ${CARD_CLS} ${
                    outOfStock
                      ? 'cursor-not-allowed opacity-50'
                      : inCart
                        ? 'border-primary ring-2 ring-ring/30'
                        : 'hover:border-primary/40 hover:shadow-sm'
                  }`}
                >
                  <div className={`relative flex w-full shrink-0 items-center justify-center border-b border-border bg-muted/40 ${compact ? 'h-20' : 'h-24'}`}>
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
                        <Layers className="h-3.5 w-3.5" strokeWidth={1.75} /> حزمة
                      </span>
                    )}
                    {inCart && (
                      <span className="num-tabular absolute end-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground shadow">
                        {inCart.quantity}
                      </span>
                    )}
                  </div>
                  <div className={`flex flex-1 flex-col justify-between ${compact ? 'p-2.5' : 'p-3.5'}`}>
                    <p className="line-clamp-2 text-sm font-semibold text-foreground">{p.name}</p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="num-tabular text-sm font-bold text-primary">
                        {currency(resolveUnitPrice(p, customer, 1))}
                      </span>
                      {p.is_service ? (
                        <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          <InfinityIcon className="h-3.5 w-3.5" strokeWidth={1.75} /> خدمة
                        </span>
                      ) : (
                        <span
                          className={`num-tabular text-xs font-semibold ${
                            p.stock_quantity <= 0
                              ? 'text-destructive'
                              : p.stock_quantity <= minThres
                                ? 'text-warning'
                                : 'text-success'
                          }`}
                        >
                          {p.is_bundle ? 'حزمة' : p.stock_quantity <= 0 ? 'نافد' : `متاح ${number(p.stock_quantity)}`}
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

      {/* Sticky Right Cart Sidebar */}
      <aside
        ref={cartAsideRef}
        className={`flex w-full shrink-0 flex-col lg:sticky lg:top-0 lg:h-[calc(100dvh-7.5rem)] lg:w-96 ${CARD_CLS}`}
      >
        <div className="flex items-center gap-2 border-b border-border px-5 py-3.5">
          <ShoppingCart className="h-4 w-4 text-primary" strokeWidth={1.75} />
          <h2 className="font-bold text-foreground">سلة المبيعات</h2>
          <span className="ms-auto flex items-center gap-1.5">
            <span className={BADGE_PRIMARY_CLS}>
              <span className="num-tabular">{number(itemCount)}</span> عناصر
            </span>
            <button
              type="button"
              onClick={parkCurrentCart}
              disabled={cart.length === 0}
              title="تعليق السلة الحالية (F8)"
              aria-label="تعليق السلة"
              className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-primary disabled:opacity-40"
            >
              <PauseCircle className="h-4 w-4" strokeWidth={1.75} />
            </button>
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

        {/* Parked Carts Pills */}
        {parkedCarts.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-b border-border bg-muted/35 px-4 py-2">
            {parkedCarts.map((pk) => (
              <div key={pk.id} className="inline-flex items-center gap-1 rounded-full border border-border bg-card ps-2.5 pe-1 py-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => resumeParkedCart(pk)}
                  className="font-semibold text-primary hover:underline"
                >
                  {pk.label} ({number(pk.cart.reduce((s, l) => s + l.quantity, 0))})
                </button>
                <button
                  type="button"
                  onClick={() => setParkedCarts((prev) => prev.filter((x) => x.id !== pk.id))}
                  aria-label="حذف السلة المعلقة"
                  className="rounded-full p-0.5 text-muted-foreground hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2 border-b border-border px-5 py-2.5">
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

        <div className="space-y-2.5 border-b border-border px-5 py-3">
          {/* Customer Select */}
          <div className="relative">
            <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5">
                {customer ? (
                  <EntityAvatar src={customer.avatar_thumb} name={customer.name} size="xs" />
                ) : (
                  <User className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                الزبون
                {customer && (
                  <Link
                    to={`/customers/${customer.id}`}
                    title="فتح بروفايل الزبون والدفتر"
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" strokeWidth={1.75} /> ملفه
                  </Link>
                )}
              </span>
              {customer && (customer.balance_due || 0) > 0 && (
                <span className="num-tabular text-[11px] font-bold text-destructive">
                  عليه دين: {currency(customer.balance_due)}
                </span>
              )}
              {customer && (customer.advance_balance || 0) > 0 && (
                <span className="num-tabular text-[11px] font-bold text-success">
                  تسبيق متاح: {currency(customer.advance_balance)}
                </span>
              )}
            </label>
            {customer && Number(customer.credit_limit) > 0 && Number(customer.balance_due) >= Number(customer.credit_limit) && (
              <div className="mb-1.5 flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-2.5 py-1 text-[11px] font-semibold text-destructive">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                بلغ سقف الدين المسموح ({currency(customer.credit_limit)})
              </div>
            )}
            <div className="relative">
              <input
                value={customer ? `${customer.name}${customer.code ? ` (${customer.code})` : ''}` : custQuery}
                onChange={(e) => {
                  setCustQuery(e.target.value);
                  setCustomer(null);
                  setCustOpen(true);
                }}
                onFocus={() => setCustOpen(true)}
                onBlur={() => setTimeout(() => setCustOpen(false), 150)}
                placeholder="زبون عابر (ابحث بالاسم أو الهاتف أو الكود)"
                className={`${INPUT_CLS} min-h-9 pe-9 text-xs`}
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
              <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
                {filteredCustomers.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pickCustomer(c);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start hover:bg-muted"
                  >
                    <EntityAvatar src={c.avatar_thumb} name={c.name} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">{c.name}</p>
                      <p className="num-tabular truncate text-[10px] text-muted-foreground">
                        {c.code ? `${c.code}` : ''}{c.phone ? ` · ${c.phone}` : ''}
                      </p>
                    </div>
                    {(c.balance_due || 0) > 0 ? (
                      <span className="num-tabular shrink-0 text-[10px] font-bold text-destructive">
                        {currency(c.balance_due)}
                      </span>
                    ) : (c.advance_balance || 0) > 0 ? (
                      <span className="num-tabular shrink-0 text-[10px] font-bold text-success">
                        +{currency(c.advance_balance)}
                      </span>
                    ) : null}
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
                        openQuickAddCustomer();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-semibold text-primary hover:bg-accent"
                    >
                      <UserPlus className="h-4 w-4 shrink-0" strokeWidth={1.75} /> إضافة &quot;{custQuery.trim()}&quot; (مع الهاتف)
                    </button>
                  )}
              </div>
            )}
          </div>

          {/* Payment Quick Selector & Discount */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                <Wallet className="h-3.5 w-3.5" /> الدفع
              </label>
              <select
                value={payment}
                onChange={(e) => setPayment(e.target.value)}
                className={`${INPUT_CLS} min-h-9 py-1 text-xs`}
              >
                <option value="cash">نقداً</option>
                <option value="card">بطاقة بنكية</option>
                <option value="baridimob">بريدي موب</option>
                <option value="cheque">شيك</option>
                {settings.enableCustomerCredit !== false && customer && (
                  <option value="credit">آجل (كارني)</option>
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                <Percent className="h-3.5 w-3.5" /> التخفيض
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDiscountMode(discountMode === 'percent' ? 'amount' : 'percent')}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-xs font-bold text-primary"
                  title="تبديل نوع التخفيض"
                >
                  {discountMode === 'percent' ? '%' : 'دج'}
                </button>
                <input
                  type="number"
                  min="0"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                  className={`${INPUT_CLS} num-tabular min-h-9 min-w-0 flex-1 py-1 text-xs`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Cart Items */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center text-muted-foreground">
              <ShoppingCart className="mb-2 h-8 w-8" strokeWidth={1.75} />
              <p className="text-sm">اضغط على المنتجات لإضافتها إلى السلة</p>
              <p className="mt-1 text-[11px]">F2 للتأكيد · F4 للباركود · F8 للتعليق</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {cart.map((l) => (
                <li
                  key={l.product_id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-2.5 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{l.name}</p>
                    <p className="num-tabular text-[11px] text-muted-foreground">{currency(l.sell_price)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => changeQty(l.product_id, -1)}
                      aria-label="إنقاص الكمية"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      value={l.quantity}
                      onChange={(e) => setLineQuantity(l.product_id, e.target.value)}
                      aria-label="الكمية"
                      className="num-tabular h-7 w-11 rounded-lg border border-input bg-card text-center text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                    <button
                      type="button"
                      onClick={() => changeQty(l.product_id, 1)}
                      aria-label="زيادة الكمية"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <span className="num-tabular w-16 text-end text-xs font-bold text-foreground">
                    {currency(l.sell_price * l.quantity)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCart((c) => c.filter((x) => x.product_id !== l.product_id))}
                    aria-label="حذف من السلة"
                    className="rounded-lg p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Cart Footer Totals & Checkout */}
        <div className="border-t border-border px-5 py-4">
          {error && (
            <div className={`mb-3 text-xs ${ALERT_ERROR_CLS}`}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <div className="mb-3 space-y-1 text-xs">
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
            {timbreAmount > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>الطابع الجبائي (نقداً)</span>
                <span className="num-tabular text-foreground">{currency(timbreAmount)}</span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-border pt-2">
              <span className="text-sm font-semibold text-foreground">الإجمالي</span>
              <span className="num-tabular text-2xl font-bold text-primary">{currency(grandTotal)}</span>
            </div>
          </div>

          {settings.quickDirectSale && payment !== 'credit' ? (
            <div className="flex gap-2">
              <GlowButton
                onClick={() =>
                  confirmSale({
                    payment_method: payment,
                    discount: discountAmount,
                    tax_rate: taxRate,
                    amount_received: grandTotal,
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
                className={`${SECONDARY_BTN_CLS} px-3 text-xs`}
              >
                خيارات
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

      {/* Mobile Sticky Bottom Cart Summary Bar */}
      {cart.length > 0 && (
        <div className="fixed inset-x-3 bottom-3 z-30 flex items-center justify-between gap-3 rounded-full border border-border bg-card/85 px-4 py-2.5 shadow-xl backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="num-tabular flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
              {number(itemCount)}
            </span>
            <div>
              <p className="num-tabular text-sm font-bold text-foreground">{currency(grandTotal)}</p>
              <p className="text-[11px] text-muted-foreground">{PAYMENT_LABELS[payment]}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => cartAsideRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className={`${SECONDARY_BTN_CLS} min-h-9 rounded-full px-3 py-1.5 text-xs`}
            >
              عرض السلة
            </button>
            <GlowButton
              onClick={() => setCheckout(true)}
              className="min-h-9 rounded-full px-4 py-1.5 text-xs"
            >
              تأكيد (F2)
            </GlowButton>
          </div>
        </div>
      )}

      {/* Sale Success Modal */}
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
              {currency(
                (success.total_sell_amount || 0) +
                  (success.tax_amount || 0) +
                  (success.timbre_amount || 0) +
                  (success.delivery_fee || 0)
              )}
            </p>
            {success.credit_amount > 0 && (
              <p className="num-tabular mt-1 text-xs font-semibold text-destructive">
                آجل (كارني): {currency(success.credit_amount)}
              </p>
            )}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <GlowButton onClick={openPrint} className="w-full">
                <Printer className="h-4 w-4" strokeWidth={1.75} /> طباعة الوصل
              </GlowButton>
              <button type="button" onClick={() => setSuccess(null)} className={SECONDARY_BTN_CLS}>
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
          selectedCustomer={customer}
          itemCount={itemCount}
          submitting={submitting}
          error={error}
          onConfirm={async (orderInfo) => {
            try {
              await confirmSale(orderInfo);
              setCheckout(false);
            } catch {
              /* error shown inside modal */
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

      {quickProdModal && (
        <QuickProductModal
          initialBarcode={quickProdModal.initialBarcode}
          onClose={() => setQuickProdModal(null)}
          onCreated={(created) => {
            setProducts((ps) => [created, ...ps]);
            allProductsRef.current = [created, ...allProductsRef.current];
            addToCart(created);
            setQuickProdModal(null);
            setSearch('');
          }}
        />
      )}

      {shiftModalOpen && (
        <ShiftModal
          shift={shift}
          onClose={() => setShiftModalOpen(false)}
          onUpdated={(nextShift) => {
            setShift(nextShift);
            loadShift();
          }}
        />
      )}

      {quickCustModal && (
        <div className={MODAL_OVERLAY_CLS} onClick={() => setQuickCustModal(null)}>
          <form
            onSubmit={submitQuickCustomer}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm space-y-4 p-6 ${MODAL_PANEL_CLS}`}
          >
            <h3 className="text-base font-bold text-foreground">إضافة الزبون: {quickCustModal.name}</h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">رقم الهاتف (اختياري)</label>
              <input
                autoFocus
                value={quickCustPhone}
                onChange={(e) => setQuickCustPhone(e.target.value)}
                placeholder="05 XX XX XX XX"
                className={INPUT_CLS}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setQuickCustModal(null)} className={SECONDARY_BTN_CLS}>إلغاء</button>
              <GlowButton type="submit">حفظ وتحديد</GlowButton>
            </div>
          </form>
        </div>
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
              <GlowButton onClick={saveTemplate} disabled={!tplName.trim()} className="flex-1">
                <Save className="h-4 w-4" strokeWidth={1.75} /> حفظ القالب
              </GlowButton>
              <button type="button" onClick={() => setSaveOpen(false)} className={SECONDARY_BTN_CLS}>إلغاء</button>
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
              <button type="button" onClick={() => setTplOpen(false)} aria-label="إغلاق" className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted">
                <X className="h-5 w-5" />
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
                    .filter((t) => `${t.name} ${t.note}`.toLowerCase().includes(tplSearch.toLowerCase()))
                    .map((t) => {
                      const total = t.items.reduce((s, i) => {
                        const p = products.find((x) => x.id === i.product_id);
                        return s + (p ? p.sell_price * i.quantity : 0);
                      }, 0);
                      return (
                        <li key={t.id} className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">{t.name}</p>
                            <p className="num-tabular text-xs text-muted-foreground">
                              {number(t.items.reduce((s, i) => s + i.quantity, 0))} عناصر · {currency(total)}
                              {t.note && ` · ${t.note}`}
                            </p>
                          </div>
                          <GlowButton onClick={() => loadTemplate(t)} className="min-h-9 px-3 py-1.5 text-xs">
                            <ShoppingCart className="h-4 w-4" /> تحميل
                          </GlowButton>
                          <button
                            type="button"
                            onClick={() => deleteTemplate(t)}
                            aria-label="حذف القالب"
                            className="rounded-xl p-2 text-muted-foreground hover:bg-[var(--destructive-soft)] hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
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

      {/* Z-Report Modal */}
      {zopen && (
        <div className={MODAL_OVERLAY_CLS}>
          <div className={`flex h-[90vh] w-full max-w-2xl flex-col ${MODAL_PANEL_CLS}`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-4">
              <h3 className="text-lg font-bold text-foreground">تقرير إقفال اليومية (Z)</h3>
              <div className="ms-auto flex flex-wrap items-center gap-2">
                <div className="relative">
                  <CalendarDays className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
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
      )}

      {confirmState && (
        <ConfirmDialog
          open
          {...confirmState}
          onCancel={() => setConfirmState(null)}
        />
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
  const receiptFooter = settings.receiptFooter || store?.receipt_footer || '';

  const methodRows = ['cash', 'card', 'baridimob', 'cheque', 'credit'].map((k) => ({
    key: k,
    label: PAYMENT_LABELS[k] || k,
    ...(report.methods[k] || { count: 0, total: 0 }),
  }));

  const drawerCash =
    (report.methods?.cash?.total || 0) +
    (report.totals?.debtCash || 0) +
    (report.shift ? (report.shift.opening_float || 0) + (report.shift.movements?.in || 0) - (report.shift.movements?.out || 0) : 0);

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
            <td className="num-tabular py-2 text-end">{currency((report.totals.collected || 0) + (report.totals.credit || 0))}</td>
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
