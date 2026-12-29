# ERP-OTTS-VII (OTTS Groupe)

- **What it is:** Offline-first Windows desktop ERP & POS application (`Electron + React 19 + Express + SQLite`, LAN multi-device ready) built for Algerian retail stores, wholesalers, and COD e-commerce merchants, with Arabic/French/English UI and DGI-aware invoicing (`RC/NIF/NIS/AI`, `HT/TVA 19%/9%`, `IFU`, `Timbre Fiscal`).
- **Who it is for:** Algerian small and medium merchants (1–5 counters: supermarkets/supérettes, electronics/phone shops, cosmetics, auto parts, wholesale/semi-wholesale, and COD e-commerce shops) across major wilayas (Algiers, Oran, Constantine, Setif, Blida, Boumerdes, etc.) who want fast offline operation, Arabic RTL receipts, customer credit ledger ("الكارني"), and no monthly USD/EUR subscription.
- **What it sells, at what price:** Core licence hypothesis tested on the market: **24,000 DZD one-time payment** per main store PC (includes unlimited LAN Wi-Fi phone/tablet terminals inside the same store, 25+ invoice/devis templates, barcode labels, COD tracking, accountant monthly panel, and 6 months remote WhatsApp/AnyDesk support). Optional upgrades planned: annual maintenance/compliance updates (8,000 DZD/year after year 1) and hardware starter bundle (thermal 80mm printer + USB 2D barcode scanner + setup).
- **Where and how:** Sold nationwide in Algeria online via Facebook/Instagram Ads, Ouedkniss listings, WhatsApp/phone closing, and direct demo video + remote/USB delivery (COD via Yalidine/ZR Express for USB box/hardware bundles, BaridiMob/CCP/bank transfer for digital installer).
- **Budget and constraints (current verified status as of v1.0.1, 2026-12-29):**
  - Product is **already built and packaged** as `ERP-OTTS-Setup-1.0.1.exe` (`112.9 MB` / `118,378,794 bytes`) via GitHub Actions (`oxlint` 0 warnings/0 errors; `10/10` backend tests passing).
  - **Solo/lean developer constraint** — assume bootstrapped launch under Algerian **auto-entrepreneur (`ANAE`, IFU 0.5%)** or `CNRC IFU (5%/12%)` status (exact legal status to be confirmed by accountant).
  - **Honest verified gaps in `v1.0.1` (`main` @ `ba284bf`):**
    1. Zero license-key / activation / HWID anti-piracy system (major piracy risk for a Windows `.exe`!).
    2. Zero Windows OV/EV code signing certificate (triggers SmartScreen "Unknown publisher" warning).
    3. Zero auto-updater (`electron-updater`).
    4. Single-admin login only (`Q4` deferred multi-user cashier RBAC matrix; no per-cashier identification — important vs. Algerian Decree `09-110` Art. 17).
    5. `feat/customer-supplier-profiles` (FIFO ledger, `client_history`) and `chore/ai-slop-cleanup` exist as **unmerged branches** on GitHub, NOT inside `v1.0.1` `main`!
    6. Zero real-hardware QA yet on Windows PC + `80mm` thermal printer (`winprint.ps1`) + USB barcode scanner + real `.xlsx` import.
    7. **Regulatory timing (Jan 1, 2027 — in 3 days):** Finance Law 2026 (Law 25-17, Art. 58/74/81/82/109) introduces publisher attestation/certification rules (`تعهّد مُعدّ البرنامج`) for TVA-taxable merchants using POS software for non-invoiced B2C sales (draft LF 2027 proposes a 500,000 DA penalty; ministerial decrees still pending as of Dec 2026). Immutability/no-hard-delete sealing and publisher attestation are NOT yet built in `v1.0.1`.
    8. Minor UX debt still on `main`: 3 `window.prompt()` fallbacks, missing `role="dialog"` on some modals, oversized `POS.jsx` (1,841 lines), CI skips `node --test server/test/*.test.js`.
  - **Working budget assumptions** (labeled explicitly as estimates for founder/CFO modeling, since user has not yet quoted exact ad budget or office rent): solo bootstrapped founder working from home/lean office, initial launch cash outlay modeled explicitly in `founder/numbers.json`.
