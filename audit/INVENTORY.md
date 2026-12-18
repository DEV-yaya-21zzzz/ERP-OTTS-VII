# Inventory: ERP-OTTS
Date: 2026-12-16 · Stack: Electron 42.11.18 + Express 4.21.2 + SQLite (`better-sqlite3` 12.11.1) + React 19 + Vite 8 + Tailwind CSS v4 + TypeScript/JS (uncommitted workspace)

## Totals
- **Sections:** 10 (`S01`–`S10`)
- **Screens / Modals / Tabs:** 5 primary pages + 1 auth screen + 5 settings tabs + 7 major modals/drawers (23 distinct interactive views)
- **Custom Buttons / Interactive Controls:** ~120 across custom components & pages (excluding vendor `animated-sidebar` primitives)
- **Fields / Inputs (incl. helper wrappers `<Field>` / `<Toggle>`):** ~78
- **UI Tables:** 5 (`Dashboard` low stock, `Products` list view, `Reports` invoices, `PrintInvoiceModal` preview, `POS ZReportDoc` preview)
- **SQLite Tables:** 11 (`app_settings`, `customers`, `invoice_items`, `invoices`, `print_jobs`, `print_settings`, `product_relations`, `products`, `store_profile`, `templates`, `users`)
- **Settings Keys:** 15 `app_settings` + 14 `store_profile` fields + 8 `print_settings` + 2 UI local prefs (`print-size`, `dashboard-hidden`, `sidebar-collapsed`) = **39 keys**
- **Reports & Print Docs:** 3 analytical views (`Dashboard` 3 periods, `Reports` Daily/Monthly, `POS` Z-Report) + 3 print engines (`pdf`, `windows_gdi`, `escpos_win`/`escpos_net`)

---

## S01 Authentication & First-Time Onboarding
- **Purpose:** First-run store + admin setup wizard, daily returning login (username+password or quick cash-register PIN), HMAC-SHA256 JWT auth (`12h` TTL), per-IP login rate limiter (`10 attempts / 15 min`), current user password/PIN update.
- **Entry points:** Shown automatically by `AppRoutes` (`client/src/App.jsx:36-38`) when `!isAuthenticated`; API routes `/api/auth/status`, `/api/auth/setup`, `/api/auth/login`, `/api/auth/me`, `/api/auth/credentials` (`server/src/routes/auth.js:6-10`).
- **Screens:** `AuthPage` (`mode='setup'` Step 1 & Step 2, `mode='login'` Password & PIN tabs).
- **Areas:** `A1` centered brand logo + title + subtitle · `A2` error alert box · `A3` setup 2-step form or login segment card · `A4` security footer badge.
- **Buttons:**
  - `B01` [التالي: إنشاء حساب المدير] → `handleNextStep` → validates `store_name`, advances `setupStep=2` → `AuthPage.jsx:247`
  - `B02` [رجوع] → `setSetupStep(1)` → returns to Step 1 → `AuthPage.jsx:329`
  - `B03` [إنهاء الإعداد والبدء] → `handleSetupSubmit` → `POST /api/auth/setup` → creates `admin` user + completes `store_profile` → disabled while `loading` → `AuthPage.jsx:334`
  - `B04` [اسم المستخدم وكلمة المرور] → `setLoginMethod('password')` → switches login inputs → `AuthPage.jsx:358`
  - `B05` [رمز PIN السريع] → `setLoginMethod('pin')` → switches to masked PIN login → `AuthPage.jsx:365`
  - `B06` [تسجيل الدخول] → `handleLoginSubmit` → `POST /api/auth/login` → persists `erp-otts:auth-token` & `erp-otts:auth-user`, emits `erp:auth-ready` → `AuthPage.jsx:423`
  - `B07` [أول مرة تستخدم البرنامج؟...] → `setMode('setup')` → only when `!isSetupCompleted` → `AuthPage.jsx:439`
- **Fields:**
  - `F01` [اسم المحل أو المؤسسة *] text, req, default `""`, non-empty check ↔ `store_profile.store_name`
  - `F02` [رقم الهاتف] text, opt, default `""` ↔ `store_profile.phone`
  - `F03` [العملة] select (`DZD`/`SAR`/`USD`/`EUR`), default `DZD` ↔ `store_profile.currency`
  - `F04` [العنوان والولاية] text, opt, default `""` ↔ `store_profile.address`
  - `F05` [اسم المستخدم للمدير *] text, req, trimmed lowercased server-side ↔ `users.username`
  - `F06` [الاسم الكامل] text, opt ↔ `users.full_name`
  - `F07` [كلمة المرور *] password, req, `len >= 4`, salted scrypt hash ↔ `users.password_hash`
  - `F08` [تأكيد كلمة المرور *] password, req, matches `password` ↔ UI validation only
  - `F09` [رمز PIN السريع] password, opt, maxLength 6 (UI) vs 4–8 digits regex server (`authController.js:72`) ↔ `users.pin_hash`
  - `F10` [اسم المستخدم] (Login) text, req ↔ `users.username`
  - `F11` [كلمة المرور] (Login) password, req ↔ `users.password_hash`
  - `F12` [أدخل رمز PIN للكاشير] (Login) password, maxLength 8, req when PIN mode ↔ `users.pin_hash`
- **States:** Loading (`App.jsx:25-34`) ✔ · Empty/Unset setup ✔ · Error alert ✔ · Rate limit `429` error display ✔ · Session expiry `erp:unauthorized` redirect ✔.
- **Settings/Data:** Reads/writes `.auth_secret` in `db.DATA_DIR` (`middleware/auth.js:21`), `users` (`id, username, password_hash, salt, full_name, role, pin_code, pin_hash, created_at`), `store_profile`.
- **Findings:**
  - `⚠ S01.F01`: Only a single `admin` account can ever be created via UI (`setup` locks after 1st user at `authController.js:79`); **NO UI or API route exists to create, list, edit, disable, or reset `cashier` / additional `admin` accounts**, despite `role === 'cashier'` text in `Sidebar.jsx:229` and `requireRole('admin')` middleware.
  - `⚠ S01.F02`: Setup Step 1 offers `SAR`/`USD`/`EUR` (`AuthPage.jsx:226-229`), yet `format.js:22` ignores `store.currency` and only renders `دج` or `DZD`.
  - `⚠ S01.F03`: `F09` `maxLength={6}` on Setup PIN conflicts with `4–8` digit capability allowed in login (`maxLength={8}`) and Settings (`AdvancedTab.jsx:239`).
  - `⚠ S01.F04`: `AuthPage.jsx:144` still renders dark-green neon `favicon.png` and `<Sparkles />` inside CTA, clashing with clean design tokens.

---

## S02 Navigation, Shell, Themes & Localization
- **Purpose:** App shell with collapsible RTL animated sidebar, sticky topbar with page title, DB/status indicator, current Algerian date, Light/Dark quick toggle, 3 dual palettes, corner radius & font scaling, and i18n setup.
- **Entry points:** `Layout.jsx` wraps all authenticated routes (`/` `/products` `/pos` `/reports` `/settings`); `Sidebar.jsx` + `ui/animated-sidebar.tsx`.
- **Areas:** `A1` RTL Right Sidebar (Brand header, Quick Shortcuts group, Operations group, Management expandable submenus, User profile badge, Logout footer, Hover resize rail) · `A2` Top Header (`PanelLeft` toggle, breadcrumb/page title, `محلي آمن` status badge, date pill, theme toggle) · `A3` Scrollable `<main>` container (`max-w-[1440px]`).
- **Buttons / Nav items:**
  - `B01` [Collapse/Expand Rail & Header Trigger] → `handleOpenChange` → persists `erp-otts:sidebar-collapsed` → `Layout.jsx:84` / `Sidebar.jsx:244`
  - `B02` [البحث في المنتجات] → `navigate('/products?focus=search')` → `Sidebar.jsx:143`
  - `B03` [إقفال اليومية (Z)] → `navigate('/pos?z=1')` → `Sidebar.jsx:152`
  - `B04` [لوحة التحكم / نقطة البيع السريعة] → `navigate('/')` / `navigate('/pos')` → `Sidebar.jsx:170`
  - `B05` [المنتجات / الفواتير والتقارير / الإعدادات + 10 submenu links] → toggles accordion + `navigate(...)` → `Sidebar.jsx:184-213`
  - `B06` [تسجيل الخروج] → `logout()` → clears JWT & user keys → `Sidebar.jsx:236` (no confirmation)
  - `B07` [داكن / نهاري] → `persist({ theme })` → updates CSS + SQLite (`if admin`) → `Layout.jsx:114`
- **Settings read/written:** `theme`, `palette` (`royal`/`emerald`/`petrol`), `radius` (`sharp`/`medium`/`pill`), `fontScale` (`sm`/`md`/`lg`), `sidebarCollapsedDefault`, `showStatusIndicator`, local `erp-otts:sidebar-collapsed`.
- **Quality of text / RTL:** Arabic RTL (`Thmanyah` + `Vend Sans` self-hosted fonts). `ar.json` is rich (`264` lines); `en.json` (`235` lines) lacks newer settings keys (`rc`, `nis`, `ai`, `wilaya`, `taxRate`, etc.) and is unused.
- **Findings:**
  - `⚠ S02.F01`: `Layout.jsx:41-52` listens to `window` `navigator.onLine` (network NIC status) to show `محلي آمن`, instead of probing `/api/health` (if local backend crashes while Wi-Fi stays on, badge misleadingly stays green).
  - `⚠ S02.F02`: `client/src/locales/en.json` exists on disk (`235` lines) but `client/src/i18n.js:7-28` only exposes `ar`; no English or French UI switcher exists (critical for Algerian accountants/suppliers).
  - `⚠ S02.F03`: Role visibility missing in `Sidebar.jsx` — cashiers see links to `Settings` (where all writes return `403`), `Reports`, and profit margins.
  - `⚠ S02.F04`: On `/settings`, desktop shows **duplicate stacked navigation menus**: Sidebar's expanded Settings submenu AND `<aside className="w-64">` vertical tab bar side-by-side (`Settings.jsx:121-138` & visual screenshot `themes2-royal-light-settingstabadvanced-1280.png`).

---

## S03 Dashboard & Analytics
- **Purpose:** Business pulse overview by period (`today`, `7d`, `month`): KPI cards, Revenue & Profit Area curve, Top 6 Categories Bar chart, Inventory Health Donut chart, Hot Products (30d), Stagnant Products (30d), and Low Stock table.
- **Entry points:** Route `/` (`Dashboard.jsx`), backend `GET /api/dashboard/stats?period=...` (`dashboardController.js:49`).
- **Areas:** `A1` period segmented bar + Eye toggle + Refresh + Open POS CTA · `A2` 4 KPI cards · `A3` AreaChart card · `A4` 2/3 BarChart + 1/3 Donut chart · `A5` Hot vs Stagnant 2-col lists · `A6` Low Stock table card.
- **Buttons:**
  - `B01` [اليوم / آخر 7 أيام / هذا الشهر] → `setPeriod` → reloads stats → `Dashboard.jsx:215`
  - `B02` [EyeToggle (stats / hot / stagnant / low)] → toggles visibility persisted in `erp-otts:dashboard-hidden` → `Dashboard.jsx:51`
  - `B03` [تحديث] → `load()` → refreshes API → `Dashboard.jsx:225`
  - `B04` [فتح نقطة البيع] → `<Link to="/pos">` → `Dashboard.jsx:229`
  - `B05` [KPI cards / Donut legends / Bar click / Low Stock rows / Hot & Stagnant rows] → drill-down `navigate('/products?...')` or `/reports?...`
- **Tables:** `T01` Low Stock (`المنتج`, `سعر البيع`, `سعر الشراء`, `الكمية`, `الحالة`) · click row navigates · no sort/search/export.
- **States:** Loading (`Box` pulse) ✔ · Empty charts & lists ✔ · Error alert ✔ · Hidden privacy mode ✔.
- **Findings:**
  - `⚠ S03.F01`: `dashboardController.js:83` queries `stock_quantity <= min_stock` (defaults to `0` per product), **ignoring `app_settings.lowStockThreshold` (`5`)** when `min_stock = 0` — causing Dashboard to report `0` low-stock items while Products page flags items under `5`.
  - `⚠ S03.F02`: `Dashboard.jsx:516` ignores `settings.lowStockAlerts` toggle (always displays Low Stock table regardless of preference).
  - `⚠ S03.F03`: `dashboardController.js:146` falls back uncategorized items to English string `'Uncategorized'`, displayed directly in Arabic chart UI.
  - `⚠ S03.F04`: Profit & revenue KPI cards display `total_sell` / `profit` excluding `tax_amount` & `delivery_fee`, with no separate TVA collected or Delivery totals card, nor period-over-period growth % (`vs yesterday / last week`).
  - `⚠ S03.F05`: `Recharts` AreaChart (`polished-light-dash-1280.png`) uses `toIsoDate()` UTC dates (`dashboardController.js:4`), creating timezone boundary mismatch near midnight Algeria time (`UTC+1`), and single-category `BarChart` bars stretch excessively wide without `maxBarSize`.

---

## S04 Point of Sale (POS) & Checkout
- **Purpose:** Fast cashier checkout with catalog search, global keyboard-wedge barcode scanning, category pills, quick service shortcuts, saved cart templates, customer picker, percentage/DZD discount capped by settings, optional TVA, direct or delivery checkout, cash change calculator, Z-Report closeout.
- **Entry points:** Route `/pos` or `/pos?z=1` (`POS.jsx`, `CheckoutModal.jsx`), APIs `POST /api/invoices`, `GET/POST/DELETE /api/templates`, `GET /api/dashboard/zreport`.
- **Areas:** `A1` Header + Reports & Z-Report buttons · `A2` Barcode/Product search bar · `A3` Category filter pills · `A4` 7 Quick Service buttons · `A5` Product grid (`2` to `5` cols) · `A6` Sticky right Cart Sidebar (Template buttons, Customer autocomplete + quick-add, Discount mode & input, Line items list, Totals + TVA + Checkout button).
- **Modals:** `M1` `CheckoutModal` (Step 1: Direct vs Delivery Order details; Step 2: Cash Received + quick denomination chips + Change) · `M2` Sale Success modal (Print / New Sale) · `M3` Save Template modal · `M4` Saved Templates picker modal · `M5` Z-Report modal (`ZReportDoc`, PDF download, Direct Print) · `M6` `PrintInvoiceModal`.
- **Buttons:** 31 in `POS.jsx` + 8 in `CheckoutModal.jsx`: category chips, 7 quick services, product cards (add to cart), cart clear (`window.confirm`), save template, open templates, customer clear & quick add, discount mode `%`/`دج`, line `-` / `+` / delete, direct/delivery submit, quick chips, print, Z-report actions.
- **Fields:**
  - `POS.jsx`: Product search · Customer search (`custQuery`) · Discount numeric input · Template Name · Template Note · Template Search · Z-Report Date · Z-Report Paper size.
  - `CheckoutModal.jsx`: Delivery Customer Name * · Customer Phone · Shipping Address * · Delivery Company (`Yalidine`, `ZR Express`, `Maystro Delivery`, `One Stop`, `Emploide Express`, `Imen Delivery`, `شركة أخرى`) · Tracking Number · Delivery Fee (`دج`) · Cash Received.
- **States:** Loading (Z-report) ✔ · Empty catalog/cart/templates ✔ · Error banner ✔ · Offline (works locally) ✔ · Barcode not found error ✔.
- **Settings read:** `barcodeSound`, `maxDiscountPercent`, `taxRate`, `quickDirectSale`, `currency`, `storeProfile` fields in `ZReportDoc`.
- **Findings:**
  - `⚠ S04.F01` (**Dead Multi-Payment Pipeline**): `invoiceController.js:31`, `CheckoutModal.jsx:39-44`, and `dashboardController.js:209-214` all support `cash`, `card`, `baridimob`, `cheque`, **yet `POS.jsx:121` hardcodes `const [payment] = useState('cash')` with zero payment-method selector UI**, and `ZReportDoc` (`POS.jsx:1284`) hardcodes `['cash']`!
  - `⚠ S04.F02` (**Customer Prefill Lost in Delivery Checkout**): Choosing a saved `customer` in `POS` sidebar does NOT prefill `customer_name` / `customer_phone` inside `CheckoutModal` (`order` mode requires retyping them from scratch, risking duplicate/inconsistent records).
  - `⚠ S04.F03` (**Client-Only Max Discount Cap**): `POS.jsx:303-315` caps discount to `settings.maxDiscountPercent`, while `invoiceController.js:141` only checks `<= totalSell` and ignores `maxDiscountPercent` on backend!
  - `⚠ S04.F04` (**Stale `barcodeSound` Closure**): `POS.jsx:199` `useEffect` dependency array omits `settings.barcodeSound`.
  - `⚠ S04.F05` (**Duplicate Quick Services Polluting Catalog**): Clicking any `QUICK_SERVICES` pill creates a permanent `products` row (`QSV-*`) that immediately appears in the grid right underneath the pill bar (`polished-light-pos-1280.png`) and creates English/mixed duplicates if edited.
  - `⚠ S04.F06` (**Mobile Cart UX Defect**): On mobile (`after-light-pos-360.png`), the cart is stacked underneath all product cards with no floating bottom checkout summary bar.
  - `⚠ S04.F07` (**Out-of-stock Card Tappable & `compactCards` Ignored**): Zero-stock cards allow adding to cart (only failing at final checkout POST), and `POS.jsx` ignores `settings.compactCards` & `settings.lowStockThreshold`.
  - `⚠ S04.F08` (**Core POS Gaps vs Leaders**): No Hold/Park sale, no Split Payment, no inline editable quantity / custom unit price override, no Returns/Refunds, no Cash Drawer Shift (`fond de caisse` / `in-out` cash drops).

---

## S05 Inventory & Product Management
- **Purpose:** Manage physical items, services (`is_service`), bundle/combo products (`is_bundle` with `bundle_item` stock-decrementing components and `accessory` non-decremented links), stock levels, expiry dates, brands, images (compressed base64 in SQLite), freezing, and permanent deletion.
- **Entry points:** `/products` (`?filter=all|low|bundles|services|frozen`, `?search=`, `?focus=search`), `ProductFormModal.jsx`, API `/api/products/*`.
- **Areas:** `A1` 4 interactive KPI filter cards · `A2` conditional low-stock warning banner · `A3` search + filter segment + grid/list toggle + Add Product button · `A4` Grid (`3–5` cols) or List `<table>`.
- **Buttons:** 4 KPI cards · banner quick-filter · 5 filter tabs · Grid/List toggle · Add Product · per-product `[Minus stock -1] [Edit] [Freeze/Unfreeze] [Delete (admin-only backend, window.confirm)]` · modal Close/Cancel/Save/Image upload/Remove/Add relation/Remove relation.
- **Fields (`ProductFormModal`):** Name * · Description · Category (with `datalist` defaults) · Barcode · Brand Name · Brand Logo upload (`256px` compressed) · Product Image (`1024px` JPEG 85% stored in SQLite) · Buy Price · Sell Price · Stock Quantity · Min Stock · Expiry Date · `is_service` checkbox · `is_bundle` checkbox · Dynamic `relations[]` (child product, quantity, `bundle_item`/`accessory`).
- **Tables:** `T01` List View (`المنتج`, `الفئة`, `الباركود`, `المخزون`, `الصلاحية`, `سعر البيع`, `الإجراءات`) · searchable (`search`), filterable (`all`/`low`/`bundles`/`services`/`frozen`), no column sort, no pagination, no bulk select, no CSV/Excel export.
- **Findings:**
  - `⚠ S05.F01` (**Badge vs Filter Threshold Bug**): `Products.jsx:198-201` classifies low stock using `(p.min_stock > 0 ? p.min_stock : thresholdFallback)`, **whereas `StockBadge` at `Products.jsx:422` receives `minStock={p.min_stock}`**, showing green `"متوفر · 3"` inside the `"مخزون منخفض"` filter view!
  - `⚠ S05.F02` (**Orphaned Invoice History on Delete**): `productController.js:280` disables `PRAGMA foreign_keys = OFF` to delete products referenced by `invoice_items`; since `invoice_items` has no `product_name` snapshot column, past receipts permanently degrade to `"عنصر محذوف"`.
  - `⚠ S05.F03` (**Weak Role Check on Mutating Product Routes**): `routes/products.js` only protects `DELETE` with `requireRole('admin')`; `POST`/`PUT`/freeze/decrement allow non-admin users, AND `Products.jsx` shows Delete button even if role isn't admin (`403` only after confirm click).
  - `⚠ S05.F04` (**No Stock Intake / Adjustments / Suppliers / Bulk Tools**): Only `-1` decrement or manual overwrite via Edit modal exists — no restock receiving (`bon d'entrée`), no adjustment reasons (damage/loss/inventory count), no suppliers, no CSV import/export, no barcode label printing, no wholesale tier pricing or SKU/unit field.

---

## S06 Customers & Delivery CRM
- **Purpose:** Minimal customer directory attached to POS carts (`customers` table) and one-off shipping fields saved on `invoices` (`CheckoutModal`).
- **Entry points:** Autocomplete dropdown inside `POS.jsx:735-801`, API `GET /api/customers`, `POST /api/customers` (`routes/customers.js`).
- **Fields:** Quick-add only passes `{ name }` (`POS.jsx:384`) leaving `customers.phone` always empty from UI! DB schema `customers` has `id, name, phone, created_at` (no email, address, wilaya, NIF/RC/NIS/AI, credit limit, debt balance, notes).
- **Findings:**
  - `🔴 S06.F01` (**Critically Thin Placeholder Section**): No dedicated `/customers` page or navigation link, zero edit/delete endpoints, zero customer purchase history / invoice statement, zero phone capture during POS quick-add, and zero credit/debt (`كارني / دين`) or loyalty tracking.
  - `🔴 S06.F02` (**Unused `customer_id` Link**): `invoices.customer_id` is indexed (`idx_invoices_customer`) but never queried by any dashboard, report, or customer view.

---

## S07 Invoices History & Financial Reports
- **Purpose:** Daily and monthly revenue/cost/profit summaries, hourly/daily bar chart, invoice table search, and single/batch printing (`Reports.jsx`).
- **Entry points:** `/reports?type=daily|monthly`, API `GET /api/invoices/report`, `GET /api/invoices`, `GET /api/invoices/:id`.
- **Areas:** `A1` Daily/Monthly toggle + Date/Month picker + Print full report CTA · `A2` 4 KPI cards · `A3` BarChart · `A4` Invoices table with live filter.
- **Tables:** `T01` Invoices (`رقم الفاتورة`, `التاريخ والوقت`, `عدد العناصر`, `المداخيل`, `صافي الربح`, `إجراء [عرض وطباعة]`).
- **Findings:**
  - `⚠ S07.F01` (**Missing Tax & Delivery & Payment Breakdown**): `invoiceController.js:314-321` totals ignore `tax_amount` and `delivery_fee`, and `Reports.jsx` table omits `payment_method`, `tax_amount`, `discount_amount`, and `customer_name` columns even though search filters by `customer_name` (`Reports.jsx:80`)!
  - `⚠ S07.F02` (**Z-Report Total Mismatch**): `dashboardController.js:240` sets `totals.collected = Math.round(totals.sell * 100) / 100` (omits `tax_amount` & `delivery_fee` from collected total!) and `POS.jsx:1284` hides non-cash methods.
  - `⚠ S07.F03` (**No Export / Date Range / Returns / Detailed View**): No CSV/Excel accounting export, no custom `from`–`to` date range, no payment-method filter, no invoice void/refund/credit-note flow, and no cashier attribution on invoices.

---

## S08 Print Engine & Documents
- **Purpose:** Browser/Chromium-free standalone printing architecture supporting 4 drivers (`pdf` via PDFKit + `arabic-persian-reshaper` + `bidi-js`, `windows_gdi` via `winprint.ps1`, `escpos_win` raw USB spooler, `escpos_net` raw TCP:9100), SQLite persistent `print_jobs` queue with retry & PDF downloads, plus HTML modal preview (`PrintInvoiceModal.jsx`).
- **Entry points:** `PrintInvoiceModal.jsx`, `POS.jsx` Z-Report modal, `PrinterTab.jsx`, APIs `/api/print/*`.
- **Documents:** Single invoice, multi-invoice batch report, Z-Report, Printer Test Page across `58mm`, `80mm`, `A4`.
- **Findings:**
  - `⚠ S08.F01` (**`PRINTS_DIR` Fails When Electron Packaged**): `server/src/print/queue.js:13` hardcodes `path.join(__dirname, '..', '..', 'data', 'prints')` instead of `path.join(db.DATA_DIR, 'prints')` (Program Files install dir is read-only when packaged!).
  - `⚠ S08.F02` (**Store Profile & Currency Desync in PDFs**): `documentBuilder.js:18,23-30` reads `store_profile.currency` (`DZD`) instead of `app_settings.currency` (`dzd-ar` / `dzd-code`), ignoring currency display format in General Settings. `PrintInvoiceModal.jsx` & `ZReportDoc` omit `email`/`website` (while `pdfEngine` includes them on A4), and `ZReportDoc` omits `receiptFooter`.
  - `⚠ S08.F03` (**English Labels Inside Arabic PDFs**): `pdfEngine.js` hardcodes English headings (`Item`, `Qty`, `Total`, `Goods total`, `Grand Total`, `Paid`, `Change`, `Daily Close Report (Z)`) even when items & store are Arabic!
  - `⚠ S08.F04` (**Queue Cleanup Scope**): `clearCompletedJobs` (`queue.js:210`) deletes DB rows without removing generated `.pdf` files on disk (files linger until Advanced Tab `clearPrintsCache` is clicked), and non-admins (`cashier`) cannot trigger Test Print (`routes/print.js:16` vs UI not hiding it).

---

## S09 Settings & System Administration
- **Purpose:** Centralized SQLite-synced configuration (`app_settings` + `store_profile`) across 5 tabs (`GeneralTab`, `AppearanceTab`, `StoreTab`, `PrinterTab`, `AdvancedTab`), LAN discovery URLs for Wi-Fi phones, JSON backup export/restore, password/PIN management, and diagnostics/cache maintenance.
- **Entry points:** `/settings?tab=general|appearance|store|printer|advanced`.
- **Settings catalog (verified):**
  - `GeneralTab` (`Save Changes` button): `language` (readonly badge `ar`), `currency` (`dzd-ar`/`dzd-code`), `invoicePrefix`, `taxRate` (`0/9/19/%`), `lowStockThreshold`, `maxDiscountPercent`, `barcodeSound`, `quickDirectSale`.
  - `AppearanceTab` (auto-persist immediately): `palette` (`royal`/`emerald`/`petrol`), `theme` (`light`/`dark`), `radius` (`sharp`/`medium`/`pill`), `fontScale` (`sm`/`md`/`lg`), `sidebarCollapsedDefault`, `showStatusIndicator`, `lowStockAlerts`, `compactCards`.
  - `StoreTab` (`Save Changes` button): `storeLogo`, `storeName`, `phone`, `wilaya`, `commune`, `address`, `email`, `website`, `rc`, `taxId` (NIF), `nis`, `ai`, `receiptFooter`.
  - `PrinterTab` (`Save Printer Settings`): `engine`, `paper_size`, `printer_name`, `network_host`, `network_port`, `copies`, `cut_paper`, `open_drawer` + Queue stats & filter (`all`/`completed`/`failed`).
  - `AdvancedTab`: Credentials form (`current_password`, `new_password`, `confirm_password`, `new_pin`, clear PIN), LAN Wi-Fi URLs (`http://<ip>:5050`), Backup Export/Import (`JSON`), Diagnostics (`products`, `invoices`, `customers`, `templates`, `dbBytes`, `pdfCount`, `pdfBytes`), Clear PDFs cache, Reset UI settings.
- **Findings:**
  - `⚠ S09.F01` (**Missing Backup Coverage**): `AdvancedTab.jsx:135-147` exports ONLY `settings`, `products`, `invoices` — **omitting `customers`, `templates`, `store_profile`, `print_settings`, and `product_relations` (bundles)**! Restoring a JSON backup to a fresh DB loses all bundles, customers, templates, and store branding!
  - `⚠ S09.F02` (**Missing Cashiers / User & Permission Admin Tab**): Despite multi-role auth (`admin`/`cashier`), there is NO Users & Roles tab to add employees, assign roles, or view audit logs.
  - `⚠ S09.F03` (**Save Button UX Split**): `GeneralTab` and `StoreTab` require bottom `Save` click, `AppearanceTab` auto-saves immediately, `PrinterTab` has its own mid-page `Save` button, and unsaved `dirty` draft changes in `GeneralTab`/`StoreTab` are silently lost if switching tabs or navigating away without prompt!
  - `⚠ S09.F04` (**Non-Admin Feedback Gap**): If a `cashier` visits `/settings`, `SettingsContext.persist` catches `403` silently (`SettingsContext.jsx:198`) and shows toast `"تم تطبيق المظهر وحفظه"` (`Settings.jsx:153`) even though server rejected saving to SQLite!

---

## S10 Desktop Shell (Electron) & Launcher
- **Purpose:** Hardened desktop runtime (`electron@42.11.18`, `ABI 146`) embedding Express (`0.0.0.0:5050`) + SQLite in-process while keeping LAN Wi-Fi access active for phones/tablets, plus VBScript/batch launcher fallback.
- **Entry points:** `electron/main.js`, `electron/preload.js`, `electron/launch.js`, `electron/rebuild.js`, `run-erp.vbs`, `start-erp.bat`, `package.json`.
- **Findings:**
  - `⚠ S10.F01` (**`PRINTS_DIR` & No Built-In Tray/Shortcuts/Auto-Backup**): Aside from `PRINTS_DIR` hardcoding (`S08.F01`), Electron has `Menu.setApplicationMenu(null)` without native keyboard shortcuts or system tray background mode (closing main window terminates the LAN server used by phones!) and no automatic scheduled SQLite backup.
  - `⚠ S10.F02` (**No Built-In Print Bridge in Preload**): `preload.js` only exposes `{ isElectron, platform, versions }`; no Electron IPC for native print dialog, app update check, or user-friendly folder picker for backups.
  - `⚠ S10.F03` (**Mixed ABI Developer Friction**): `server/node_modules/better-sqlite3` compiled for Electron `ABI 146` cannot run directly under system `node` (`ABI 147`) unless invoked via `npm run server:start` (`ELECTRON_RUN_AS_NODE=1`) or rebuilt.

---

## Unified Conclusion

### Section Summary & Health Map
| ID | Section | Screens / Tabs | Custom Buttons | Fields | Tables (UI / DB) | Settings | Health |
|---|---|---|---|---|---|---|---|
| `S01` | Auth & Onboarding | 1 (4 modes/steps) | 7 | 12 | 0 / 1 (`users`) | 0 | 🟡 Thin (single admin only, no user mgmt) |
| `S02` | Shell, Themes & i18n | Shell + 3 dual themes | 15 nav/shell | 0 | 0 / 0 | 6 | 🟡 Thin (nested settings nav, unused `en.json`) |
| `S03` | Dashboard & Analytics | 1 (3 periods) | 9+ | 0 | 1 / 0 | 0 | ✅ Solid visual base, minor SQL/threshold drift |
| `S04` | POS & Checkout | 1 + 6 modals | 39 | 15 | 1 / 2 (`invoices`,`templates`) | 5 | 🟡 Thin (cash-only bug, no hold/split/returns) |
| `S05` | Inventory & Products | 1 + 1 modal | 20 | 17 | 1 / 2 (`products`,`product_relations`) | 3 | 🟡 Thin (no stock intake/suppliers/bulk/CSV) |
| `S06` | Customers & CRM | POS dropdown only | 2 | 1 | 0 / 1 (`customers`) | 0 | 🔴 Placeholder (no page, no edit, no credit/debt) |
| `S07` | Invoices & Reports | 1 | 4+ | 2 | 1 / 2 (`invoices`,`invoice_items`) | 0 | 🟡 Thin (no TVA/delivery/method cols, no export/refunds) |
| `S08` | Print Engine & Docs | 1 modal + 3 engines | 15 | 6 | 1 / 2 (`print_settings`,`print_jobs`) | 8 | ✅ Strong engine, `PRINTS_DIR` & i18n gaps |
| `S09` | Settings & System Admin | 5 tabs | 15 | 25 | 0 / 2 (`app_settings`,`store_profile`) | 17 | ✅ Rich, backup incomplete & no Users/Roles tab |
| `S10` | Electron Desktop & Ops | Window + Launcher | 0 | 0 | 0 / 0 | 0 | 🟡 Working base, closes LAN on window X, no tray/backup |

### What ERP-OTTS Can Really Do Today
Today ERP-OTTS is an **offline-first Arabic RTL desktop & LAN POS/ERP** built on Electron + Express + SQLite. An initial setup wizard registers the store profile and one admin account with salted `scrypt` password and optional PIN login. Staff can manage products (including images, brands, expiry dates, services, and auto-decrementing bundles), sell quickly via global barcode scanner or grid in POS, apply percentage/DZD discounts and TVA %, save recurring cart templates, tag customers or attach Algerian delivery companies (Yalidine, ZR Express, etc.), compute cash change, view Recharts dashboards and daily/monthly reports, export Z-Reports, customize 3 dual Light/Dark themes and Algerian fiscal metadata (`RC`/`NIF`/`NIS`/`AI`), print independently via PDFKit / Windows GDI / ESC-POS without Chromium, and expose a local Wi-Fi URL for mobile browsers.

### Top 10 Findings (Pass C)
1. **Dead Multi-Payment Pipeline (`S04.F01`):** Backend & `CheckoutModal` support `cash`/`card`/`baridimob`/`cheque`, yet `POS.jsx:121` locks `payment='cash'` and `ZReportDoc` hides the other 3 methods.
2. **Critically Thin Customers & Credit Module (`S06.F01`):** No Customers page, no edit/delete, quick-add drops phone number, and zero customer debt/credit tracking (`كارني`).
3. **No Multi-User / Cashier Management (`S01.F01`, `S09.F02`):** Setup creates only one admin; impossible to add cashiers or assign role permissions from UI, and backend `products` routes allow non-admins to mutate items.
4. **Deleted Products Corrupt Past Invoice Line Items (`S05.F02`):** `invoice_items` lacks a `product_name` snapshot column and relies on `foreign_keys = OFF` deletion, turning past items into `"عنصر محذوف"`.
5. **Z-Report & Reports Accounting Drift (`S07.F01`–`S07.F02`):** `ZReport` `collected` omits `tax_amount` + `delivery_fee`, and `Reports` lacks TVA/delivery/payment columns, CSV/Excel export, and invoice refunds/returns.
6. **Low-Stock Threshold Contradiction (`S03.F01`, `S05.F01`):** Dashboard ignores `lowStockThreshold`, while `Products.jsx` filter counts against `lowStockThreshold` even as card `StockBadge` compares against `p.min_stock`.
7. **Incomplete JSON Backup (`S09.F01`):** Exported JSON omits `customers`, `templates`, `store_profile`, `product_relations` (bundles), and `print_settings`.
8. **Backend Fails to Enforce `maxDiscountPercent` (`S04.F03`):** Discount cap is validated only in React UI, bypassed by direct API requests.
9. **Mobile POS Cart Unreachable (`S04.F06`) & Nested Settings Menu (`S02.F04`):** Cart renders below the catalog on narrow screens without a sticky summary bar, and `/settings` duplicates the vertical sidebar menu.
10. **`PRINTS_DIR` Path Hardcoding (`S08.F01`) & Cash Drawer / Tray Continuity (`S10.F01`):** Print queue hardcodes relative `data/prints` instead of `db.DATA_DIR`, and closing Electron kills the LAN server without a system-tray option.

---

## Post-Expansion Delta (Verified State After R1 + R2 + R3)

- **SQLite Tables (`20`):** Original 11 + `cash_movements`, `customer_payments`, `pos_shifts`, `stock_movements`, `audit_logs`, `suppliers`, `purchases`, `purchase_items`, `expenses`.
- **Client Inventory (`pass_c.js` custom UI totals):** `223` interactive buttons, `153` form inputs, `11` tables across `52` source files.
- **Pass C Remediations Verified:** All 10 Pass C bugs above resolved (except multi-user team management in finding #3 intentionally excluded per `Q4` single-admin decision).
- **Design System & Shell:** `Apple Gallery` (`#f5f5f7`/`#0066cc` light, `#000000`/`#272729`/`#2997ff` dark) applied across UI alongside optional `royal`/`emerald`/`petrol` themes; flattened Settings sub-nav; `Ctrl+K` command palette; Alerts Bell; live `/api/health` check; `AR`/`FR`/`EN` live RTL/LTR switching; Electron System Tray, rotating auto-backup, and dual-screen Customer Display.
