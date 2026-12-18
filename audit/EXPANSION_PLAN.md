# Final Expansion Specification: ERP-OTTS + Apple Design System
**Status:** Phase 6 Final Spec (Read-Only — Awaiting Final `"نعم / Proceed"` to Start Build Phase 7) · **Date:** 2026-12-16
**Scope Lock:** Driven strictly by [DECISIONS.md](file:///c:/Users/HOME%20PC/Downloads/Default-Project-main/Default-Project-main/audit/DECISIONS.md) (Q1–Q12). Single-admin authentication retained; Split-tender excluded.

---

## 1. Release Roadmap (Ordered by Dependencies)

| Release | Focus | Sections Touched | Key Deliverables | Effort | Risk |
|---|---|---|---|---|---|
| **R1** | **Foundations, Data Integrity, POS Operations & Customers/Credit** | `C01`, `S04`, `S06`, `S07` (Returns), `S09` (Backup/Tax) | DB snapshot backup + `invoice_items` snapshot, `PRINTS_DIR` fix, Z-Report & threshold bug fixes, 4 payments + Customer Credit (`كارني`), `/customers` full CRM + B2B + Loyalty, Shifts (`pos_shifts`), Hold carts, Returns (`Avoir`), Quick-add product in POS, `IFU`/`TVA`/`Timbre` | **L** | **M** |
| **R2** | **Apple Design Language Overhaul + Electron Tray & Customer Display** | `C03`, `S01` (Auth visual), `S02`, `S10`, `S09` (Nav/UX) | Apple Gallery design tokens (`index.css`/`ui.js`), refactored pill buttons & hairline cards, frosted sticky topbar & mobile POS cart bar, removed duplicate Settings menu, custom `ConfirmDialog`, `Ctrl+K` Global Search, Alerts Bell, live `/api/health`, Electron System Tray + Auto-Backup + Multi-monitor Customer Display | **L** | **L** |
| **R3** | **Stock Ledger, Suppliers, COD/Expenses & Bilingual Fiscal Print** | `S03`, `S05`, `S07`, `S08`, `S02` (i18n) | `stock_movements` + adjustment log, `suppliers` + `purchases` + supplier debt, Retail/Half-Wholesale/Wholesale tiers, SKU/Unit, Expiry/Loss guard, CSV BOM import/export + Bulk actions, Barcode labels PDF, COD status + settlement, Expenses + Accountant Monthly Panel, AR/FR `Facture B2B` (`HT/TVA/TTC` + Words), live `AR/FR/EN` switcher | **L** | **M** |

---

## 2. Per-Section Executable Specifications

### A. Apple Design System (`C03` — `Apple-design-analysis` Compliance)
Applied globally in **R2** across all pages, modals, and `electron` views (preserving `royal`, `emerald`, `petrol` as secondary selectable themes inside `AppearanceTab`):
- **Default Theme (`palette: "apple"`, Light & Dark):**
  - *Light Tokens:* `--background: #f5f5f7`, `--card: #ffffff`, `--card-alt: #fafafc`, `--foreground: #1d1d1f`, `--muted-foreground: #7a7a7a` (`#333333` strong), `--border: #e0e0e0`, `--ring-soft: rgba(0, 0, 0, 0.04)`, `--primary: #0066cc`, `--ring: #0071e3`.
  - *Dark Tokens:* `--background: #000000`, `--card: #272729`, `--card-alt: #2a2a2c`, `--popover: #252527`, `--foreground: #ffffff`, `--muted-foreground: #cccccc`, `--border: #38383a`, `--primary: #0066cc`, `--link-accent: #2997ff`.
- **Surfaces & Elevation:** Zero box-shadow on UI chrome cards/buttons; separation relies on Light/Parchment or Near-Black `#252527/#272729/#2a2a2c` canvas alternation + `1px solid var(--border)` hairlines. Only showcase product photos carry soft shadow (`rgba(0,0,0,0.22) 3px 5px 30px`). Zero decorative CSS gradients.
- **Shape & Control Grammar:**
  - `button-primary` (`GlowButton` refactored): `rounded-full bg-primary text-white text-[15px] font-normal px-[22px] py-[11px] min-h-[44px] active:scale-[0.95] transition-transform`.
  - `button-secondary-pill`: `rounded-full border border-primary bg-card text-primary hover:bg-primary/5 active:scale-[0.95]`.
  - `button-pearl-capsule`: `rounded-[11px] bg-[#fafafc] dark:bg-[#2a2a2c] text-[#333333] dark:text-[#e5e5e7] border-[3px] border-[#f0f0f0] dark:border-[#38383a]`.
  - `button-dark-utility`: `rounded-[8px] bg-[#1d1d1f] text-white text-[14px] px-[15px] py-[8px] active:scale-[0.95]`.
  - `search-input`: `rounded-full h-[44px] px-5 border border-black/8 dark:border-white/10`.
  - `utility-card`: `rounded-[18px] border border-[var(--border)] p-6` (`24px` whitespace).
  - `frosted-bar` (Top Header & Mobile Cart Bar & Modal Footers): `bg-background/80 backdrop-blur-[20px] backdrop-saturate-[180%]`.
- **Typography Scale:** Weights strictly `300`, `400`, `600`, `700` (remove ambiguous `500` weights across labels/buttons). Arabic font `Thmanyah` + Latin `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Vend Sans", sans-serif`, generous `leading-[1.47]` on body text, `.num-tabular` on all currency/counters.

---

### B. Section `S04` POS & Checkout (`5.85 → 9.1`)
**Wireframe (Desktop RTL `>= 1024px`):**
```
+---------------------------------------------------+-------------------------------+
| [Shift Pill: مفتوحة 5,000 دج | إيداع/سحب | إقفال]  | السلة [معلقة 1][معلقة 2][+حفظ] |
| [🔍 بحث / مسح الباركود (F4)]   [+ منتج سريع]      | الزبون: [بحث/إضافة + هاتف]    |
| [الكل] [إلكترونيات] [خدمات ▾]  (قابل للإخفاء)     | [دفع: نقدا|بطاقة|بريدي|شيك|آجل] |
+---------------------------------------------------+-------------------------------+
|  [Card 1]  [Card 2]  [Card 3]  [Card 4]           | العناصر (إدخال رقم الكمية +/-[×])|
|   صورة + علامة السعر + تنبيه مخزون/نفاد            | المجموع HT · التخفيض · TVA ·  |
|   [سعر الجملة تلقائي إن وُجد]                     | الطابع الجبائي (إن كاش مفعّل) |
|                                                   | [إتمام البيع (F2) · 2,500 دج] |
+---------------------------------------------------+-------------------------------+
Mobile (< 1024px): Sticky Bottom Frosted Pill Bar: [فتح السلة (3) · 2,500 دج -> تأكيد]
```
- **API Endpoints (`server/src/routes/shifts.js` + `invoices.js`):**
  - `GET /api/shifts/current` · `POST /api/shifts/open { opening_float, notes }` · `POST /api/shifts/:id/movement { type: 'in'|'out', amount, reason }` · `POST /api/shifts/:id/close { counted_cash, notes }`
  - `POST /api/invoices`: supports `payment_method: 'cash'|'card'|'baridimob'|'cheque'|'credit'`, `credit_amount`, `paid_amount`, optional `shift_id`, applies `app_settings.maxDiscountPercent`, `taxRegime` (`real` vs `ifu`), optional Cash `timbre_fiscal`, auto-selects price tier (`retail` / `half_wholesale` / `wholesale` with override), adds customer loyalty points & checks below-cost loss warning flag!
- **Fields & Shortcuts:**
  - Keyboard: `F2` -> Open Checkout · `F4` -> Focus Barcode Input · `F8` -> Park Current Cart (`localStorage` up to 5 parked carts) · `Esc` -> Close active modal.
  - **Quick-Add Missing Product Modal in POS:** Triggered when barcode scan returns zero match (`هل تريد إنشاء منتج جديد بالباركود "XXXXX" الآن؟`) -> minimal Name, Buy Price, Sell Price, Qty -> saves & adds to cart immediately!

---

### C. Section `S06` Customers, Credit ("الكارني"), B2B & Loyalty (`2.40 → 9.1`)
- **Route & Screen:** `/customers` (`client/src/pages/Customers.jsx`) + `CustomerFormModal.jsx` + `CustomerDrawer.jsx`.
- **Fields (`customers` table + UI):**
  - `name*` (text), `phone` (tel), `email` (email), `wilaya` (text), `commune` (text), `address` (textarea), `price_tier` (`retail` | `half_wholesale` | `wholesale`, default `retail`), `rc`, `nif`, `nis`, `ai` (B2B fiscal), `credit_limit` (`>=0`, `0` = unlimited), `discount_percent` (`0-100`, automatic customer discount), `loyalty_points` (computed/stored integer), `notes`.
- **API Endpoints (`server/src/routes/customers.js`):**
  - `GET /api/customers?search=&hasDebt=1` (returns computed `total_spent`, `invoice_count`, `balance_due`)
  - `GET /api/customers/:id` (profile + recent invoices + `customer_payments` ledger + loyalty summary)
  - `POST /api/customers`, `PUT /api/customers/:id`, `DELETE /api/customers/:id` (blocks delete if linked debt != 0 unless forced/settled)
  - `POST /api/customers/:id/payments { amount, payment_method, note }` (inserts payment reducing balance_due)
  - `POST /api/customers/:id/redeem-points { points }` -> converts loyalty points cleanly to discount voucher/credit!
  - `GET /api/print/pdf/customer/:id` -> Printable Arabic/French **كشف حساب زبون (Customer Account Statement PDF)**.

---

### D. Section `S05` Inventory, Stock Movements, Suppliers & CSV (`5.60 → 8.9`)
- **Screens:** Expanded `/products` (`StockAdjustModal.jsx`, `StockLedgerDrawer.jsx`, `ImportCsvModal.jsx`, `BarcodePrintModal.jsx`) + `/suppliers` (`Suppliers.jsx`, `PurchaseOrderModal.jsx`, `SupplierDrawer.jsx`).
- **New Product Fields (`products`):** `sku` (text), `unit` (`قطعة`/`علبة`/`كغ`/`غ`/`لتر`/`متر`, default `قطعة`), `half_wholesale_price` (`>=0`), `wholesale_price` (`>=0`), `wholesale_min_qty` (int `>=2`, default `10`).
- **Loss-Margin Guard:** UI highlights warning pill + requires explicit confirmation if `sell_price < buy_price` or after discount `net_unit_price < buy_price` (`Q10`).
- **Expiry Countdown Banner:** Top Products filter tab `[قريبة الانتهاء <= 30 يوم]` + warning counter card (`Q10`).
- **APIs (`routes/products.js` & `routes/suppliers.js`):**
  - `POST /api/products/:id/adjust { delta, target_qty, reason: 'purchase'|'audit'|'damage'|'loss'|'return'|'manual', note, new_buy_price? }` -> transactional update + `stock_movements` log.
  - `GET /api/products/:id/movements` & `GET /api/products/movements?from=&to=&reason=`
  - `GET /api/products/export.csv` (UTF-8 `\uFEFF` BOM) · `POST /api/products/import` (JSON parsed from CSV with preview + upsert by barcode/SKU)
  - `POST /api/print/pdf/labels` -> PDFKit barcode sticker generator (`58×30mm` thermal roll or `A4` 24-label grid)
  - `GET/POST/PUT /api/suppliers`, `POST /api/suppliers/:id/pay`, `GET/POST /api/purchases` (`supplier_id, items[{product_id, qty, unit_buy_price}], paid_amount, invoice_ref, notes` -> increments stock, updates `buy_price` if chosen, creates supplier payable balance & logs `stock_movements`).

---

### E. Section `S07` Invoices, Returns (`Avoir`), Expenses, COD & Accountant Panel (`5.35 → 9.0`)
- **Screens:** Upgraded `/reports` with segmented tabs: `[الفواتير والمبيعات | المرتجعات | متابعة التوصيل COD | المصاريف | الملخص المحاسبي الشهري]`.
- **Returns / Credit Notes (`POST /api/invoices/:id/return`):**
  - Accepts `items: [{ invoice_item_id, product_id, quantity }]`, `reason`, `refund_method` (`cash`|`customer_credit`|`card`), `restock: boolean` (default `true`).
  - Validates returned qty `<= original_qty - already_returned_qty`.
  - Creates negative `invoices` row (`doc_type = 'return'`, `parent_invoice_id = orig.id`, `invoice_number = RET-YYYYMMDD-XXXX`), restores stock (`stock_movements` reason `'return'`), adjusts cash shift / customer debt!
- **COD Logistics Tracker (`PATCH /api/invoices/:id/delivery`):**
  - `delivery_status`: `'pending'` | `'shipped'` | `'delivered'` | `'returned_rto'` | `'settled'`, `cod_settled_at`, filter by courier (`Yalidine`, `ZR Express`, etc.), compute pending courier receivables vs collected!
- **Daily Expenses (`GET/POST/DELETE /api/expenses`):** `title`, `category` (`كراء`/`كهرباء وماء`/`نقل`/`مستلزمات`/`أجور`/`أخرى`), `amount`, `payment_method`, `expense_date`, `note`. Deducts cleanly from **Net Operating Profit**!
- **Accountant Monthly Panel & Export:** Shows `Total HT`, `Total TVA (19%/9%)`, `Cash Timbre Fiscal Collected`, `Total Discounts`, `COGS`, `Total Expenses`, `True Net Profit`, plus `[تصدير Excel CSV للمحاسب]`.

---

### F. Section `S08` Bilingual Print Engine (`7.55 → 9.2`)
- `PRINTS_DIR` unified to `path.join(db.DATA_DIR, 'prints')`.
- `documentBuilder.js` reads `app_settings` (`currency`, `taxRegime`, `timbreEnabled`, `invoiceLang`).
- **Document Types (`PrintInvoiceModal.jsx` + `pdfEngine.js`):**
  1. `Ticket 58mm / 80mm` (Thermal clean, `AR` or `FR` labels, store header + receipt footer).
  2. `Facture Officielle / Bon de Livraison (A4)` (`AR` / `FR` / Bilingual AR+FR): Legal Form (`SARL/EURL/Ets`), Capital Social, `RC/NIF/NIS/AI`, Buyer `NIF/RC/NIS/Address`, Table (`Désignation / الصنف | Qté | P.U HT | Total HT`), Summary (`Total HT`, `Remise`, `TVA 19%/9%` or *"Exonéré TVA - Régime IFU"*, `Total TTC`, `Timbre Fiscal (espèces)` if cash, **Montant arrêté en lettres / المبلغ بالحروف** via helper utility!).
  3. `Barcode Sticker Labels PDF` + `Customer Statement PDF` + multi-method `Z-Report`.

---

### G. Section `S02`, `S03`, `S09`, `S10` (Shell, BI, Settings, Electron)
- **`S02` Shell:** Global `Ctrl+K` Command Palette (`CommandPaletteModal`), Notifications Bell (Low stock, Expiring `<30d`, Overdue credit, Failed prints), Live `/api/health` 30s heartbeat check, unified `/settings` horizontal frosted pill tabs (no nested duplicate sidebar!), Live Language Switcher (`AR` RTL / `FR` LTR / `EN` LTR updating `document.dir` dynamically!).
- **`S03` Dashboard:** Period-over-period % badges, Net Profit after Expenses, COD pending summary, Tax/Timbre summary, `maxBarSize={44}`, fixed local timezone bucketing, localized `غير مصنف`, honors `lowStockThreshold` & `lowStockAlerts`.
- **`S09` Settings:** Consolidated tabs (`General`, `Appearance`, `Store`, `Tax & Accounting`, `Printer`, `Backup & System`); complete backup (`.json` all tables + `.sqlite` binary download `GET /api/settings/sqlite-backup`); unsaved changes warning guard; auto-backup settings.
- **`S10` Electron (`electron/main.js` + `electron/preload.js`):**
  - **System Tray (`Tray`)**: Close-to-tray preference keeps HTTP `:5050` server running for Wi-Fi phones/tablets with context menu (`فتح النافذة`, `شاشة الزبون`, `نسخ احتياطي الآن`, `إغلاق نهائي`).
  - **Secondary Customer Display (`customerDisplayWindow`):** Uses `screen.getAllDisplays()` to open `/customer-display` cleanly on external monitor (with `display-removed` safety cleanup & single-screen test preview toggle), receiving live cart state updates via `window.electronApp.sendCustomerDisplay(payload)` IPC -> second `BrowserWindow` `webContents.send('customer-display:update', payload)`!
  - **Rotating SQLite Auto-Backup:** `VACUUM INTO` clean snapshot on schedule / exit into `path.join(DATA_DIR, 'backups')` keeping last `7` files.

---

## 3. SQLite Data Plan (`server/src/db.js` Migrations)
*Guaranteed 100% non-destructive additive `PRAGMA table_info` + `CREATE TABLE IF NOT EXISTS` migrations; automatic pre-migration snapshot created inside `data/backups/pre-upgrade-*.sqlite` before running.*

1. **`products` additions:** `sku TEXT DEFAULT ''`, `unit TEXT DEFAULT 'قطعة'`, `half_wholesale_price REAL DEFAULT 0`, `wholesale_price REAL DEFAULT 0`, `wholesale_min_qty INTEGER DEFAULT 10`, `updated_at TEXT`.
2. **`customers` additions:** `email TEXT DEFAULT ''`, `wilaya TEXT DEFAULT ''`, `commune TEXT DEFAULT ''`, `address TEXT DEFAULT ''`, `rc TEXT DEFAULT ''`, `nif TEXT DEFAULT ''`, `nis TEXT DEFAULT ''`, `ai TEXT DEFAULT ''`, `price_tier TEXT DEFAULT 'retail'`, `discount_percent REAL DEFAULT 0`, `credit_limit REAL DEFAULT 0`, `loyalty_points INTEGER DEFAULT 0`, `notes TEXT DEFAULT ''`, `updated_at TEXT`.
3. **`invoices` additions:** `parent_invoice_id TEXT`, `doc_type TEXT NOT NULL DEFAULT 'sale'`, `shift_id TEXT`, `paid_amount REAL`, `credit_amount REAL NOT NULL DEFAULT 0`, `timbre_amount REAL NOT NULL DEFAULT 0`, `delivery_status TEXT DEFAULT 'none'`, `cod_settled_at TEXT`, `notes TEXT DEFAULT ''`.
4. **`invoice_items` additions:** `product_name TEXT DEFAULT ''`, `unit_barcode TEXT DEFAULT ''` (backfilled via `UPDATE invoice_items SET product_name = COALESCE((SELECT name FROM products WHERE products.id = invoice_items.product_id), 'عنصر محذوف') WHERE product_name = ''`).
5. **`store_profile` additions:** `legal_form TEXT DEFAULT ''`, `capital_social TEXT DEFAULT ''`.
6. **New tables:**
   - `pos_shifts (id, opening_float, closing_expected, closing_counted, variance, status, opened_at, closed_at, notes)`
   - `cash_movements (id, shift_id, type, amount, reason, created_at)`
   - `customer_payments (id, customer_id, invoice_id, amount, payment_method, note, created_at)`
   - `stock_movements (id, product_id, delta, prev_qty, new_qty, reason, ref_id, note, created_at)`
   - `suppliers (id, name, phone, email, address, rc, nif, nis, notes, created_at, updated_at)`
   - `purchases (id, purchase_number, supplier_id, total_amount, paid_amount, invoice_ref, note, created_at)`
   - `purchase_items (id, purchase_id, product_id, product_name, quantity, unit_buy_price)`
   - `expenses (id, title, category, amount, payment_method, expense_date, note, created_at)`
   - `audit_logs (id, action, entity_type, entity_id, details_json, created_at)` *(lightweight operational history)*
7. **Rollback plan:** Every schema addition is additive columns + new tables; automated pre-upgrade `.sqlite` snapshot lets user restore exact previous state instantaneously.

---

## 4. Expanded Settings Catalog (`app_settings` + `store_profile`)
| Key | Labels (`AR` / `FR` / `EN`) | Type / Default | Scope / Who | Effect | UI Location |
|---|---|---|---|---|---|
| `palette` | لوحة الألوان / Palette | `'apple'\|'royal'\|'emerald'\|'petrol'` (`'apple'`) | Global (Admin) | Switches CSS palette | `AppearanceTab` |
| `language` | اللغة / Langue / Language | `'ar'\|'fr'\|'en'` (`'ar'`) | Device/Global | Live switches RTL/LTR locale | `GeneralTab` + Header |
| `taxRegime` | النظام الجبائي / Régime fiscal | `'reel'\|'ifu'` (`'reel'`) | Global | `ifu` hides TVA (0%) | `GeneralTab` (Fiscal card) |
| `enableTimbreFiscal` | الطابع الجبائي للكاش / Droit de timbre | `bool` (`false`) | Global | Applies cash slice bareme on formal cash invoices | `GeneralTab` (Fiscal card) |
| `invoiceDocLang` | لغة الوثائق المطبوعة | `'ar'\|'fr'\|'bilingual'` (`'ar'`) | Global | Controls PDFKit & receipt captions | `PrinterTab` / `StoreTab` |
| `allowNegativeStock` | السماح بالبيع بالسالب | `bool` (`false`) | Global | Permits or blocks 0-stock add-to-cart | `GeneralTab` (POS card) |
| `requireOpenShift` | إلزام فتح وردية صندوق | `bool` (`false`) | Global | Enforces open `pos_shift` before sale | `GeneralTab` (POS card) |
| `showQuickServicesBar` | شريط الخدمات السريعة في POS | `bool` (`true`) | Global | Shows/hides shortcut pills in POS | `GeneralTab` (POS card) |
| `enableCustomerCredit` | تفعيل البيع بالآجل (الكارني) | `bool` (`true`) | Global | Enables `credit` payment & debt ledger | `GeneralTab` / `Customers` |
| `loyaltyPointsPerDzd` | نقطة ولاء لكل (دج) | `number` (`100`) | Global | Earn 1 point per X DZD (`0`=off) | `GeneralTab` |
| `expiryWarningDays` | تنبيه قبل انتهاء الصلاحية | `int` (`30`) | Global | Triggers Dashboard/Bell/Product warnings | `GeneralTab` |
| `closeToTray` | الإبقاء في شريط المهام | `bool` (`true`) | Desktop | Minimizes Electron to tray keeping `:5050` live | `AdvancedTab` |
| `enableCustomerDisplay` | تفعيل شاشة الزبون الثانوية | `bool` (`true`) | Desktop | Opens secondary monitor POS display | `AdvancedTab` |
| `autoBackupCount` | عدد النسخ الآلية المحفوظة | `int` (`7`) | Desktop | Rotating `.sqlite` backups (`0`=off) | `AdvancedTab` |

*(Plus all 29 existing settings retained seamlessly!)*

---

## 5. Acceptance Tests (`Given / When / Then`)
1. **Multi-Payment & Cash Shift Reconciliation (`R1`):** *Given* an open shift with `5,000 DZD` float, *When* a cashier records `1,000 DZD` Cash Out expense, sells `3,000 DZD` Cash and `2,000 DZD` BaridiMob, *Then* Z-Report and Close Shift calculate `7,000 DZD` expected cash in drawer and `2,000 DZD` BaridiMob separately.
2. **Customer Credit & Historical Snapshot (`R1`):** *Given* customer "أحمد" buys product "Mouse" on Credit (`1,500 DZD`), and "Mouse" is later deleted, *When* viewing Customer Statement or Invoice History, *Then* customer balance shows `1,500 DZD` debt, invoice line still reads `"Mouse"` (never `"عنصر محذوف"`), and recording `1,000 DZD` payment reduces balance to `500 DZD`.
3. **Returns & Restock (`R1`):** *Given* an invoice with 5 units of item A (`stock = 10`), *When* returning 2 units with `restock = true`, *Then* stock increases to `12`, a `stock_movements` entry (`+2, return`) is created, and negative return invoice reduces period revenue & profit.
4. **Apple UI & Responsive Mobile Cart (`R2`):** *Given* default `apple` palette, *When* opening `/` or `/pos` at `1280×800` and `390×844`, *Then* cards use `#ffffff` on `#f5f5f7` with `1px` hairlines (`box-shadow: none`), primary actions use `rounded-full` `#0066cc`, `/settings` shows a single unified nav strip, and mobile `/pos` shows a sticky frosted bottom cart bar with zero horizontal overflow (`overflowX: false`).
5. **Electron Tray & Customer Display (`R2`):** *Given* Electron running on `:5050`, *When* closing window with `closeToTray = true`, *Then* `/api/health` remains `200 OK` for LAN phones; *When* a second monitor exists and items are added in POS, external monitor renders live cart & total.
6. **Supplier Purchase & CSV & B2B Print (`R3`):** *Given* a supplier Purchase Receive of 10 units at `800 DZD` + `CSV` export, *Then* stock increments `+10`, supplier payable updates, Excel opens exported CSV with Arabic readable columns, and A4 `Facture B2B` PDF shows `HT`, `TVA`, `TTC`, optional `Timbre Fiscal`, buyer `NIF/RC`, and total in words.

---

## 6. Risks & Open Assumptions
- **Algerian Tax Compliance Disclaimer:** Rates (`TVA 19%/9%`, `IFU`, `Droit de timbre` slices `1 / 1.5 / 2 DA per 100 DA`) reflect retrieved web rules as of 2026-12-16 and **must be verified with a certified Algerian accountant against current Finance Law before fiscal filing**.
- **Customer Display Single-Monitor Environments:** On laptops without a second screen, Customer Display stays gracefully disabled unless manually launched via `"Preview Customer Display Window"`.
- **Single-Admin Model (`Q4`):** Because RBAC was intentionally omitted per user choice, all logged-in terminals have full privileges; if hired cashiers later join, multi-user roles can be layered cleanly on existing `users.role`.

---

## 7. Before vs After Scorecard Projection
| Section | Baseline | Post-Expansion Target | Major Drivers |
|---|---|---|---|
| `S06` Customers & CRM | `2.40` | **`9.1`** | Dedicated CRUD, B2B `NIF/RC`, Credit Ledger (`كارني`), Loyalty, PDF Statement |
| `S01` Auth & Access | `4.85` | **`7.5` (Scoped)** | Clean Apple auth UI + PIN polish (team RBAC intentionally cut per `Q4`) |
| `S07` Invoices, Returns, COD & Expenses | `5.35` | **`9.0`** | Returns (`Avoir`), CSV export, Detail drawer, COD tracking, Expenses, Accountant panel |
| `S05` Inventory & Suppliers | `5.60` | **`8.9`** | `stock_movements`, Suppliers & POs, CSV BOM, Labels, Wholesale tiers, Expiry/Loss alerts |
| `S04` POS & Shifts | `5.85` | **`9.1`** | 4 Payments + Credit, Shifts (`pos_shifts`), Hold Carts, Quick-add missing product, Mobile sticky bar |
| `S03` Dashboard & BI | `6.35` | **`8.8`** | Period deltas, Expenses/Tax/COD KPIs, consistent `lowStockThreshold` & TZ fix |
| `S10` Electron Shell & Ops | `6.50` | **`9.1`** | System Tray LAN continuity, Rotating SQLite backups, Multi-display Customer View |
| `S02` Shell, Apple UI & i18n | `6.70` | **`9.2`** | Full `Apple-design-analysis` architecture, `Ctrl+K`, Bell, `/api/health`, `AR/FR/EN` live switcher |
| `S09` Settings & Admin | `6.95` | **`9.1`** | Complete backup/restore, `IFU/Timbre` rules, unified nav, unsaved guard |
| `S08` Print Engine & Docs | `7.55` | **`9.2`** | `PRINTS_DIR` safe path, Bilingual AR/FR B2B `Facture`, Total in words, Barcode sticker PDF |
| **Overall Product Mean** | **`5.77`** | **`8.9 / 10`** (**9.06** on in-scope expanded sections) | |
