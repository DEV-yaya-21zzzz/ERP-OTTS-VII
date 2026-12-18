import React, { useEffect, useState } from 'react';
import {
  Store,
  User,
  Lock,
  Phone,
  MapPin,
  Sparkles,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  FolderOpen,
  Loader2,
  Coins,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ALERT_ERROR_CLS,
  ALERT_WARNING_CLS,
  CARD_CLS,
  INPUT_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import {
  middleEllipsis,
  pickInvoicesDirectory,
  resolveDefaultInvoicesPath,
} from '../lib/invoicesFolder';
import GlowButton from '../components/GlowButton';
import EdgeBlurCarousel from '@/components/ui/edge-blur-carousel';

const LOGIN_CAROUSEL_IMAGES = [
  {
    src: '/images/login/erpotts-1.jpg',
    alt: 'ERPOTTS by OTTSgroup — شعار النظام المحلي المتكامل',
  },
  {
    src: '/images/login/erpotts-3.jpg',
    alt: 'نقطة بيع شاشة لمس مع قارئ باركود وطابعة حرارية',
  },
  {
    src: '/images/login/erpotts-4.jpg',
    alt: 'طباعة الوصل الحراري السريع مع شعار ERPOTTS',
  },
  {
    src: '/images/login/erpotts-5.jpg',
    alt: 'إدارة المخزون والرفوف وتتبع السلع لحظياً',
  },
  {
    src: '/images/login/erpotts-6.jpg',
    alt: 'تحضير الطرود وتوثيق المبيعات بقارئ الباركود',
  },
  {
    src: '/images/login/erpotts-2.jpg',
    alt: 'واجهة المتجر المجهزة بنظام ERPOTTS by OTTSgroup',
  },
];

export default function AuthPage() {
  const { isSetupCompleted, setup, login } = useAuth();

  // Mode: 'setup' (first time) or 'login'
  const [mode, setMode] = useState(isSetupCompleted ? 'login' : 'setup');
  const [loginMethod, setLoginMethod] = useState('password'); // 'password' | 'pin'
  const [setupStep, setSetupStep] = useState(1); // 1: Store Info, 2: Admin Account

  // Form states
  const [formData, setFormData] = useState({
    // Store Info
    store_name: '',
    phone: '',
    address: '',
    currency: 'DZD',
    // Invoices Folder
    invoices_folder: '',
    invoices_folder_configured: true,
    // User Info
    username: '',
    password: '',
    confirmPassword: '',
    full_name: '',
    pin_code: '',
    // Login
    login_username: '',
    login_password: '',
    login_pin: '',
  });

  const [defaultInvoicesPath, setDefaultInvoicesPath] = useState('');
  const [pendingOutsideFolder, setPendingOutsideFolder] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (mode !== 'setup') return;
    let active = true;
    resolveDefaultInvoicesPath().then((p) => {
      if (active) setDefaultInvoicesPath(p);
    });
    return () => {
      active = false;
    };
  }, [mode]);

  const set = (key) => (e) => {
    setError('');
    setFormData({ ...formData, [key]: e.target.value });
  };

  const handleNextStep = (e) => {
    e.preventDefault();
    if (!formData.store_name.trim()) {
      setError('يرجى كتابة اسم المحل أو المؤسسة للمتابعة');
      return;
    }
    setError('');
    setSetupStep(2);
  };

  const handleSetupSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.username.trim()) {
      setError('يرجى تحديد اسم المستخدم للمدير');
      return;
    }
    if (formData.password.length < 4) {
      setError('كلمة المرور يجب أن تتكون من 4 أحرف/أرقام على الأقل');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('كلمتا المرور غير متطابقتين');
      return;
    }

    setLoading(true);
    try {
      await setup({
        store_name: formData.store_name,
        phone: formData.phone,
        address: formData.address,
        currency: formData.currency,
        invoices_folder: formData.invoices_folder || defaultInvoicesPath,
        invoices_folder_configured: true,
        username: formData.username,
        password: formData.password,
        full_name: formData.full_name || formData.username,
        pin_code: formData.pin_code,
      });
    } catch (err) {
      setError(err.message || 'حدث خطأ أثناء حفظ الإعدادات');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (loginMethod === 'pin') {
        if (!formData.login_pin.trim()) {
          throw new Error('يرجى إدخال رمز الـ PIN');
        }
        await login({ pin_code: formData.login_pin });
      } else {
        if (!formData.login_username.trim() || !formData.login_password) {
          throw new Error('يرجى إدخال اسم المستخدم وكلمة المرور');
        }
        await login({
          username: formData.login_username,
          password: formData.login_password,
        });
      }
    } catch (err) {
      setError(err.message || 'فشل تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir="ltr"
      className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-background font-sans text-foreground antialiased lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(420px,480px)]"
      style={{
        backgroundImage: [
          'radial-gradient(62% 75% at 18% 22%, color-mix(in srgb, var(--primary) 24%, transparent) 0%, transparent 72%)',
          'radial-gradient(58% 68% at 86% 78%, color-mix(in srgb, var(--primary) 16%, transparent) 0%, transparent 74%)',
          'radial-gradient(48% 58% at 45% 96%, color-mix(in srgb, var(--ring) 14%, transparent) 0%, transparent 70%)',
          'linear-gradient(135deg, color-mix(in srgb, var(--primary) 9%, var(--background)) 0%, var(--background) 52%, color-mix(in srgb, var(--primary) 13%, var(--background)) 100%)',
        ].join(', '),
      }}
    >
      {/* LEFT SIDE (الجهة اليسرى): Edge Blur Carousel showcase */}
      <section
        aria-label="ERPOTTS Showcase"
        className="order-2 flex flex-col justify-center overflow-hidden p-4 sm:p-6 lg:order-1 lg:sticky lg:top-0 lg:h-screen lg:px-6 lg:py-6"
      >
        <div dir="rtl" className="mx-auto mb-2 max-w-xl text-center lg:mb-3">
          <div className="mb-1.5 inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/75 px-3.5 py-1 text-xs font-medium text-foreground shadow-sm backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} />
            <span>ERPOTTS by OTTSgroup</span>
          </div>
          <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg lg:text-xl">
            نظام إدارة المبيعات والمخزون المحلي بسرعة واستقرار تام
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
            نقاط بيع، فواتير أوتوماتيكية، تقارير مالية، وطباعة حرارية أو A4 بدون إنترنت.
          </p>
        </div>

        <div className="relative mx-auto h-[340px] w-full max-w-none sm:h-[420px] lg:h-[calc(100vh-148px)] lg:min-h-[540px] lg:max-h-[760px]">
          <EdgeBlurCarousel
            images={LOGIN_CAROUSEL_IMAGES}
            visible={1.9}
            mobileVisible={1.35}
            gap={26}
            ratio={0.85}
            radius={22}
            blur={6}
            stretch={18}
            smear={20}
            rainbow={22}
            wobble={8}
            fade={8}
            fadeY={6}
            reflection={false}
            autoplay={true}
            interval={2.4}
            duration={1.05}
            direction="left"
            pauseOnHover={true}
            draggable={true}
            arrows={true}
            dots={true}
            label="معرض صور نظام ERPOTTS"
            className="!bg-transparent"
            style={{ background: 'transparent' }}
          />
        </div>
      </section>

      {/* RIGHT SIDE (الجهة اليمنى): Frosted Login / Setup Card */}
      <section className="order-1 flex items-center justify-center p-4 sm:p-8 lg:order-2 lg:min-h-screen lg:border-l lg:border-border/50 lg:p-10">
        <div
          dir="rtl"
          className={`w-full max-w-[440px] bg-card/88 p-6 backdrop-blur-xl sm:p-8 ${CARD_CLS}`}
        >
          {/* Logo & Header */}
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="apple-product-shadow mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-border bg-card p-1.5">
              <img
                src="/favicon.png"
                alt="شعار ERP-OTTS"
                className="h-full w-full rounded-xl object-cover"
              />
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              ERP-OTTS
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {mode === 'setup'
                ? 'مرحباً بك! لنقم بتهيئة متجرك وحساب الإدارة الأول'
                : 'تسجيل الدخول إلى لوحة التحكم ونقاط البيع'}
            </p>
          </div>

        {/* Error Message Box */}
        {error && (
          <div className={`mb-5 ${ALERT_ERROR_CLS}`}>
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{error}</span>
          </div>
        )}

        {/* FIRST-TIME SETUP WIZARD */}
        {mode === 'setup' && (
          <form onSubmit={setupStep === 1 ? handleNextStep : handleSetupSubmit} className="space-y-4">
            {/* Stepper Indicator */}
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3 text-xs font-medium text-muted-foreground">
              <span className={`flex items-center gap-1.5 ${setupStep === 1 ? 'text-foreground font-semibold' : ''}`}>
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${setupStep === 1 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                  1
                </span>
                معلومات المحل
              </span>
              <span>←</span>
              <span className={`flex items-center gap-1.5 ${setupStep === 2 ? 'text-foreground font-semibold' : ''}`}>
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${setupStep === 2 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                  2
                </span>
                حساب المدير
              </span>
            </div>

            {/* STEP 1: STORE PROFILE */}
            {setupStep === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Store className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> اسم المحل أو المؤسسة *
                  </label>
                  <input
                    autoFocus
                    required
                    value={formData.store_name}
                    onChange={set('store_name')}
                    placeholder="مثال: متجر النور للإلكترونيات"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Phone className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> رقم الهاتف
                    </label>
                    <input
                      value={formData.phone}
                      onChange={set('phone')}
                      placeholder="05 XX XX XX XX"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Coins className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> العملة
                    </label>
                    <select
                      value={formData.currency}
                      onChange={set('currency')}
                      className={INPUT_CLS}
                    >
                      <option value="DZD">دينار جزائري (DZD)</option>
                      <option value="SAR">ريال سعودي (SAR)</option>
                      <option value="USD">دولار أمريكي (USD)</option>
                      <option value="EUR">يورو (EUR)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <MapPin className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> العنوان والولاية
                  </label>
                  <input
                    value={formData.address}
                    onChange={set('address')}
                    placeholder="مثال: الجزائر العاصمة، باب الزوار"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <FolderOpen className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> مجلد حفظ الفواتير
                  </label>
                  <div
                    title={formData.invoices_folder || defaultInvoicesPath}
                    dir="ltr"
                    className="rounded-lg border border-input bg-card px-2.5 py-2 font-mono text-[11px] text-foreground"
                  >
                    {middleEllipsis(formData.invoices_folder || defaultInvoicesPath || 'Documents\\ERP-OTTS\\Invoices', 40)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const picked = await pickInvoicesDirectory(formData.invoices_folder || defaultInvoicesPath);
                        if (picked?.unsupportedNativePicker) {
                          const manual = window.prompt('مسار مجلد الفواتير', formData.invoices_folder || defaultInvoicesPath);
                          if (manual && manual.trim()) {
                            setFormData((f) => ({ ...f, invoices_folder: manual.trim(), invoices_folder_configured: true }));
                          }
                          return;
                        }
                        if (!picked || picked.canceled || !picked.path) return;
                        if (picked.outsideProfile) {
                          setPendingOutsideFolder(picked.path);
                          return;
                        }
                        setFormData((f) => ({ ...f, invoices_folder: picked.path, invoices_folder_configured: true }));
                      }}
                      className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
                    >
                      <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} /> اختيار مجلد
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingOutsideFolder('');
                        setFormData((f) => ({ ...f, invoices_folder: defaultInvoicesPath || '', invoices_folder_configured: true }));
                      }}
                      className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
                    >
                      استخدام الافتراضي
                    </button>
                  </div>
                  {pendingOutsideFolder && (
                    <div className={`flex-col items-stretch gap-2 p-2.5 text-xs ${ALERT_WARNING_CLS}`}>
                      <span>هذا المجلد خارج مجلدات حسابك الشخصي. هل تريد المتابعة؟</span>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingOutsideFolder('')}
                          className={`${SECONDARY_BTN_CLS} min-h-7 px-2.5 py-1 text-[11px]`}
                        >
                          إلغاء
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextPath = pendingOutsideFolder;
                            setPendingOutsideFolder('');
                            setFormData((f) => ({ ...f, invoices_folder: nextPath, invoices_folder_configured: true }));
                          }}
                          className="rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground"
                        >
                          تأكيد
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <GlowButton type="submit" className="w-full py-2.5">
                    التالي: إنشاء حساب المدير <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                  </GlowButton>
                </div>
              </div>
            )}

            {/* STEP 2: ADMIN USER CREDENTIALS */}
            {setupStep === 2 && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <User className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> اسم المستخدم للمدير (Username) *
                  </label>
                  <input
                    autoFocus
                    required
                    value={formData.username}
                    onChange={set('username')}
                    placeholder="مثال: admin"
                    className={INPUT_CLS}
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> الاسم الكامل (اختياري)
                  </label>
                  <input
                    value={formData.full_name}
                    onChange={set('full_name')}
                    placeholder="مثال: محمد الأمين"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Lock className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> كلمة المرور *
                    </label>
                    <input
                      required
                      type="password"
                      value={formData.password}
                      onChange={set('password')}
                      placeholder="••••••••"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <Lock className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> تأكيد كلمة المرور *
                    </label>
                    <input
                      required
                      type="password"
                      value={formData.confirmPassword}
                      onChange={set('confirmPassword')}
                      placeholder="••••••••"
                      className={INPUT_CLS}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <KeyRound className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> رمز PIN السريع (اختياري - 4 أرقام)
                  </label>
                  <input
                    type="password"
                    maxLength={6}
                    value={formData.pin_code}
                    onChange={set('pin_code')}
                    placeholder="مثال: 1234"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSetupStep(1)}
                    className={SECONDARY_BTN_CLS}
                  >
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} /> رجوع
                  </button>
                  <GlowButton type="submit" disabled={loading} className="flex-1 py-2.5">
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> جاري الحفظ والتثبيت...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} /> إنهاء الإعداد والبدء
                      </>
                    )}
                  </GlowButton>
                </div>
              </div>
            )}
          </form>
        )}

        {/* RETURNING USER LOGIN FORM */}
        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            {/* Method Switcher */}
            <div className={`flex w-full !rounded-2xl sm:!rounded-full ${SEGMENT_WRAP_CLS}`}>
              <button
                type="button"
                onClick={() => setLoginMethod('password')}
                className={`flex-1 whitespace-nowrap px-2.5 text-[11px] sm:text-xs ${segmentBtnCls(loginMethod === 'password')}`}
              >
                <User className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} /> اسم المستخدم وكلمة المرور
              </button>
              <button
                type="button"
                onClick={() => setLoginMethod('pin')}
                className={`flex-1 whitespace-nowrap px-2.5 text-[11px] sm:text-xs ${segmentBtnCls(loginMethod === 'pin')}`}
              >
                <KeyRound className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} /> رمز PIN السريع
              </button>
            </div>

            {loginMethod === 'password' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <User className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> اسم المستخدم
                  </label>
                  <input
                    autoFocus
                    required
                    value={formData.login_username}
                    onChange={set('login_username')}
                    placeholder="admin"
                    className={INPUT_CLS}
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Lock className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> كلمة المرور
                  </label>
                  <input
                    required
                    type="password"
                    value={formData.login_password}
                    onChange={set('login_password')}
                    placeholder="••••••••"
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            )}

            {loginMethod === 'pin' && (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <KeyRound className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} /> أدخل رمز PIN للكاشير
                </label>
                <input
                  autoFocus
                  required
                  type="password"
                  maxLength={8}
                  value={formData.login_pin}
                  onChange={set('login_pin')}
                  placeholder="••••"
                  className={`${INPUT_CLS} num-tabular py-3 text-center text-2xl font-bold`}
                />
              </div>
            )}

            <div className="pt-2">
              <GlowButton type="submit" disabled={loading} className="w-full py-2.5">
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> جاري تسجيل الدخول...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" strokeWidth={1.75} /> تسجيل الدخول
                  </>
                )}
              </GlowButton>
            </div>

            {!isSetupCompleted && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('setup');
                  }}
                  className="text-xs font-medium text-foreground underline-offset-4 hover:underline"
                >
                  أول مرة تستخدم البرنامج؟ اضغط هنا لإعداد المتجر والحساب الأول
                </button>
              </div>
            )}
          </form>
        )}

        {/* Footer Note */}
        <div className="mt-6 border-t border-border pt-4 text-center text-xs text-muted-foreground">
          <span>ERP-OTTS · نظام إدارة المؤسسات والمبيعات المحلي الآمن 100%</span>
        </div>
        </div>
      </section>
    </div>
  );
}

