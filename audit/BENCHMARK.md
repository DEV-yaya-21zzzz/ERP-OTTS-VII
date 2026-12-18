# Benchmark: ERP-OTTS vs World-Class & Regional Leaders
**Date accessed:** 2026-12-16 · **Status:** Read-only audit phase · **Target scale:** Single-store / SMB Algerian retail, services, electronics, and COD e-commerce (desktop Electron + Wi-Fi LAN terminals).

## Reference Set
- **Ref A — Odoo POS & Inventory** (`odoo.com`, official documentation, retrieved 2026-12-16, confidence: `high`)
- **Ref B — Square POS** (`squareup.com`, official features & hardware/directory docs, retrieved 2026-12-16, confidence: `high`)
- **Ref C — Zoho Inventory & Zoho Books** (`zoho.com`, official help/documentation, retrieved 2026-12-16, confidence: `high`)
- **Ref D — ERPNext** (`frappe.io` / ERPNext ecosystem guides, retrieved 2026-12-16, confidence: `high` for core POS/SLE patterns, `medium` on third-party guides)
- **Ref E — Salla & Zid (MENA Commerce)** (`salla.sa` / `salla.dev` / `zid.sa`, official docs & help center, retrieved 2026-12-16, confidence: `high`)
- **Ref Design — Apple Design Language (`Apple-design-analysis` spec provided by user):** Action Blue (`#0066cc` light / `#2997ff` dark), pure/parchment/dark surface alternation (`#ffffff` / `#f5f5f7` / `#272729`), zero decorative shadows/gradients (shadow only on product showcase imagery), `1px` hairline borders (`#e0e0e0`), pill primary CTAs (`rounded-full`) + `8px` utility controls, frosted sticky headers/bars (`backdrop-filter`), generous whitespace & negative display letter-spacing (adapted cleanly for Arabic RTL readability).

> **Note on URLs:** All web search URLs retrieved on 2026-12-16 came through Vertex Grounding API redirects and resolve to official domains listed below; legal/tax items below are flagged **`verify with an accountant or official source.`**

---

## Local Market & Algerian Compliance Pass (`verify with an accountant or official source.`)
| Requirement / Norm | Regulatory / Market Context | ERP-OTTS Today | Gap | Source / Date |
|---|---|---|---|---|
| **Seller Fiscal IDs (`RC`, `NIF`, `NIS`, `AI`)** | Mandatory/enforced by DGI under *Décret exécutif n° 05-468* & *Loi 04-02* for B2B deductions and seller legal identity (`NIF` 15 digits, `RC`, `NIS`, `AI`, legal form, capital social). *(verify with an accountant or official source.)* | `StoreTab` stores `rc`, `taxId` (NIF), `nis`, `ai`, `wilaya`, `commune`; missing `legalForm` (SARL/EURL/Ets) & `capitalSocial`. | **MED** | almawarid.app / sentribooks.com (2026-12-16, medium-high) |
| **Buyer B2B Fiscal IDs (`NIF`, `RC`, `NIS`, `Address`)** | Required on B2B invoices so professional buyers can legally deduct TVA. *(verify with an accountant or official source.)* | `customers` table only has `id`, `name`, `phone` — NO `address`, `wilaya`, `rc`, `nif`, `nis`, `ai`. | **HIGH** | facturedz.com / artec-int.com (2026-12-16, high) |
| **HT / TVA (19% & 9%) / TTC & IFU Regime** | Standard rate `19%`, reduced `9%`; IFU-regime taxpayers **must NOT charge or display TVA**; invoices show `Total HT`, `TVA`, `Total TTC`, and **Montant en lettres** (total in words). *(verify with an accountant or official source.)* | Has `taxRate` (`0/9/19%`), `taxAmount`; **missing** clear `HT / TTC` breakdown labels, **IFU mode**, and **Total in words (المبلغ بالحروف)**. | **HIGH** | sentribooks.com / suitefacture.com / dz-os.com (2026-12-16, high) |
| **Timbre Fiscal (Stamp Duty on Cash)** | Applies strictly to **cash settlements**, not checks/transfers/cards. *(verify with an accountant or official source.)* | Zero `timbre_fiscal` field or cash-threshold stamp toggle anywhere. | **MED** | facturedz.com (2026-12-16, medium) |
| **Uninterrupted Sequential Invoice Numbers & Immutable Snapshot** | Chronological sequence without gaps/alteration. *(verify with an accountant or official source.)* | Sequential `INV-YYYYMMDD-0001`, **but** deleting a product breaks past `invoice_items.product_name` snapshot! | **HIGH** | sentribooks.com (2026-12-16) + DB inspection |
| **Local Payment & COD Couriers** | Cash, CIB/Edahabia cards, BaridiMob, Cheque, COD via Yalidine / ZR Express / Maystro with COD tracking & return-to-origin (RTO) reconciliation. | Checkout supports delivery metadata text, but **cash-only UI lock (`POS.jsx:121`)** and zero courier parcel status (`Pending/Delivered/Returned`) or COD settlement ledger! | **HIGH** | salla.sa / zid.sa (2026-12-16, high) |
| **Bilingual AR / FR Commercial Printout** | Algerian B2B accounting/tax inspectors commonly expect Arabic and/or French terms (`Facture`, `Bon de livraison`, `HT`, `TVA`, `TTC`). | HTML receipt is Arabic; **PDFKit printouts mix English headings (`Item`, `Goods total`) with Arabic store/items**. | **MED** | `pdfEngine.js` inspection + local domain norms |

---

## S01 Auth, Users & Access Control
| Capability | Ref A (Odoo) | Ref B (Square) | Ref C (Zoho) | Ref D (ERPNext) | Ref E (Salla/Zid) | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| Multi-user accounts (Cashier/Manager/Accountant) | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ (1 setup user only) | 5/5 Table stake | **HIGH** | odoo.com / zoho.com / docs.erpnext (2026-12-16, high) |
| Role-based access matrix (hide cost/profit/settings/delete) | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ partial (`requireRole('admin')` on a few endpoints) | 5/5 Table stake | **HIGH** | squareup.com / zoho.com (2026-12-16, high) |
| Fast cashier PIN switch / lock screen | ✔ | ✔ | – | ✔ | – | ⚠ login PIN exists, no mid-shift quick switch | 3/5 Diff | **MED** | squareup.com (2026-12-16, high) |
| Activity & login audit log | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | 5/5 Table stake | **HIGH** | zoho.com / odoo.com (2026-12-16, high) |

**Patterns worth adopting:**
- Granular roles (`admin`, `manager`, `cashier`) controlling sensitive actions: issuing discounts above threshold, refunds/voids, viewing cost prices & profit margins, editing products, and accessing Settings/Backups.
- Quick cashier lock/switch screen via PIN right from topbar or POS header without closing the active terminal window.
- Immutable security & operational audit log tracking logins, role changes, product deletions, price edits, stock adjustments, and refunds.

---

## S02 Shell, Themes, Navigation & Localization
| Capability | Ref A | Ref B | Ref C | Ref D | Ref E | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| Single clean navigation hierarchy (no double sidebar) | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ nested double menu on Settings | 5/5 Table stake | **MED** | Live screenshot inspection (2026-12-16) |
| Global search / Command bar (`Ctrl+K`) | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ (`Sidebar` search just links to Products) | 4/5 Table stake | **MED** | odoo.com / erpnext (2026-12-16) |
| Multi-language switcher (`AR` / `FR` / `EN`) | ✔ | ✔ | ✔ | ✔ | ✔ (`AR`/`EN`) | ✘ (`en.json` unused, no `fr`) | 5/5 Table stake | **HIGH** | `i18n.js` vs odoo.com/salla.sa (2026-12-16) |
| Live backend/device health & notifications center | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ `navigator.onLine` only (false positive) | 4/5 Table stake | **MED** | `Layout.jsx:41` inspection (2026-12-16) |
| World-class cohesive UI system (Apple Clarity) | – | ✔ | ✔ | – | ✔ | ⚠ hybrid SaaS cards, mixed radii/shadows | Ref Design | **MED** | `Apple-design-analysis` spec |

---

## S03 Dashboard & Business Intelligence
| Capability | Ref A | Ref B | Ref C | Ref D | Ref E | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| Period comparison / growth delta (`+12% vs prev`) | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | 5/5 Table stake | **MED** | squareup.com / zoho.com (2026-12-16) |
| Custom date range + branch/cashier/payment filter | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ fixed 3 presets (`today`/`7d`/`month`) | 5/5 Table stake | **MED** | zoho.com (2026-12-16, high) |
| Inventory valuation & low-stock synced to global rule | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ ignores `lowStockThreshold` & `lowStockAlerts` | 5/5 Table stake | **HIGH** | `dashboardController.js:83` vs zoho.com |
| COD & Shipping performance KPIs (Delivered/RTO) | – | – | – | – | ✔ | ✘ | MENA Table stake | **MED** | salla.sa / zid.sa (2026-12-16, high) |

---

## S04 Point of Sale (POS) & Shifts
| Capability | Ref A | Ref B | Ref C | Ref D | Ref E | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| **Cashier Shifts** (Open Float, Cash In/Out, Close Count vs Expected) | ✔ | ✔ | – | ✔ | – | ⚠ Z-Report view only, no open/float/cash-drop/reconcile | 3/5 (5/5 in POS) | **HIGH** | odoo.com / docs.erpnext / squareup.com (2026-12-16, high) |
| **Multi-Payment Selector** (Cash / Card / BaridiMob / Cheque / Split) | ✔ | ✔ | ✔ | ✔ | ✔ | 🔴 **Broken UI lock (`cash` only)** | 5/5 Table stake | **HIGH** | squareup.com / odoo.com (`POS.jsx:121`) |
| **Hold / Park Carts** (multiple queued orders) | ✔ | ✔ | – | ✔ | – | ⚠ only permanent saved templates, no temp parked cart | 3/5 POS stake | **HIGH** | odoo.com (2026-12-16, high) |
| **POS Returns / Refunds / Exchanges** (full or partial + auto-restock) | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ zero refund workflow | 5/5 Table stake | **HIGH** | squareup.com / erpnext (2026-12-16, high) |
| **Keyboard Shortcuts** (`F2` pay, `F4` search, `Esc`) + Mobile sticky cart | ✔ | ✔ | ✔ | ✔ | – | ✘ only barcode wedge & `Cmd/Ctrl+B` sidebar | 4/5 Table stake | **MED** | odoo.com / `after-light-pos-360.png` |
| **Customer Credit / Partial Pay ("كارني")** | ✔ | ✔ | ✔ | ✔ | – | ✘ cash must be `>= grandTotal` | 4/5 Table stake | **HIGH** | zoho.com / squareup.com (2026-12-16) |

**Patterns worth adopting (Odoo POS + Square POS + ERPNext):**
- Explicit **Shift Lifecycle**: Start shift with opening float (`fond de caisse`), record cash drops/expenses (`Cash In / Cash Out`), accept Cash / CIB / BaridiMob / Cheque / Credit or Split payments, close shift comparing expected vs actual counted cash with variance log.
- **Hold / Recall Cart** tabs at top of POS cart panel for serving another customer cleanly without wiping items.
- **Mobile sticky bottom Checkout bar** (`3 items · 2,500.00 دج → فتح السلة`) so phones/tablets on Wi-Fi can check out in 1 tap.

---

## S05 Inventory, Stock Ledger & Purchasing
| Capability | Ref A | Ref B | Ref C | Ref D | Ref E | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| **Stock Movements / Ledger** (Audit history of +/- with reason) | ✔ | ✔ | ✔ | ✔ | – | ✘ (`decrement -1` or blind overwrite only) | 4/5 Table stake | **HIGH** | odoo.com / zoho.com / erpnext (2026-12-16, high) |
| **Suppliers & Purchase Orders / Receiving (فواتير الشراء)** | ✔ | ✔ (Plus) | ✔ | ✔ | – | ✘ zero suppliers/buying cycle | 4/5 Table stake | **HIGH** | zoho.com / erpnext (2026-12-16, high) |
| **Stock Adjustments & Physical Inventory Count** (damage/loss/audit) | ✔ | ✔ | ✔ | ✔ | – | ✘ | 4/5 Table stake | **HIGH** | odoo.com / zoho.com (2026-12-16, high) |
| **CSV / Excel Bulk Import & Export** | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | 5/5 Table stake | **HIGH** | zoho.com / squareup.com (2026-12-16, high) |
| **Product SKU, Unit (`UOM`), Wholesale price tier & Variants** | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ only name/barcode/category/single price | 5/5 Table stake | **MED** | squareup.com / zoho.com (2026-12-16) |
| **Barcode Label Sticker Printing** | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | 5/5 Table stake | **MED** | odoo.com / zoho.com (2026-12-16) |

---

## S06 Customers, B2B Fiscal Profiles & Credit Ledger
| Capability | Ref A | Ref B | Ref C | Ref D | Ref E | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| **Dedicated Customers Page (CRUD, Search, Profile)** | ✔ | ✔ | ✔ | ✔ | ✔ | 🔴 **Missing completely** | 5/5 Table stake | **HIGH** | squareup.com / zoho.com (2026-12-16, high) |
| **Customer Balance, Credit / Debt Ledger & Payments** | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | 5/5 Table stake | **HIGH** | zoho.com Customer Balances & Ageing (2026-12-16, high) |
| **B2B Customer Fiscal Info (`NIF`/`RC`/`NIS`/`Address`)** | ✔ | – | ✔ | ✔ | – | ✘ only `name` & `phone` in DB | 3/5 ERP stake | **HIGH** | zoho.com + Algerian DGI rules (2026-12-16) |
| **Purchase History & Invoice Statement per Customer** | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ (`invoices.customer_id` unused) | 5/5 Table stake | **HIGH** | squareup.com / zoho.com (2026-12-16, high) |

---

## S07 Invoices, Accounting Reports & COD Logistics
| Capability | Ref A | Ref B | Ref C | Ref D | Ref E | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| **Returns / Credit Notes (`Avoir` / مرتجع)** linked to invoice | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | 5/5 Table stake | **HIGH** | erpnext / squareup.com / zid.sa (2026-12-16, high) |
| **CSV / Excel Export & Custom Date Ranges + Filters** | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | 5/5 Table stake | **HIGH** | zoho.com (2026-12-16, high) |
| **TVA Collected, Discount, Net Profit, Cost Breakdown** | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ TVA/delivery omitted from Reports totals | 5/5 Table stake | **MED** | `invoiceController.js:314` vs zoho.com |
| **COD Order Lifecycle (`New -> Shipped -> Delivered -> Settled/RTO`)** | – | – | – | – | ✔ | ✘ shipping fields write-only, no status or COD balance | MENA Table stake | **MED** | salla.sa / zid.sa (2026-12-16, high) |
| **Expenses / Petty Cash Tracking** | ✔ | – | ✔ | ✔ | – | ✘ zero expense recording | 3/5 ERP stake | **MED** | odoo.com / zoho.com (2026-12-16) |

---

## S08 Print Engine & Documents
| Capability | Ref A | Ref B | Ref C | Ref D | Ref E | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| Standalone Browser-free Printing (PDF + GDI + ESC/POS) | ✔ (IoT) | ✔ | ⚠ PDF | ✔ | ⚠ PDF | ✅ Strong (`PDFKit` + `winprint.ps1` + `ESC/POS`) | Advantage | **LOW** | `server/src/print/*` inspection |
| **Consistent Language (Arabic/Bilingual AR+FR)** across Thermal & A4 PDF | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ PDFKit uses English labels (`Item`, `Grand Total`) | 5/5 Table stake | **MED** | `pdfEngine.js` inspection |
| **DGI Invoice Variants (`Facture` vs `Bon de Livraison` vs `Ticket` + HT/TVA/TTC + Total in words + Timbre)** | ✔ | – | ✔ | ✔ | – | ⚠ only generic receipt/order | Local Table stake | **HIGH** | suitefacture.com / facturedz.com (2026-12-16) |
| **Barcode Sticker Printing** | ✔ | ✔ | ✔ | ✔ | – | ✘ | 4/5 Table stake | **MED** | zoho.com / squareup.com (2026-12-16) |

---

## S09 Settings & Administration
| Capability | Ref A | Ref B | Ref C | Ref D | Ref E | Ours | Freq | Gap | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| Centralized Settings Registry + Validation | ✔ | ✔ | ✔ | ✔ | ✔ | ✅ Good (`app_settings` + `store_profile` in SQLite) | 5/5 | **LOW** | `settingsController.js` inspection |
| **Users, Roles & Permissions Settings Tab** | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ completely absent | 5/5 Table stake | **HIGH** | zoho.com / odoo.com / squareup.com (2026-12-16, high) |
| **Complete Backup (incl. customers, bundles, templates, users opt.) + Scheduled Auto-Backup** | ✔ | – | ✔ | ✔ | – | ⚠ omits `customers`, `templates`, `store`, `bundles`, `print_settings` | 3/5 ERP stake | **HIGH** | `AdvancedTab.jsx:135` audit |
| **Tax Regimes (`IFU 0%` vs `Réel 19%/9%`), Timbre Fiscal Rule, Default Receipt/Language Rules** | ✔ | ✔ | ✔ | ✔ | ✔ | ⚠ single flat `taxRate` only | Local Table stake | **MED** | sentribooks.com / dz-os.com (2026-12-16) |

---

## S10 Electron Desktop Shell & Operations
| Capability | Ref Design / Desktop Norms | Ours | Gap | Evidence |
|---|---|---|---|---|
| **Packaged `userData` Safe Storage Across All Modules** | Mandatory (`Electron` best practice) | ⚠ `db.js` handles `userData`, **`queue.js:13` `PRINTS_DIR` still hardcodes relative `data/prints`** | **HIGH** | `server/src/print/queue.js:13` |
| **System Tray Mode (Keep LAN server alive when closing window) & Native Menu Shortcuts** | Desktop POS standard | ✘ Closing window quits Express immediately, cutting off Wi-Fi phones! | **MED** | `electron/main.js:131-148` |
| **Auto-Backup on Exit / Scheduled Snapshot** | Local DB resilience | ✘ Manual JSON export only | **MED** | Desktop ERP practice |
| **Apple UI Design Architecture (`Apple-design-analysis`)** | Target requested by user (`Action Blue #0066cc`, `Canvas #ffffff` / `Parchment #f5f5f7` / `Tile Dark #272729`, Hairline borders `1px #e0e0e0`, Pill CTAs `rounded-full` + `scale(0.95)` press, zero card shadows/gradients, frosted sticky toolbars `backdrop-blur`, generous airy whitespace, typography ladder `300/400/600/700`) | ⚠ Current UI has 3 palettes & mixed radii/shadows, neon leftovers on Auth (`favicon.png`/`Sparkles`), double sidebar on Settings, and dense borders/fills instead of Apple's gallery breathing room | **HIGH** (Requested core goal) | User-supplied `Apple-design-analysis` spec + live screenshots |
