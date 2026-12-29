# Board Brief: ERP-OTTS-VII (Commercial Launch Readiness — Algeria, Dec 2026)

You are evaluating the commercial launch of **ERP-OTTS-VII (v1.0.1)** — an offline-first Windows desktop ERP & POS system built by **OTTS Groupe** for Algerian retail, wholesale, and COD e-commerce merchants.

## Verified Facts (from Repo Audit @ `main` `ba284bf`, 2026-12-29)
- **Product:** Electron 42 + React 19 + Vite 8 + Express + SQLite (`better-sqlite3`, 28 `CREATE TABLE` definitions in `server/src/db.js`). 100% offline-first with local Wi-Fi LAN access for mobile/tablet terminals.
- **What is DONE and working in `v1.0.1`:**
  - `ERP-OTTS-Setup-1.0.1.exe` (`112.9 MB`) builds cleanly on GitHub Actions (`windows-latest`), tagged releases `v1.0.0` & `v1.0.1`.
  - `oxlint`: 0 errors / 0 warnings (73 files). Backend tests: `10/10` passed (`customInvoicesAndTemplates.test.js`, `inventoryAndProducts.test.js`).
  - Modules built: POS (barcode scan, 5 methods: Cash/Card/BaridiMob/Cheque/Credit "كارني", Cash Shifts + Z-Report, Hold/Park carts, F2/F4/F8, mobile sticky cart bar, Customer Display window), Products & Inventory (5 branches, SKU/UOM/Wholesale tiers, stock movements ledger, CSV/Excel import/export, Code128 barcode sticker PDF), Customers & Credit CRM (NIF/RC/NIS/AI, debt ledger, loyalty), Suppliers & POs, 25+ Invoice Templates & Custom Documents (Devis/Wholesale/Customer), PDFKit Arabic shaping (`Rubik` + `Archivo` offline variable TTFs), Returns (`Avoir`), COD Parcel Tracking, Expenses & Monthly Accountant Panel (`HT/TVA 19%/9%/IFU/Timbre Fiscal`), System Tray + `VACUUM INTO` auto-backup, AR/FR/EN switcher, `Ctrl+K` Command Palette, OTTS Groupe brand identity (Option 03 logo).
- **What is NOT DONE / Risks in `v1.0.1`:**
  - **No license/activation/HWID/anti-piracy protection** — anyone with the `113 MB` `.exe` can copy it to unlimited shops via USB!
  - **No Windows code signing** — SmartScreen warning hurts trust with non-technical merchants (Certum OV starts at ~$99/year via reseller, but Microsoft no longer grants instant SmartScreen bypass even for EV).
  - **No auto-updater** (`electron-updater`).
  - **Single-admin login only** — no multi-cashier accounts/RBAC or per-cashier audit attribution (`DECISIONS.md` Q4 cut multi-user RBAC).
  - **Unmerged branches** — `feat/customer-supplier-profiles` (FIFO ledger + `client_history` audit) and `chore/ai-slop-cleanup` exist on GitHub but are **NOT merged** into `v1.0.1` `main`!
  - **Zero real-hardware QA** on actual Windows PC + `80mm` thermal printer (`winprint.ps1`) + USB barcode scanner + real `.xlsx` file.
  - **CI gap:** `build-windows-setup.yml` runs `oxlint` and `vite build` but skips `node --test server/test/*.test.js`.
  - **Immutability / Fiscal Compliance gap (Jan 1, 2027):** Algeria Finance Law 2026 (Law 25-17, Art. 51 bis CTCA) requires TVA-taxable merchants using POS software for non-invoiced sales to obtain a publisher attestation (`تعهّد مُعدّ البرنامج`) proving data immutability, protection, retention (6–10 years), and archiving starting Jan 1, 2027 (draft LF 2027 proposes 500,000 DA penalty; decrees pending). `ERP-OTTS-VII` lacks invoice cryptographic sealing / strict non-deletability / multi-user ID / publisher attestation!

## Proposed Commercial Offer (Hypothesis to Stress-Test)
- **Core licence:** **24,000 DZD one-time** per main PC (+ LAN mobile/tablet access, 6 months WhatsApp/AnyDesk support).
- **Planned ladder:** Basic 19,000 DZD | Pro 24,000 DZD | Hardware Bundle ~54,000 DZD (printer + scanner + setup) | Optional Annual Maintenance 8,000 DZD/yr (tax updates + support).
- **Market Context (Public Sources, Dec 2026):**
  - Ouedkniss generic PC POS/stock tools: **8,000 – 15,000 DZD** one-time (`SmartStock` 8,000 DA, `Klick Stock` 9,900 DA, `Boudouaou POS` 12,000 DA, `IZI-Shop` 12,900 DA, `DS SOFTWARE` 15,000 DA).
  - Excel template substitute: **3,500 DZD**.
  - Free mobile offline substitute: **Just a Circle** (`0 DZD`, phone only).
  - `Dolibarr` installation/activation service: **25,000 DZD**.
  - `DG-STOCK` (DGSoftware, Tlemcen): from **7,500 DA HT/yr** (Cloud/SaaS, +19% TVA, or lifetime tier).
  - `Almawarid` (Oran): Free tier (3 invoices/mo), then annual DZD plan (offline + web + Android + HR/CNAS/DGI 05-468 + QR).
  - Pro desktop/custom ERP on Ouedkniss: **35,000 – 65,000 DZD**.
  - `Odoo ERP` implementation in Algeria: **300,000 – 2,000,000 DZD**, 3–9 months, EUR/USD enterprise seats.
  - Algeria Facebook Ads lead cost (general/e-commerce benchmark, Dec 2026): **80 – 300 DZD / lead** (B2B software typically higher — treat exact CAC as an open question for `/founder-cfo` & `/founder-marketing`).
  - Hardware retail prices (Ouedkniss, 2026): `80mm` thermal printer `10,000 – 18,500 DZD`; USB 2D barcode scanner `4,900 – 12,500 DZD`.

## Open Questions (Do Not Invent Numbers)
- Exact founder launch cash budget, monthly fixed burn, and exact conversion rate from Facebook/Ouedkniss leads to paid installs are not yet verified with real campaigns.
- Exact B2B buyer willingness-to-pay for `24,000 DZD` vs. `12,000–15,000 DZD` Ouedkniss rivals is being tested in `/founder-consumer`.
