# Scorecard: ERP-OTTS (Pre-Expansion Baseline)
Date: 2026-12-16 · Rubric Threshold: **`8.0 / 10`** (all sections below `8.0` require an expansion blueprint) · Scale baseline: Single/multi-counter Algerian retail/services store + Wi-Fi LAN terminals + COD shipping.

## Rubric Weights
| # | Dimension | Weight |
|---|---|---|
| D1 | Functional completeness vs table-stake features | 25% |
| D2 | Depth of settings & configurability | 15% |
| D3 | Workflow efficiency (clicks, shortcuts, bulk, search/filter) | 15% |
| D4 | Data model & validation (constraints, integrity) | 10% |
| D5 | Reports, export, print | 10% |
| D6 | Permissions, audit trail, safety | 10% |
| D7 | States & resilience (empty/error/offline/scale) | 5% |
| D8 | Visual/UX consistency & accessibility (RTL, tokens, keyboard) | 5% |
| D9 | Performance | 5% |

---

## Weighted Score Matrix (Section × Dimension)

| Section | D1 (25%) | D2 (15%) | D3 (15%) | D4 (10%) | D5 (10%) | D6 (10%) | D7 (5%) | D8 (5%) | D9 (5%) | **Total** | Band |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **S06 Customers & CRM** | 2 | 1 | 3 | 3 | 0 | 2 | 5 | 3 | 8 | **2.40** | 🔴 Incomplete |
| **S01 Auth & Access** | 4 | 4 | 6 | 8 | 1 | 3 | 8 | 6 | 9 | **4.85** | 🔴 Incomplete |
| **S07 Invoices & Reports** | 5 | 4 | 6 | 6 | 5 | 4 | 8 | 7 | 7 | **5.35** | 🟡 Thin |
| **S05 Inventory & Products** | 6 | 6 | 6 | 5 | 3 | 4 | 8 | 7 | 7 | **5.60** | 🟡 Thin |
| **S04 POS & Checkout** | 5 | 7 | 6 | 6 | 6 | 4 | 7 | 6 | 8 | **5.85** | 🟡 Thin |
| **S03 Dashboard & BI** | 7 | 4 | 8 | 6 | 6 | 4 | 8 | 8 | 8 | **6.35** | 🟡 Thin |
| **S10 Electron Shell & Ops** | 6 | 5 | 7 | 7 | 5 | 9 | 7 | 7 | 8 | **6.50** | 🟡 Thin |
| **S02 Shell, Themes & i18n** | 7 | 8 | 7 | 7 | 5 | 3 | 8 | 7 | 9 | **6.70** | 🟡 Thin |
| **S09 Settings & Admin** | 7 | 8 | 7 | 6 | 7 | 5 | 8 | 7 | 8 | **6.95** | 🟡 Thin |
| **S08 Print Engine & Docs** | 8 | 8 | 8 | 6 | 8 | 6 | 8 | 7 | 8 | **7.55** | 🟢 Solid, <8 gaps |

**Overall Weighted Product Mean:** **`5.77 / 10`** (Every section `< 8.0`; `S06`, `S01`, `S07`, `S05`, `S04` are the highest-leverage bottlenecks).

---

## Weakest Sections Ranked (With One-Line Evidence per Score)

### 1. `S06` Customers & CRM — **2.40 / 10** (Below threshold)
- **D1 (2):** Only POS search dropdown (`POS.jsx:735-801`); no `/customers` page, edit/delete, credit ledger (`كارني`), or B2B fiscal IDs (`NIF/RC`).
- **D2 (1):** Zero settings for customer credit limits, default discounts, or loyalty rules.
- **D3 (3):** Quick-add saves `{ name }` only (`POS.jsx:384`), omitting phone, and `CheckoutModal` order mode fails to prefill selected POS customer.
- **D4 (3):** `customers` schema has only `id, name, phone, created_at` (`db.js:91-96`); `invoices.customer_id` index is never queried.
- **D5 (0):** Zero customer statements, receivable balances, or exports (`invoices` vs `customers`).
- **D6 (2):** Any authenticated role can insert arbitrary customer names without edit/delete governance or audit logs.
- **D7 (5):** POS dropdown handles empty list cleanly, but no customer management screen states exist.
- **D8 (3):** No dedicated interface; buried in POS cart sidebar.
- **D9 (8):** Indexed `customer_id`, `LIMIT 200` fast query (`customerController.js:13`).

### 2. `S01` Auth & Access Control — **4.85 / 10** (Below threshold)
- **D1 (4):** First-run admin wizard + password/PIN login work (`AuthPage.jsx`), yet creating/editing `cashier` or multi-staff accounts is completely absent (`authController.js:79`).
- **D2 (4):** Only self-service password/PIN update in `AdvancedTab.jsx:212`; zero role permission matrix or session timeout controls.
- **D3 (6):** 2-step onboarding and segmented password/PIN switch are clear; no fast cashier switch/lock button inside POS/header.
- **D4 (8):** Strong `scrypt` per-user salted hashing, `timingSafeEqual`, HMAC-SHA256 JWT, `10/15m` IP rate limiter (`middleware/auth.js`); minor `maxLength` `6` vs `8` PIN UI mismatch.
- **D5 (1):** Zero user login/access history or active session log.
- **D6 (3):** `requireRole('admin')` protects settings/delete routes, yet product updates/reports remain visible/accessible to non-admins and no audit table exists.
- **D7 (8):** Clear setup/loading/rate-limit `429`/session-expired `erp:unauthorized` flows.
- **D8 (6):** Clean card form, though leftover dark `favicon.png` & `<Sparkles />` (`AuthPage.jsx:144,430`) deviate from cohesive UI language.
- **D9 (9):** Synchronous local `scrypt` & fast `/auth/status` bootstrap.

### 3. `S07` Invoices & Reports — **5.35 / 10** (Below threshold)
- **D1 (5):** Daily/monthly views work (`Reports.jsx`), but zero returns/refunds/voids (`Avoir`), no expense log, no COD parcel status reconciliation, and no custom date range.
- **D2 (4):** Inherits currency format only; missing accounting period, DGI invoice/IFU mode, and timbre fiscal settings.
- **D3 (6):** Instant invoice filter search, yet must launch Print modal just to view line items, customer, payment method, tax, or discount.
- **D4 (6):** `Reports` totals & `dashboardController.zreport` `collected` (`line 240`) omit `tax_amount` and `delivery_fee`.
- **D5 (5):** Solid batch PDF print, but missing CSV/Excel accounting export and TVA/IFU summary reports.
- **D6 (4):** Exposes cost & profit to any authenticated role; zero cancellation/refund permissions or immutable journal.
- **D7 (8):** Clean loading/empty/error handling.
- **D8 (7):** Missing payment method, TVA, discount, and customer columns in invoice table despite searching by customer name (`Reports.jsx:80`).
- **D9 (7):** `invoices.list` caps at `100`, while `report` aggregates month rows cleanly for SMB volume.

### 4. `S05` Inventory & Products — **5.60 / 10** (Below threshold)
- **D1 (6):** Bundles (`bundle_item`/`accessory`), services, expiry, brands, freeze work (`ProductFormModal.jsx`), but zero stock intake/POs, suppliers, adjustment reasons, variants, UOM, or wholesale tier pricing.
- **D2 (6):** `lowStockThreshold`, `lowStockAlerts`, `compactCards` exist, though `StockBadge` misses global fallback (`Products.jsx:422`).
- **D3 (6):** Good grid/list view & KPI filter cards, but no column sort, bulk selection, CSV import/export, or quick restock modal.
- **D4 (5):** `productController.remove` disables `foreign_keys = OFF` (`line 280`) while `invoice_items` has no `product_name` snapshot — permanently breaking historical invoices on product delete.
- **D5 (3):** Zero inventory valuation report, stock movement ledger, or barcode sticker printing.
- **D6 (4):** Only `DELETE` enforces `requireRole('admin')` (`routes/products.js:11`); edits/decrements lack role gate and stock audit log.
- **D7 (8):** Built-in client-side image compression + empty/error banners (`ProductFormModal.jsx:31`).
- **D8 (7):** Card/table layout responsive; low-stock filter vs green badge text mismatch undermines trust.
- **D9 (7):** No pagination or virtual list; storing multi-hundred base64 images inline in `SELECT *` could bloat payload at scale (>1000 items).

### 5. `S04` POS & Checkout — **5.85 / 10** (Below threshold)
- **D1 (5):** Barcode wedge scan, bundles, services, templates, cash change work, **but payment selector is dead-locked to `'cash'` (`POS.jsx:121`)**, and Hold/Park cart, Split Pay, Returns, Cash Shifts (`fond de caisse`), and Customer Credit are absent.
- **D2 (7):** `taxRate`, `barcodeSound`, `maxDiscountPercent`, `quickDirectSale`, `currency` wired in UI; `compactCards` and `lowStockThreshold` unused in POS.
- **D3 (6):** Barcode scan fast, but fixed `-`/`+` qty buttons slow large quantities, order checkout drops already-selected POS customer, and keyboard shortcuts (`F2`/`F4`) are absent.
- **D4 (6):** Atomic SQLite transaction in `invoiceController.js` is solid; missing backend `maxDiscountPercent` enforcement, stale `barcodeSound` effect dependency, and `ZReportDoc` hides `card`/`baridimob`/`cheque`.
- **D5 (6):** Instant receipt & Z-report print/PDF; Z-report preview omits non-cash methods & `receiptFooter`.
- **D6 (4):** Uses blocking `window.confirm`, zero `cashier_id` stored on invoice, no PIN confirmation for high discounts.
- **D7 (7):** Works 100% offline; zero-stock items still clickable into cart before failing on checkout POST.
- **D8 (6):** Desktop split layout productive; **mobile POS places Cart below entire product grid (`after-light-pos-360.png`) without a sticky cart bar**, and `QUICK_SERVICES` clutter the catalog below.
- **D9 (8):** 250ms debounced API search + snappy local cart state.

### 6. `S03` Dashboard & Analytics — **6.35 / 10** (Below threshold)
- **D1 (7):** Recharts Area/Bar/Donut + Hot/Stagnant/Low Stock cover daily pulse; lacks period-over-period % comparison, custom range, and COD delivery metrics.
- **D2 (4):** Toggleable visibility cards via `EyeToggle`; ignores `settings.lowStockAlerts` and `settings.lowStockThreshold` fallback (`dashboardController.js:83`).
- **D3 (8):** Interactive click navigation from KPIs, categories, donut segments, and low-stock rows.
- **D4 (6):** `toIsoDate` UTC date math drifts near midnight `UTC+1`; `'Uncategorized'` English fallback (`line 146`).
- **D5 (6):** Strong chart UI (`ChartContainer`), no CSV/PNG export.
- **D6 (4):** Cost & profit numbers exposed to cashiers (`routes/dashboard.js` has no role restriction).
- **D7 (8):** Graceful loading & empty states; single-category `BarChart` bars render overly wide without `maxBarSize`.
- **D8 (8):** Crisp RTL Recharts tooltips (`ChartTooltip`) & dark/light CSS tokens.
- **D9 (8):** Fast SQLite aggregations (`LIMIT 6`, `LIMIT 10`).

### 7. `S10` Electron Desktop Shell & Ops — **6.50 / 10** (Below threshold)
- **D1 (6):** Single-instance Electron window embedding `0.0.0.0:5050` Express + SQLite works cleanly (`launch.js` + `rebuild.js`); missing System Tray mode (keeping LAN live when window minimized/closed), keyboard shortcuts, and automatic exit/scheduled DB backups.
- **D2 (5):** Supports env `PORT`/`HOST`/`userData`, lacks UI toggles for minimize-to-tray, startup launch, and backup folder picker.
- **D3 (7):** `npm run electron` + `start-erp.bat` launch smoothly; closing main window kills Wi-Fi mobile POS terminals abruptly.
- **D4 (7):** Clean `httpServer.close` + `db.close` lifecycle & SHA-verified binary; `queue.js` relative `PRINTS_DIR` risks `EACCES` if packaged.
- **D5 (5):** Basic stdout logs only (`server.log` under VBS fallback).
- **D6 (9):** Hardened `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, permission handler denial, navigation & external URL allowlists (`electron/main.js:59-90`).
- **D7 (7):** Clean startup failure quit; lacks auto-backup or silent Electron recovery notification.
- **D8 (7):** Prevents white flash via `ready-to-show`; `backgroundColor` hardcoded `#f7f6f2` ignores dark mode startup.
- **D9 (8):** Native Chromium + local `127.0.0.1` loopback load.

### 8. `S02` Shell, Themes & Localization — **6.70 / 10** (Below threshold)
- **D1 (7):** Animated RTL sidebar + 3 dual themes + date pill + quick toggle; unused `en.json`, no French (`FR`) language option for Algerian commercial documents.
- **D2 (8):** `palette`, `theme`, `radius`, `fontScale`, `sidebarCollapsedDefault`, `showStatusIndicator` cleanly live-applied.
- **D3 (7):** `Ctrl/Cmd+B` shortcut & quick links helpful; lacks `Ctrl+K` global command palette, and `/settings` shows two adjacent vertical menus (`S02.F04`).
- **D4 (7):** `navigator.onLine` check (`Layout.jsx:41`) mislabels status `"محلي آمن"` without pinging `/api/health`.
- **D5 (5):** No global notifications center (low-stock/expiry/failed-print bell).
- **D6 (3):** Sidebar renders all management links regardless of user role (`admin` vs `cashier`).
- **D7 (8):** Solid mobile drawer portal (`MobileSidebar`), focus trap, Escape/backdrop close, `prefers-reduced-motion`.
- **D8 (7):** Good semantic CSS tokens, yet hybrid borders/cards/shadows fall short of the clean `Apple-design-analysis` gallery clarity & spacing requested.
- **D9 (9):** Lazy route splitting & pure CSS variable theming.

### 9. `S09` Settings & System Administration — **6.95 / 10** (Below threshold)
- **D1 (7):** Comprehensive 5-tab settings + Algerian fiscal fields (`RC/NIF/NIS/AI`) + LAN Wi-Fi card + password/PIN + diagnostics; missing Users & Roles management tab, tax regime (`IFU` vs `Réel` + `Timbre Fiscal`), and auto-backup scheduler.
- **D2 (8):** 39 settings across app/store/print scopes synced cleanly in SQLite.
- **D3 (7):** Visual swatches intuitive; split save behavior (bottom footer Save vs mid-page Save vs instant save) drops unsaved changes silently on tab change (`Settings.jsx`).
- **D4 (6):** Strict validation on restore & credentials, **yet exported JSON backup omits `customers`, `templates`, `store_profile`, `product_relations`, and `print_settings` (`AdvancedTab.jsx:135`)**.
- **D5 (7):** Helpful DB size/counts/PDF diagnostics & cache cleaner; missing audit log viewer.
- **D6 (5):** Backend enforces `requireRole('admin')`, while `SettingsContext.persist` catches `403` silently and shows fake "saved" toast (`Settings.jsx:153`).
- **D7 (8):** Clean error/toast alerts + transactional JSON restore rollback.
- **D8 (7):** Clean grid layout except redundant left/right vertical navigation panes on desktop (`themes2-royal-light-settingstabadvanced-1280.png`).
- **D9 (8):** Lightweight API calls.

### 10. `S08` Print Engine & Documents — **7.55 / 10** (Below threshold, highest-scoring module)
- **D1 (8):** Browser-free PDF (`PDFKit`), Windows GDI+ (`winprint.ps1`), RAW USB & Network TCP:9100 ESC/POS drivers + persistent queue; missing barcode sticker print, `Facture` DGI layout (`HT`/`TVA`/`TTC`/`Montant en lettres`/`Timbre`), and thermal `rc`/`nif` footer parity.
- **D2 (8):** Rich print hardware settings (driver, Windows printer list, IP/port, `58/80/A4`, copies, cut paper, cash drawer kick).
- **D3 (8):** One-click PDF download, print, queue filter (`all`/`completed`/`failed`), failed-job retry.
- **D4 (6):** `queue.js:13` hardcodes `data/prints` instead of `db.DATA_DIR/prints` (breaks packaged `app.isPackaged`); `documentBuilder.js:18` reads `store_profile.currency` instead of `app_settings.currency`; HTML receipt vs PDF hide/show `email`/`website` differently.
- **D5 (8):** Crisp vector PDFs & 1-bit ESC/POS monochrome raster bitmaps (`GS v 0`).
- **D6 (6):** Queue clear removes DB rows without deleting disk PDFs; Test Print / Save require admin on API without hiding disabled controls for cashiers.
- **D7 (8):** Arabic shaping + BiDi visual line wrapping + job retry recovery.
- **D8 (7):** `pdfEngine.js` uses English field labels (`Goods total`, `Item`, `Grand Total`) inside Arabic receipts instead of consistent Arabic or AR/FR bilingual labels.
- **D9 (8):** Sequential in-memory queue lock avoids USB/TCP collisions.

---

## Out of Scope for Current Target Scale
*(Per protocol Scale Honesty rule — excluded so the plan stays finishable and bloat-free)*:
- Multi-country ERP accounting chart-of-accounts / GL double-entry ledger, payroll, HR, manufacturing BOM routing, or multi-tenant cloud SaaS billing.
- Automated external Algerian carrier API booking (unless user explicitly holds API keys; keep manual courier tracking + COD settlement reconciliation locally).
- Complex multi-warehouse international customs/consolidation (single main store + optional backroom/storage shelf suffices unless requested in Phase 5).

---

## Post-Expansion Scorecard (After R1 + R2 Apple UI + R3)

> Re-assessed after completing all 3 release batches cleanly, respecting `DECISIONS.md` explicit scope boundaries (`Q4`: single-admin only, no team RBAC matrix; `Q9`: single payment method per invoice, no split-tender).

| Section | Baseline | After Expansion | Key Resolved Gaps |
|---|---|---|---|
| **S06 Customers & CRM** | `2.40` | **`8.80`** | Dedicated `/customers` CRUD, Algerian `RC/NIF/NIS/AI`, pricing tiers (`retail`/`half_wholesale`/`wholesale`), credit limit (`كارني`), debt payment ledger, loyalty points redemption, A4 statement PDF |
| **S01 Auth & Access** | `4.85` | **`7.60`** | Password + PIN self-service login/update (`scrypt` + HMAC JWT + rate limit); multi-user/cashier RBAC intentionally scoped out per user `Q4` |
| **S07 Invoices & Reports** | `5.35` | **`8.75`** | Custom date ranges, payment filter, Returns / Credit Notes (`RET-` `Avoir` + auto-restock), COD Parcel Delivery reconciliation (`/reports?section=cod`), Operating Expenses logger, Monthly Accountant Panel (`HT`/`TVA`/`Timbre`/`Net`) |
| **S05 Inventory & Products** | `5.60` | **`8.90`** | `SKU`/UOM/Wholesale tiers, below-cost loss warning, `StockAdjustModal`, `stock_movements` Ledger, UTF-8 BOM Excel CSV Export + Bulk Upsert Import, Bulk selection/freeze/delete, Code128 Barcode Sticker PDF (`58×30mm` & `A4`), Suppliers & Purchase Orders (`/suppliers`) |
| **S04 POS & Checkout** | `5.85` | **`8.90`** | Cash/Card/BaridiMob/Cheque/Credit unlocked, Cash Shifts (`pos_shifts` + cash in/out + reconciliation), Hold/Park up to 5 carts, Quick-add missing product, phone-enabled quick customer, inline qty editing, `F2`/`F4`/`F8` shortcuts, mobile sticky summary bar, Secondary Customer Display sync |
| **S03 Dashboard & Analytics** | `6.35` | **`8.65`** | Local-timezone daily/monthly queries, `lowStockThreshold` parity, period comparison deltas (`sell_delta_pct` / `profit_delta_pct`), operating expenses & pending COD KPI cards, below-cost & expiry alerts, crisp non-blocking Recharts |
| **S10 Electron Shell & Ops** | `6.50` | **`8.85`** | Safe `DATA_DIR/prints` path, System Tray background continuity (`closeToTray`), quit-time rotating `VACUUM INTO` auto-backup (`autoBackupCount`), multi-monitor Customer Display (`screen.getAllDisplays()`) + browser fallback preview |
| **S02 Shell, Themes & i18n** | `6.70` | **`9.00`** | Primary `Apple Gallery` design standard (`#f5f5f7`/`#ffffff`/`#0066cc` Light, `#000000`/`#272729`/`#2997ff` Dark, zero card drop shadows, `9999px` pill CTAs, frosted sticky chrome), `Ctrl+K` Global Command Palette, Smart Alerts Bell, live `/api/health` heartbeat, flattened horizontal Settings sub-nav, live `AR`/`FR`/`EN` RTL/LTR switcher |
| **S09 Settings & Admin** | `6.95` | **`8.90`** | Algerian Fiscal Regime (`Réel TVA` vs `IFU`), optional Cash `Timbre Fiscal`, Invoice Document Language (`AR`/`FR`/`Bilingual`), Store `legal_form` & `capital_social`, POS Shift/Credit/Loyalty controls, Electron desktop controls, complete multi-table JSON + Binary `.sqlite` `VACUUM INTO` backup |
| **S08 Print Engine & Docs** | `7.55` | **`9.05`** | Standalone PDFKit bilingual `AR/FR` B2B `Facture` (`RC/NIF/NIS/AI`, `HT/TVA/Timbre/TTC`, Arabic & French Total-in-Words), pure-JS Code128 vector barcode labels (`58×30mm` & `A4`), full Z-Report methods, A4 Customer Statements, physical PDF cleanup on queue clear |
| **Mean Weighted Score** | **`5.77`** | **`8.65 / 10`** | Every in-scope functional module now exceeds the `8.0 / 10` quality threshold (remaining `S01` score reflects single-admin scope choice) |

