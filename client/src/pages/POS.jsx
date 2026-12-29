import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Infinity as InfinityIcon,
  KeyRound,
  Monitor,
  PenTool,
  Printer,
  Save,
  ShoppingCart,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import { calculateCashTimbre, resolveUnitPrice, roundMoney } from '../lib/fiscal';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import PrintInvoiceModal from '../components/PrintInvoiceModal';
import CheckoutModal from '../components/CheckoutModal';
import ShiftModal from '../components/ShiftModal';
import QuickProductModal from '../components/QuickProductModal';
import CustomerModal from '../components/CustomerModal';
import ConfirmDialog from '../components/ConfirmDialog';
import GlowButton from '../components/GlowButton';
import MultiplyQtyModal from '../components/MultiplyQtyModal';
import PosTotalCard from '../components/pos/PosTotalCard';
import PosBarcodeBar from '../components/pos/PosBarcodeBar';
import PosCartTable from '../components/pos/PosCartTable';
import PosServicesPanel from '../components/pos/PosServicesPanel';
import PosCustomerModal from '../components/pos/PosCustomerModal';
import PosShortcutBar from '../components/pos/PosShortcutBar';
import ZReportModal from '../components/pos/ZReportModal';
import { useSettings } from '../context/SettingsContext';

const PARKED_KEY = 'erp-otts:parked-carts';
const ELECTRONIC_SERVICE_CAT = 'الخدمات الإلكترونية';

const QUICK_SERVICES = [
  { key: 'os-install', label: 'تثبيت نظام', price: 2500, icon: Monitor },
  { key: 'computer-repair', label: 'صيانة حاسوب', price: 1500, icon: Wrench },
  { key: 'paper-printing', label: 'طباعة أوراق', price: 100, icon: Printer },
  { key: 'research-printing', label: 'طباعة بحوث', price: 300, icon: BookOpen },
  { key: 'notebook-custom', label: 'كراس مخصص', price: 400, icon: PenTool },
  { key: 'electronics', label: 'خدمات إلكترونية', price: 2000, icon: Cpu },
  { key: 'license-key', label: 'مفتاح تفعيل', price: 500, icon: KeyRound },
];

const QUICK_ICON_BY_BARCODE = Object.fromEntries(
  QUICK_SERVICES.map((s) => [`QSV-${s.key}`, s.icon])
);

function isElectronicOrServiceProduct(p) {
  if (!p) return false;
  if (p.is_service) return true;
  const cat = (p.category || '').trim();
  return cat === ELECTRONIC_SERVICE_CAT || cat === 'خدمات';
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
  const [barcodeInput, setBarcodeInput] = useState('');
  const [pendingQty, setPendingQty] = useState(null);
  const [cart, setCart] = useState([]);
  const [flashProductId, setFlashProductId] = useState(null);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [mobileTab, setMobileTab] = useState('cart');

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
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  const [payment, setPayment] = useState('cash');
  const [discountMode, setDiscountMode] = useState('percent');
  const [discountInput, setDiscountInput] = useState('');

  const [customers, setCustomers] = useState([]);
  const [customer, setCustomer] = useState(null);

  const [customerModalOpen, setCustomerModalOpen] = useState(false); // F1
  const [addCustomerOpen, setAddCustomerOpen] = useState(false); // F4
  const [quickProdModal, setQuickProdModal] = useState(null); // F5
  const [shift, setShift] = useState(null);
  const [shiftModalOpen, setShiftModalOpen] = useState(false); // F6
  const [checkout, setCheckout] = useState(false);
  const [printInvoice, setPrintInvoice] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [multiplyTarget, setMultiplyTarget] = useState(null); // { mode: 'line', productId } | { mode: 'pending' }

  const [templates, setTemplates] = useState([]);
  const [saveOpen, setSaveOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplNote, setTplNote] = useState('');
  const [tplSearch, setTplSearch] = useState('');

  const [zopen, setZopen] = useState(() => searchParams.get('z') === '1');
  const [zdate, setZdate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [zreport, setZreport] = useState(null);
  const [zloading, setZloading] = useState(false);
  const [completedInvoice, setCompletedInvoice] = useState(null);

  const barcodeRef = useRef(null);
  const toastTimerRef = useRef(null);
  const flashTimerRef = useRef(null);
  const completedTimerRef = useRef(null);
  const barcodeBuffer = useRef('');
  const lastKeyTime = useRef(0);

  useEffect(() => {
    return () => {
      clearTimeout(toastTimerRef.current);
      clearTimeout(flashTimerRef.current);
      clearTimeout(completedTimerRef.current);
    };
  }, []);

  const anyModalOpen = Boolean(
    customerModalOpen ||
      addCustomerOpen ||
      quickProdModal ||
      shiftModalOpen ||
      checkout ||
      printInvoice ||
      confirmState ||
      multiplyTarget ||
      saveOpen ||
      tplOpen ||
      zopen
  );

  const showToast = useCallback((message, extra = null) => {
    setToast({ message, ...extra });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const flashRow = useCallback((productId) => {
    setFlashProductId(productId);
    clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashProductId(null), 500);
  }, []);

  const refocusBarcode = useCallback(() => {
    if (anyModalOpen) return;
    requestAnimationFrame(() => {
      barcodeRef.current?.focus({ preventScroll: true });
    });
  }, [anyModalOpen]);

  useEffect(() => {
    if (!anyModalOpen) {
      const t = setTimeout(() => {
        barcodeRef.current?.focus({ preventScroll: true });
      }, 60);
      return () => clearTimeout(t);
    }
  }, [anyModalOpen]);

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

  const loadProducts = useCallback(async () => {
    try {
      const ps = await api.products.list();
      setProducts(Array.isArray(ps) ? ps : []);
    } catch (e) {
      setError(e.message);
    }
  }, []);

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

  const loadTemplates = useCallback(() => {
    api.templates
      .list()
      .then((res) => setTemplates(Array.isArray(res) ? res : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadShift();
    loadProducts();
    refreshCustomers();
    loadTemplates();
  }, [loadShift, loadProducts, refreshCustomers, loadTemplates]);

  useEffect(() => {
    if (!zopen) return;
    setZloading(true);
    api.dashboard
      .zreport(zdate)
      .then(setZreport)
      .catch((e) => setError(e.message))
      .finally(() => setZloading(false));
  }, [zopen, zdate]);

  // O(1) barcode/SKU lookup index for instant < 1ms scans
  const { barcodeMap, skuMap } = useMemo(() => {
    const bMap = new Map();
    const sMap = new Map();
    for (const p of products) {
      if (p.barcode) bMap.set(String(p.barcode).trim().toLowerCase(), p);
      if (p.sku) sMap.set(String(p.sku).trim().toLowerCase(), p);
    }
    return { barcodeMap: bMap, skuMap: sMap };
  }, [products]);

  // Instant local suggestions for typed queries in PosBarcodeBar
  const suggestions = useMemo(() => {
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return [];
    const out = [];
    for (const p of products) {
      if (
        (p.name || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      ) {
        out.push(p);
        if (out.length >= 10) break;
      }
    }
    return out;
  }, [products, barcodeInput]);

  // Strictly Services & Electronic Services for the left 40% panel
  const servicesList = useMemo(() => {
    const dbServices = products
      .filter(isElectronicOrServiceProduct)
      .map((p) => ({
        ...p,
        icon: QUICK_ICON_BY_BARCODE[p.barcode] || null,
      }));
    const existingBarcodes = new Set(dbServices.map((s) => s.barcode));
    const missingQuick =
      settings.showQuickServicesBar !== false
        ? QUICK_SERVICES.filter((qs) => !existingBarcodes.has(`QSV-${qs.key}`)).map((qs) => ({
            key: qs.key,
            label: qs.label,
            price: qs.price,
            icon: qs.icon,
            is_service: true,
            category: 'خدمات',
          }))
        : [];
    return [...dbServices, ...missingQuick];
  }, [products, settings.showQuickServicesBar]);

  const cartQtyByProductId = useMemo(() => {
    const map = {};
    for (const l of cart) map[l.product_id] = l.quantity;
    return map;
  }, [cart]);

  // Recalculate non-custom unit prices whenever customer tier changes
  const applyCustomer = useCallback((nextCustomer) => {
    setCustomer(nextCustomer);
    setCart((prev) =>
      prev.map((l) => {
        if (l.custom_price) return l;
        return {
          ...l,
          sell_price: resolveUnitPrice(l, nextCustomer, l.quantity),
        };
      })
    );
    if (!nextCustomer) {
      setPayment((p) => (p === 'credit' ? 'cash' : p));
    }
  }, []);

  const addToCart = useCallback(
    (p, opts = {}) => {
      setError('');
      setMissingBarcode('');
      if (
        !settings.allowNegativeStock &&
        !p.is_service &&
        !p.is_bundle &&
        (p.stock_quantity || 0) <= 0
      ) {
        setError(`المنتج "${p.name}" نافد من المخزون (الكمية 0)`);
        return false;
      }

      const qtyOverride = opts.quantity != null ? Math.max(1, Math.round(Number(opts.quantity) || 1)) : null;
      const qtyDelta = opts.addQuantity != null ? Math.max(1, Math.round(Number(opts.addQuantity) || 1)) : 1;
      const priceOverride =
        opts.price != null && Number.isFinite(Number(opts.price)) && Number(opts.price) >= 0
          ? Number(opts.price)
          : null;

      let blocked = false;
      setCart((c) => {
        const existingIdx = c.findIndex((l) => l.product_id === p.id);
        const existing = existingIdx >= 0 ? c[existingIdx] : null;
        const nextQty = qtyOverride != null ? qtyOverride : existing ? existing.quantity + qtyDelta : qtyDelta;

        if (
          !settings.allowNegativeStock &&
          !p.is_service &&
          !p.is_bundle &&
          nextQty > (p.stock_quantity || 0)
        ) {
          setError(`الكمية المتوفرة للمنتج "${p.name}" هي ${p.stock_quantity} فقط`);
          blocked = true;
          return c;
        }

        const unitPrice =
          priceOverride != null
            ? priceOverride
            : existing?.custom_price
              ? existing.sell_price
              : resolveUnitPrice(p, customer, nextQty);

        const nextLine = existing
          ? {
              ...existing,
              image_url: existing.image_url || p.image_url || '',
              category: existing.category || p.category || '',
              quantity: nextQty,
              sell_price: unitPrice,
              custom_price: priceOverride != null ? true : existing.custom_price,
            }
          : {
              product_id: p.id,
              name: p.name,
              barcode: p.barcode || '',
              category: p.category || '',
              image_url: p.image_url || '',
              sell_price: unitPrice,
              base_sell_price: p.sell_price || unitPrice,
              buy_price: p.buy_price || 0,
              stock_quantity: p.stock_quantity,
              wholesale_price: p.wholesale_price || 0,
              half_wholesale_price: p.half_wholesale_price || 0,
              wholesale_min_qty: p.wholesale_min_qty || 10,
              quantity: nextQty,
              is_bundle: Boolean(p.is_bundle),
              is_service: Boolean(p.is_service),
              custom_price: priceOverride != null,
            };

        const rest = existingIdx >= 0 ? c.filter((x) => x.product_id !== p.id) : c;
        return [nextLine, ...rest];
      });

      if (!blocked) {
        setSelectedProductId(p.id);
        clearTimeout(completedTimerRef.current);
        setCompletedInvoice(null);
        flashRow(p.id);
        if (opts.beep !== false && settings.barcodeSound) playScanBeep();
      }
      return !blocked;
    },
    [customer, settings.allowNegativeStock, settings.barcodeSound, flashRow]
  );

  const ensureQuickService = useCallback(
    async (svc) => {
      if (svc.id) return svc;
      const existing = barcodeMap.get(`qsv-${svc.key}`);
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
        return created;
      } catch (e) {
        setError(e.message);
        return null;
      }
    },
    [barcodeMap]
  );

  const handleQuickAddService = useCallback(
    async (svc) => {
      const p = await ensureQuickService(svc);
      if (p) {
        const mult = pendingQty && pendingQty > 1 ? pendingQty : 1;
        addToCart(p, { addQuantity: mult, beep: false });
        if (pendingQty) setPendingQty(null);
        refocusBarcode();
      }
    },
    [ensureQuickService, addToCart, pendingQty, refocusBarcode]
  );

  const handleSaveCustomServiceLine = useCallback(
    async (svc, qty, price) => {
      const p = await ensureQuickService(svc);
      if (p) {
        addToCart(p, { quantity: qty, price, beep: false });
        showToast(`تم تحديث "${p.name}": ${qty} × ${currency(price)}`);
        refocusBarcode();
      }
    },
    [ensureQuickService, addToCart, showToast, refocusBarcode]
  );

  const setLineQuantity = useCallback(
    (productId, rawQty) => {
      const line = cart.find((l) => l.product_id === productId);
      if (!line) return false;
      const qty = Math.round(Number(rawQty) || 0);
      if (qty <= 0) {
        setCart((c) => c.filter((l) => l.product_id !== productId));
        return true;
      }
      if (
        !settings.allowNegativeStock &&
        !line.is_service &&
        !line.is_bundle &&
        qty > (line.stock_quantity || 0)
      ) {
        setError(`الكمية المتوفرة لـ "${line.name}" هي ${line.stock_quantity} فقط`);
        return false;
      }
      setError('');
      setCart((c) =>
        c.map((l) => {
          if (l.product_id !== productId) return l;
          const nextPrice = l.custom_price
            ? l.sell_price
            : resolveUnitPrice({ ...l, sell_price: l.base_sell_price ?? l.sell_price }, customer, qty);
          return { ...l, quantity: qty, sell_price: nextPrice };
        })
      );
      return true;
    },
    [cart, customer, settings.allowNegativeStock]
  );

  const changeLineQty = useCallback(
    (productId, delta) => {
      const line = cart.find((l) => l.product_id === productId);
      if (!line) return;
      setLineQuantity(productId, line.quantity + delta);
    },
    [cart, setLineQuantity]
  );

  const setLinePrice = useCallback((productId, price) => {
    const clean = roundMoney(Math.max(0, Number(price) || 0));
    setCart((c) =>
      c.map((l) =>
        l.product_id === productId ? { ...l, sell_price: clean, custom_price: true } : l
      )
    );
  }, []);

  const removeLine = useCallback(
    (productId) => {
      const idx = cart.findIndex((x) => x.product_id === productId);
      const removed = idx >= 0 ? cart[idx] : null;
      const nextCart = cart.filter((x) => x.product_id !== productId);
      setCart(nextCart);
      setSelectedProductId((cur) => {
        if (nextCart.length === 0) return null;
        if (cur !== productId) return cur;
        const fallback = nextCart[Math.min(Math.max(0, idx), nextCart.length - 1)];
        return fallback ? fallback.product_id : null;
      });
      if (removed) {
        showToast(`تمت إزالة: ${removed.name}`);
      }
      refocusBarcode();
    },
    [cart, showToast, refocusBarcode]
  );

  const clearCart = useCallback(() => {
    if (cart.length === 0) return;
    setConfirmState({
      title: 'تفريغ سلة المبيعات',
      message: 'هل تريد حذف جميع العناصر من السلة الحالية؟',
      danger: true,
      confirmLabel: 'تفريغ السلة',
      onConfirm: () => {
        setCart([]);
        setSelectedProductId(null);
        setDiscountInput('');
        setError('');
        setMissingBarcode('');
        setPendingQty(null);
        setConfirmState(null);
      },
    });
  }, [cart.length]);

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
    applyCustomer(null);
    setDiscountInput('');
    setError('');
    showToast(`تم تعليق السلة "${label}"`);
    refocusBarcode();
  }, [cart, customer, discountMode, discountInput, payment, parkedCarts.length, applyCustomer, showToast, refocusBarcode]);

  const resumeParkedCart = useCallback(
    (parked) => {
      setCart(parked.cart || []);
      setCustomer(parked.customer || null);
      setDiscountMode(parked.discountMode || 'percent');
      setDiscountInput(parked.discountInput || '');
      setPayment(parked.payment || 'cash');
      setParkedCarts((prev) => prev.filter((x) => x.id !== parked.id));
      refocusBarcode();
    },
    [refocusBarcode]
  );

  const deleteParkedCart = useCallback((id) => {
    setParkedCarts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  // Totals
  const subtotal = useMemo(
    () => roundMoney(cart.reduce((s, l) => s + l.sell_price * l.quantity, 0)),
    [cart]
  );
  const itemCount = useMemo(() => cart.reduce((s, l) => s + l.quantity, 0), [cart]);

  const maxDiscountPct = Math.min(100, Math.max(0, Number(settings.maxDiscountPercent ?? 100)));
  const taxRate =
    settings.taxRegime === 'ifu' ? 0 : Math.min(100, Math.max(0, Number(settings.taxRate) || 0));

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

  // Sync secondary customer display
  useEffect(() => {
    const payload = {
      items: cart.map((l) => ({
        product_id: l.product_id,
        name: l.name,
        barcode: l.barcode || '',
        category: l.category || '',
        image_url: l.image_url || '',
        is_service: Boolean(l.is_service),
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
      customerTier: customer?.price_tier || '',
      completedInvoice: cart.length === 0 ? completedInvoice : null,
    };

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel('erp-customer-display');
        ch.postMessage(payload);
        ch.close();
      } catch {
        /* ignore */
      }
    }

    window.electronApp?.syncCustomerDisplay?.(payload);

    try {
      localStorage.setItem('erp-otts:customer-display-state', JSON.stringify(payload));
    } catch {
      try {
        const slimPayload = {
          ...payload,
          items: payload.items.map((it) => ({
            ...it,
            image_url: it.image_url?.startsWith('data:') ? '' : it.image_url,
          })),
        };
        localStorage.setItem('erp-otts:customer-display-state', JSON.stringify(slimPayload));
      } catch {
        /* ignore storage quota failures */
      }
    }
  }, [cart, subtotal, discountAmount, taxAmount, timbreAmount, grandTotal, payment, customer, completedInvoice]);

  // Core Sale Confirmation
  const confirmSale = useCallback(
    async (orderInfo = {}) => {
      if (cart.length === 0 || submitting) return null;
      setSubmitting(true);
      setError('');
      let created;
      try {
        created = await api.invoices.create({
          items: cart.map((l) => {
            const row = { product_id: l.product_id, quantity: l.quantity };
            if (l.is_service || l.custom_price) {
              row.unit_sell_price = l.sell_price;
            }
            return row;
          }),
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

      const soldCount = cart.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
      setCompletedInvoice({
        invoice_number: created.invoice_number,
        grand_total: created.grand_total ?? created.total_sell_amount ?? grandTotal,
        total_sell_amount: created.total_sell_amount ?? grandTotal,
        item_count: soldCount,
        payment_method: orderInfo.payment_method || payment,
      });
      clearTimeout(completedTimerRef.current);
      completedTimerRef.current = setTimeout(() => setCompletedInvoice(null), 12000);

      setCart([]);
      setDiscountInput('');
      setPendingQty(null);
      setCustomer(null);
      setPayment('cash');
      setSubmitting(false);
      loadShift();
      refreshCustomers();
      loadProducts().catch(() => {});
      return created;
    },
    [cart, submitting, taxRate, shift?.id, customer, grandTotal, payment, loadShift, refreshCustomers, loadProducts]
  );

  const openPrintById = useCallback(async (invoiceId) => {
    try {
      const detail = await api.invoices.get(invoiceId);
      setPrintInvoice([detail]);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  // F2: Quick save WITHOUT printing
  const handleQuickSave = useCallback(
    async ({ shouldPrint = false } = {}) => {
      if (cart.length === 0 || submitting) return;
      if (payment === 'credit' && !customer) {
        setError('البيع بالآجل يتطلب اختيار زبون أولاً (F1)');
        setCustomerModalOpen(true);
        return;
      }

      try {
        const created = await confirmSale({
          payment_method: payment,
          discount: discountAmount,
          tax_rate: taxRate,
          amount_received: payment === 'credit' ? 0 : grandTotal,
        });
        if (!created) return;

        if (shouldPrint) {
          showToast('تم حفظ الفاتورة — جاري الطباعة…', {
            invoiceNumber: created.invoice_number,
          });
          try {
            await api.print.printInvoices({
              invoiceIds: [created.id],
              paperSize: settings.paperSize || 'thermal_80',
            });
            showToast('تم الحفظ والطباعة', {
              invoiceId: created.id,
              invoiceNumber: created.invoice_number,
            });
          } catch {
            // Fallback cleanly to preview modal if no direct printer is configured
            await openPrintById(created.id);
          }
        } else {
          showToast('تم الحفظ بدون طباعة', {
            invoiceId: created.id,
            invoiceNumber: created.invoice_number,
            amountText: currency(grandTotal),
          });
        }
        refocusBarcode();
      } catch {
        /* error already surfaced inline */
      }
    },
    [
      cart.length,
      submitting,
      payment,
      customer,
      confirmSale,
      discountAmount,
      taxRate,
      grandTotal,
      settings.paperSize,
      showToast,
      openPrintById,
      refocusBarcode,
    ]
  );

  // Barcode Enter / Dropdown Pick (supports 5*barcode, 5*, and *5)
  const handleBarcodeSubmit = useCallback(
    (raw, pickedSuggestion) => {
      const trimmed = raw.trim();
      if (!trimmed) return;

      // 1) "5*" -> set pending multiplier for next scan
      const prefixOnly = /^(\d{1,4})\s*[*×]$/.exec(trimmed);
      if (prefixOnly) {
        setPendingQty(Math.max(1, Math.min(9999, Number(prefixOnly[1]))));
        setBarcodeInput('');
        refocusBarcode();
        return;
      }

      // 2) "*5" -> set quantity of the most recent cart line to 5
      const postfixOnly = /^[*×]\s*(\d{1,4})$/.exec(trimmed);
      if (postfixOnly) {
        const nextQty = Math.max(1, Math.min(9999, Number(postfixOnly[1])));
        if (cart.length > 0) {
          const ok = setLineQuantity(cart[0].product_id, nextQty);
          if (ok) flashRow(cart[0].product_id);
        } else {
          setPendingQty(nextQty);
        }
        setBarcodeInput('');
        refocusBarcode();
        return;
      }

      // 3) "5*6131234567890" -> add 5 units immediately
      let inlineMult = null;
      let code = trimmed;
      const combined = /^(\d{1,4})\s*[*×]\s*(.+)$/.exec(trimmed);
      if (combined) {
        inlineMult = Math.max(1, Math.min(9999, Number(combined[1])));
        code = combined[2].trim();
      }

      const key = code.toLowerCase();
      const mult = inlineMult ?? (pendingQty && pendingQty > 1 ? pendingQty : 1);

      const exact = barcodeMap.get(key) || skuMap.get(key);
      if (exact) {
        addToCart(exact, { addQuantity: mult });
        if (pendingQty) setPendingQty(null);
        setBarcodeInput('');
        refocusBarcode();
        return;
      }
      if (pickedSuggestion) {
        addToCart(pickedSuggestion, { addQuantity: mult });
        if (pendingQty) setPendingQty(null);
        setBarcodeInput('');
        refocusBarcode();
        return;
      }
      if (inlineMult) {
        setPendingQty(inlineMult);
      }
      setMissingBarcode(code);
      setBarcodeInput('');
      refocusBarcode();
    },
    [barcodeMap, skuMap, addToCart, cart, pendingQty, setLineQuantity, flashRow, refocusBarcode]
  );

  const handlePickSuggestion = useCallback(
    (p) => {
      const mult = pendingQty && pendingQty > 1 ? pendingQty : 1;
      addToCart(p, { addQuantity: mult });
      if (pendingQty) setPendingQty(null);
      setBarcodeInput('');
      refocusBarcode();
    },
    [addToCart, pendingQty, refocusBarcode]
  );

  const activeCartIndex = useMemo(() => {
    if (cart.length === 0) return -1;
    const idx = cart.findIndex((l) => l.product_id === selectedProductId);
    return idx >= 0 ? idx : 0;
  }, [cart, selectedProductId]);

  const activeProductId = activeCartIndex >= 0 ? cart[activeCartIndex].product_id : null;

  const openMultiplyModal = useCallback(
    (productId = null) => {
      if (typeof productId === 'string' && productId) {
        setSelectedProductId(productId);
        setMultiplyTarget({ mode: 'line', productId });
        return;
      }
      if (activeProductId) {
        setMultiplyTarget({ mode: 'line', productId: activeProductId });
      } else {
        setMultiplyTarget({ mode: 'pending' });
      }
    },
    [activeProductId]
  );

  const handleConfirmMultiply = useCallback(
    (qty) => {
      if (!multiplyTarget) return;
      if (multiplyTarget.mode === 'line' && multiplyTarget.productId) {
        setLineQuantity(multiplyTarget.productId, qty);
        setSelectedProductId(multiplyTarget.productId);
        flashRow(multiplyTarget.productId);
      } else {
        setPendingQty(qty > 1 ? qty : null);
      }
      setMultiplyTarget(null);
      refocusBarcode();
    },
    [multiplyTarget, setLineQuantity, flashRow, refocusBarcode]
  );

  // Global Shortcuts: F1-F6, F8, ↑↓ (Navigate cart), Delete (Remove selected), Multiply (*) + Scanner Buffer outside inputs
  useEffect(() => {
    const onKeyDown = (e) => {
      if (anyModalOpen) return;

      if (e.key === 'F1') {
        e.preventDefault();
        setCustomerModalOpen(true);
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        handleQuickSave({ shouldPrint: false });
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        handleQuickSave({ shouldPrint: true });
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        setAddCustomerOpen(true);
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        setQuickProdModal({
          initialBarcode: missingBarcode || (/^\d{4,}$/.test(barcodeInput.trim()) ? barcodeInput.trim() : ''),
        });
        return;
      }
      if (e.key === 'F6') {
        e.preventDefault();
        setShiftModalOpen(true);
        return;
      }
      if (e.key === 'F8' && cart.length > 0) {
        e.preventDefault();
        parkCurrentCart();
        return;
      }

      const now = Date.now();
      const activeEl = document.activeElement;
      const tag = activeEl?.tagName;
      const isTextField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const isBarcodeFocused = activeEl?.dataset?.posBarcode === '1';
      const barcodeText = isBarcodeFocused ? (activeEl.value || '').trim() : '';
      const suggestionsOpen = Boolean(
        document.querySelector('[role="listbox"][aria-label="نتائج البحث السريع"]')
      );

      // Cart table navigation: ArrowDown / ArrowUp (when search suggestions dropdown is closed)
      if (
        cart.length > 0 &&
        !suggestionsOpen &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        (!isTextField || isBarcodeFocused)
      ) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          const nextIdx = Math.min(cart.length - 1, activeCartIndex + 1);
          setSelectedProductId(cart[nextIdx].product_id);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          const prevIdx = Math.max(0, activeCartIndex - 1);
          setSelectedProductId(cart[prevIdx].product_id);
          return;
        }
      }

      // Remove selected cart row: Delete (outside text inputs, or inside empty barcode bar)
      if (
        e.key === 'Delete' &&
        activeProductId &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        (!isTextField || (isBarcodeFocused && !barcodeText))
      ) {
        e.preventDefault();
        removeLine(activeProductId);
        return;
      }

      // Multiply key (*, ×, NumpadMultiply): "5*" sets pendingQty, lone "*" opens MultiplyQtyModal for selected row (or pending)
      const isMultiplyKey =
        (e.key === '*' || e.key === '×' || e.code === 'NumpadMultiply') &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey;
      const isRapidBurst =
        e.code !== 'NumpadMultiply' &&
        barcodeBuffer.current.length > 0 &&
        now - lastKeyTime.current <= 75;

      if (isMultiplyKey && !isRapidBurst) {
        if (isBarcodeFocused) {
          if (/^\d{1,4}$/.test(barcodeText)) {
            e.preventDefault();
            setPendingQty(Math.max(1, Math.min(9999, Number(barcodeText))));
            setBarcodeInput('');
            return;
          }
          if (!barcodeText) {
            e.preventDefault();
            openMultiplyModal();
            return;
          }
        } else if (!isTextField) {
          e.preventDefault();
          const buffered = barcodeBuffer.current.trim();
          barcodeBuffer.current = '';
          lastKeyTime.current = 0;
          if (/^\d{1,4}$/.test(buffered)) {
            setPendingQty(Math.max(1, Math.min(9999, Number(buffered))));
            refocusBarcode();
          } else {
            openMultiplyModal();
          }
          return;
        }
      }

      // Skip barcode wedge buffering when user is typing inside an input/select/textarea
      if (isTextField) return;

      if (now - lastKeyTime.current > 75) {
        barcodeBuffer.current = '';
      }

      if (e.key === 'Enter') {
        const rawCode = barcodeBuffer.current.trim();
        if (rawCode.length >= 2) {
          e.preventDefault();
          const combined = /^(\d{1,4})\s*[*×]\s*(.+)$/.exec(rawCode);
          const code = combined ? combined[2].trim() : rawCode;
          const mult = combined
            ? Math.max(1, Math.min(9999, Number(combined[1])))
            : pendingQty && pendingQty > 1
              ? pendingQty
              : 1;
          const hit = barcodeMap.get(code.toLowerCase()) || skuMap.get(code.toLowerCase());
          if (hit) {
            addToCart(hit, { addQuantity: mult });
            if (pendingQty) setPendingQty(null);
          } else {
            setMissingBarcode(code);
          }
          barcodeBuffer.current = '';
          lastKeyTime.current = 0;
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        barcodeBuffer.current += e.key;
      }
      lastKeyTime.current = now;
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    anyModalOpen,
    barcodeInput,
    missingBarcode,
    cart,
    activeCartIndex,
    activeProductId,
    pendingQty,
    barcodeMap,
    skuMap,
    addToCart,
    removeLine,
    handleQuickSave,
    parkCurrentCart,
    openMultiplyModal,
    refocusBarcode,
  ]);

  // Templates
  const saveTemplate = async () => {
    if (cart.length === 0 || !tplName.trim()) return;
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
      showToast('تم حفظ القالب بنجاح');
    } catch (e) {
      setError(e.message);
    }
  };

  const applyTemplate = (t) => {
    const loaded = t.items
      .map((i) => ({ product: products.find((p) => p.id === i.product_id), qty: i.quantity }))
      .filter((x) => x.product)
      .map(({ product, qty }) => ({
        product_id: product.id,
        name: product.name,
        barcode: product.barcode || '',
        category: product.category || '',
        image_url: product.image_url || '',
        sell_price: resolveUnitPrice(product, customer, qty),
        base_sell_price: product.sell_price || 0,
        buy_price: product.buy_price || 0,
        stock_quantity: product.stock_quantity,
        quantity: qty,
        is_bundle: Boolean(product.is_bundle),
        is_service: Boolean(product.is_service),
        custom_price: false,
      }));
    setCart(loaded);
    setDiscountMode(t.discount_mode || 'percent');
    setDiscountInput(t.discount_value ? String(t.discount_value) : '');
    setTplOpen(false);
  };

  const handleDeleteTemplate = (t) => {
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

  const handleOpenCustomerAdd = useCallback(() => setAddCustomerOpen(true), []);
  const handleOpenQuickProduct = useCallback(
    () =>
      setQuickProdModal({
        initialBarcode: missingBarcode || '',
      }),
    [missingBarcode]
  );
  const handleOpenAddService = useCallback(
    () =>
      setQuickProdModal({
        initialBarcode: '',
        initialCategory: ELECTRONIC_SERVICE_CAT,
        initialIsService: true,
      }),
    []
  );
  const handleOpenShift = useCallback(() => setShiftModalOpen(true), []);
  const handleOpenZ = useCallback(() => {
    setZdate(new Date().toLocaleDateString('en-CA'));
    setZopen(true);
  }, []);
  const handleToggleDiscountMode = useCallback(
    () => setDiscountMode((m) => (m === 'percent' ? 'amount' : 'percent')),
    []
  );
  const handleOpenSaveTemplate = useCallback(() => setSaveOpen(true), []);
  const handleOpenTemplates = useCallback(() => {
    loadTemplates();
    setTplOpen(true);
  }, [loadTemplates]);
  const handleOpenCheckout = useCallback(() => setCheckout(true), []);
  const handleOpenCustomerPanel = useCallback(() => setCustomerModalOpen(true), []);
  const handleClearCustomer = useCallback(() => {
    applyCustomer(null);
    refocusBarcode();
  }, [applyCustomer, refocusBarcode]);
  const handleSaveNoPrint = useCallback(() => handleQuickSave({ shouldPrint: false }), [handleQuickSave]);
  const handleSaveAndPrint = useCallback(() => handleQuickSave({ shouldPrint: true }), [handleQuickSave]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 pb-20 lg:pb-0">
      {/* Mobile / Tablet (<1024px) Tab Switcher */}
      <div className="grid grid-cols-2 gap-1 rounded-[var(--radius-card)] border border-border bg-muted p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('cart')}
          className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors ${
            mobileTab === 'cart' ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground'
          }`}
        >
          <ShoppingCart className="h-4 w-4" strokeWidth={1.75} />
          السلة والباركود ({number(itemCount)})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('services')}
          className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[var(--radius-control)] text-xs font-semibold transition-colors ${
            mobileTab === 'services' ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground'
          }`}
        >
          <InfinityIcon className="h-4 w-4" strokeWidth={1.75} />
          خدمات / ∞ ({number(servicesList.length)})
        </button>
      </div>

      {/* Main Horizontal Split: RTL First = RIGHT 60% | Second = LEFT 40% */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[3fr_2fr]">
        {/* RIGHT 60%: Grand Total Card + Barcode Bar + Lined Cart Table + F3/F2 Settlement */}
        <section
          className={`flex min-h-0 flex-col gap-3 ${mobileTab === 'cart' ? 'flex' : 'hidden lg:flex'}`}
        >
          <PosTotalCard
            grandTotal={grandTotal}
            subtotal={subtotal}
            discountAmount={discountAmount}
            taxRate={taxRate}
            taxAmount={taxAmount}
            timbreAmount={timbreAmount}
            itemCount={itemCount}
            customer={customer}
            onOpenCustomerPanel={handleOpenCustomerPanel}
            onClearCustomer={handleClearCustomer}
          />

          <PosBarcodeBar
            ref={barcodeRef}
            value={barcodeInput}
            onChange={setBarcodeInput}
            onSubmitExactOrPick={handleBarcodeSubmit}
            suggestions={suggestions}
            onPickSuggestion={handlePickSuggestion}
            missingBarcode={missingBarcode}
            onCreateMissingBarcode={(code) => {
              setQuickProdModal({ initialBarcode: code });
              setMissingBarcode('');
            }}
            allowNegativeStock={settings.allowNegativeStock}
            pendingQty={pendingQty}
            onSetPendingQty={setPendingQty}
            hasCartItems={cart.length > 0}
            onMultiplyLastItem={() => openMultiplyModal()}
          />

          {error && (
            <div className={`shrink-0 py-2 text-xs ${ALERT_ERROR_CLS}`}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className="flex-1">{error}</span>
              <button
                type="button"
                onClick={() => setError('')}
                aria-label="إخفاء التنبيه"
                className="rounded p-0.5 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <PosCartTable
            cart={cart}
            flashProductId={flashProductId}
            selectedProductId={activeProductId}
            onSelectRow={setSelectedProductId}
            onChangeQty={changeLineQty}
            onSetQty={setLineQuantity}
            onSetPrice={setLinePrice}
            onRemove={removeLine}
            onOpenMultiply={openMultiplyModal}
            onRefocusBarcode={refocusBarcode}
          />

          <PosShortcutBar
            cartCount={cart.length}
            submitting={submitting}
            payment={payment}
            onChangePayment={setPayment}
            enableCustomerCredit={settings.enableCustomerCredit !== false}
            hasCustomer={Boolean(customer)}
            discountMode={discountMode}
            onToggleDiscountMode={handleToggleDiscountMode}
            discountInput={discountInput}
            onChangeDiscountInput={setDiscountInput}
            parkedCarts={parkedCarts}
            onParkCart={parkCurrentCart}
            onResumeParked={resumeParkedCart}
            onDeleteParked={deleteParkedCart}
            templatesCount={templates.length}
            onOpenSaveTemplate={handleOpenSaveTemplate}
            onOpenTemplates={handleOpenTemplates}
            onOpenCheckoutOptions={handleOpenCheckout}
            onSaveNoPrint={handleSaveNoPrint}
            onSaveAndPrint={handleSaveAndPrint}
            onOpenAddCustomer={handleOpenCustomerAdd}
            onOpenQuickProduct={handleOpenQuickProduct}
            onOpenShift={handleOpenShift}
            hasOpenShift={Boolean(shift)}
            onOpenZReport={handleOpenZ}
            onOpenMultiply={() => openMultiplyModal()}
            onClearCart={clearCart}
          />
        </section>

        {/* LEFT 40%: Single Tall Card — Services & Electronic Services Only */}
        <div className={`min-h-0 ${mobileTab === 'services' ? 'block' : 'hidden lg:block'}`}>
          <PosServicesPanel
            services={servicesList}
            cartQtyByProductId={cartQtyByProductId}
            onQuickAdd={handleQuickAddService}
            onSaveCustomServiceLine={handleSaveCustomServiceLine}
            onAddNewService={handleOpenAddService}
          />
        </div>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      {cart.length > 0 && (
        <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-2 rounded-[var(--radius-card)] border border-border bg-card/95 px-3 py-2 shadow-md md:bottom-3 lg:hidden">
          <div className="min-w-0">
            <p className="num-tabular truncate text-sm font-bold text-primary">{currency(grandTotal)}</p>
            <p className="text-xs text-muted-foreground">{number(itemCount)} عناصر</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSaveNoPrint}
              className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs font-semibold`}
            >
              حفظ
            </button>
            <GlowButton disabled={submitting} onClick={handleSaveAndPrint} className="min-h-9 px-3.5 py-1.5 text-xs">
              طباعة
            </GlowButton>
          </div>
        </div>
      )}

      {/* Non-blocking Sale Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 bottom-4 z-50 flex items-center gap-2 rounded-[var(--radius-card)] border border-[var(--success-border)] bg-[var(--success-soft)] px-3.5 py-2.5 text-xs font-semibold text-success shadow-md sm:inset-x-auto sm:start-4 sm:max-w-lg sm:text-sm"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} />
          <span className="min-w-0 flex-1 leading-snug">
            {toast.message}
            {toast.invoiceNumber && (
              <>
                {': '}
                <span dir="ltr" className="inline-block font-mono whitespace-nowrap">
                  {toast.invoiceNumber}
                </span>
              </>
            )}
            {toast.amountText && (
              <>
                {' '}
                <span className="num-tabular inline-block whitespace-nowrap">
                  ({toast.amountText})
                </span>
              </>
            )}
          </span>
          {toast.invoiceId && (
            <button
              type="button"
              onClick={() => {
                openPrintById(toast.invoiceId);
                setToast(null);
              }}
              className="shrink-0 whitespace-nowrap rounded-[var(--radius-control)] border border-[var(--success-border)] bg-card px-2 py-0.5 text-xs font-bold text-primary hover:bg-muted"
            >
              طباعة الوصل
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="إغلاق الإشعار"
            className="shrink-0 rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* F1: Customer Picker Modal */}
      {customerModalOpen && (
        <PosCustomerModal
          customers={customers}
          selectedCustomer={customer}
          onPick={(c) => {
            applyCustomer(c);
            if (c.discount_percent > 0 && !discountInput) {
              setDiscountMode('percent');
              setDiscountInput(String(Math.min(maxDiscountPct, c.discount_percent)));
            }
          }}
          onClear={() => applyCustomer(null)}
          onOpenAddCustomer={() => setAddCustomerOpen(true)}
          onClose={() => setCustomerModalOpen(false)}
        />
      )}

      {/* F4: Full Customer Modal */}
      {addCustomerOpen && (
        <CustomerModal
          customer={null}
          onClose={() => setAddCustomerOpen(false)}
          onSaved={(created) => {
            if (created?.id) {
              setCustomers((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
              applyCustomer(created);
              showToast(`تمت إضافة وتحديد الزبون: ${created.name}`);
            }
            setAddCustomerOpen(false);
          }}
        />
      )}

      {/* F5: Quick Product / Electronic Service Modal */}
      {quickProdModal && (
        <QuickProductModal
          initialBarcode={quickProdModal.initialBarcode}
          initialCategory={quickProdModal.initialCategory}
          initialIsService={quickProdModal.initialIsService}
          onClose={() => setQuickProdModal(null)}
          onCreated={(created) => {
            setProducts((ps) => [created, ...ps]);
            addToCart(created, { beep: false });
            setQuickProdModal(null);
            setBarcodeInput('');
            setMissingBarcode('');
            showToast(`تمت إضافة: ${created.name}`);
          }}
        />
      )}

      {/* F6: Shift Modal */}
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

      {/* Advanced Checkout Options */}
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
              const created = await confirmSale(orderInfo);
              setCheckout(false);
              if (created) {
                showToast(`تم حفظ الفاتورة: ${created.invoice_number}`, { invoiceId: created.id });
              }
            } catch {
              /* error shown inside modal */
            }
          }}
          onClose={() => setCheckout(false)}
        />
      )}

      {/* Print Preview / Fallback */}
      {printInvoice && (
        <PrintInvoiceModal
          invoices={printInvoice}
          title={`فاتورة ${printInvoice[0].invoice_number}`}
          onClose={() => setPrintInvoice(null)}
        />
      )}

      {/* Save Template Modal */}
      {saveOpen && (
        <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => setSaveOpen(false)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className={`w-full max-w-sm p-4 ${MODAL_PANEL_CLS}`}>
            <h3 className="text-lg font-bold text-foreground">حفظ السلة كقالب</h3>
            <p className="num-tabular mt-1 text-xs text-muted-foreground">
              {number(itemCount)} عناصر · {currency(subtotal)}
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
              <button type="button" onClick={() => setSaveOpen(false)} className={SECONDARY_BTN_CLS}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Templates List Modal */}
      {tplOpen && (
        <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => setTplOpen(false)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className={`flex max-h-[85vh] w-full max-w-lg flex-col ${MODAL_PANEL_CLS}`}>
            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
              <h3 className="text-lg font-bold text-foreground">قوالب الفواتير المحفوظة</h3>
              <input
                value={tplSearch}
                onChange={(e) => setTplSearch(e.target.value)}
                placeholder="بحث في القوالب…"
                className={`ms-auto min-h-9 w-44 ${INPUT_CLS}`}
              />
              <button type="button" onClick={() => setTplOpen(false)} aria-label="إغلاق" className="rounded-[var(--radius-control)] p-1.5 text-muted-foreground hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {templates.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  لا توجد قوالب بعد — أضف منتجات للسلة ثم اضغط حفظ قالب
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
                        <li key={t.id} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-border bg-transparent px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">{t.name}</p>
                            <p className="num-tabular text-xs text-muted-foreground">
                              {number(t.items.reduce((s, i) => s + i.quantity, 0))} عناصر · {currency(total)}
                              {t.note && ` · ${t.note}`}
                            </p>
                          </div>
                          <GlowButton onClick={() => applyTemplate(t)} className="min-h-9 px-3 py-1.5 text-xs">
                            <ShoppingCart className="h-4 w-4" /> تحميل
                          </GlowButton>
                          <button
                            type="button"
                            onClick={() => handleDeleteTemplate(t)}
                            aria-label="حذف القالب"
                            className="rounded-[var(--radius-control)] p-2 text-muted-foreground hover:bg-[var(--destructive-soft)] hover:text-destructive"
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
        <ZReportModal
          zdate={zdate}
          onChangeDate={setZdate}
          zreport={zreport}
          zloading={zloading}
          onClose={() => {
            setZopen(false);
            if (searchParams.get('z')) {
              const next = new URLSearchParams(searchParams);
              next.delete('z');
              setSearchParams(next, { replace: true });
            }
          }}
        />
      )}

      {multiplyTarget && (() => {
        const line =
          multiplyTarget.mode === 'line'
            ? cart.find((l) => l.product_id === multiplyTarget.productId) || null
            : null;
        const isPending = !line;
        return (
          <MultiplyQtyModal
            productName={line?.name || ''}
            stockQuantity={line?.stock_quantity ?? null}
            isService={Boolean(line?.is_service)}
            isBundle={Boolean(line?.is_bundle)}
            pendingMode={isPending}
            allowNegativeStock={Boolean(settings.allowNegativeStock)}
            initialQty={isPending ? pendingQty || '' : line?.quantity || ''}
            onConfirm={handleConfirmMultiply}
            onClose={() => {
              setMultiplyTarget(null);
              refocusBarcode();
            }}
          />
        );
      })()}

      {confirmState && (
        <ConfirmDialog open {...confirmState} onCancel={() => setConfirmState(null)} />
      )}
    </div>
  );
}
