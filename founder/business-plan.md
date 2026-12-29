# ERP-OTTS-VII (OTTS Groupe) · Business plan

**Verdict: Not yet**

- ✓ Each license earns $17680.00 before fixed costs (74% contribution).
- ✓ Year 1 operating profit: $2,605,974.
- ✓ Break-even is 1 licenses a day against a capacity of 2.0.
- ✗ 0 of 20 simulated buyers buy (0%, the bar is 25%).

| key number | |
| --- | ---: |
| Price | $24000.00 a license |
| Profit margin at plan | 62% per license |
| Break-even | 1 licenses a day |
| Year 1 operating profit | $2,605,974 |
| Startup spend | $150,000 |
| Cash needed before it pays for itself | $154,248 |
| Startup money earned back | month 4 |
| Buyer panel | 0 buy · 20 pass |

## The idea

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

## Summary

**ERP-OTTS-VII (`v1.0.1`) is a strong technical build that is NOT yet ready for paid commercial launch (`Verdict: Not yet`).**
The codebase, offline SQLite architecture, Arabic PDFKit shaping, OTTS Groupe identity, and Windows NSIS CI build are real and verified (`oxlint` 0 errors, `10/10` server tests passing). **However**, our 3-member Board (`4.3/10`, `3/3 FUND IF`) and 20-buyer simulated panel (`0/20 buy` on the honest `v1.0.1` pitch at `24,000 DZD`; Van Westendorp range `9,041 – 24,058 DZD`) converged on **four blocking gaps**: (1) confirmed `winprint.ps1` `asarUnpack` bug + zero real-hardware QA, (2) zero HWID/anti-piracy protection on the `112.9 MB` `.exe`, (3) `Jan 1, 2027 Law 25-17 Art. 51 bis` non-compliance + single-admin login + unmerged `FIFO`/cleanup branches, and (4) unsigned SmartScreen warning + no auto-updater + no free trial.

**The economics once those gates close are genuinely attractive:** at **`24,000 DZD`** (`17,680 DZD` contribution, `73.7%`), break-even is only **`4.14` licenses/month** (`1.3/mo` cash-only excl. founder draw), with **`+2.61M DZD`** operating profit (`+2.46M DZD` after `150k DZD` startup) on 197 licenses in the base Year 1 ramp — and still **`+571k DZD`** net in a conservative 90-license Year 1 ramp. Fixing `v1.0.2` takes ~3 focused weeks and **`~150,000 DZD`** before scaling ads.

## What the board said

**Vote: 0 FUND · 3 FUND IF · 0 PASS** | **Average Score: `4.3 / 10`** (`Offers`: `4/10`, `Monopoly`: `4/10`, `Product`: `5/10`)

*Note: Per `founder-board` rules, each member applied one published framework independently (Offers, Monopoly, Product) in isolated context without speaking as or quoting the authors.*

### Risks Raised by More Than One Member (Top Priority)
1. **Zero anti-piracy / HWID licensing (3/3 members):** An unprotected `112.9 MB` `.exe` destroys the price ceiling and enables unlimited USB copying/Ouedkniss reselling at `3,000–5,000 DZD`.
2. **Untested real hardware & broken packaged thermal print seam (3/3 members):** Zero real Windows PC / `80mm` printer / USB scanner / `.xlsx` QA, **PLUS** `package.json` omits `server/src/print/winprint.ps1` from `asarUnpack` while `windowsSpooler.js:7` passes `__dirname/winprint.ps1` to external `powershell.exe`.
3. **Jan 1, 2027 Law 25-17 (`Art. 51 bis CTCA`) compliance gap (3/3 members):** Missing invoice immutability/sealing, 6–10 yr retention proof, publisher attestation (`تعهّد مُعدّ البرنامج`), and draft LF 2027 `500,000 DA` penalty risk.
4. **Single-admin login & unmerged trust branches (3/3 members):** `DECISIONS.md` Q4 cut cashier accounts (no attribution vs. Decree `09-110` Art. 17), while `feat/customer-supplier-profiles` (`FIFO`/`client_history`) and `chore/ai-slop-cleanup` remain unmerged outside `v1.0.1` `main`, and CI skips `node --test server/test/*.test.js`.
5. **Windows SmartScreen warning & no auto-updater (3/3 members):** Unsigned installer greets buyers with "Unknown publisher", and missing `electron-updater` turns every patch into a manual WhatsApp transfer.
6. **Feature sprawl / no single beachhead niche (3/3 members):** Pitching supérettes, phone shops, wholesale, and COD simultaneously collides head-on with `SmartStock`/`DS SOFTWARE`/`IZI-Shop`, `DG-STOCK`, and `Almawarid`.

### Disagreements Preserved
- **Offers** views `ERP-OTTS-VII`'s strongest upside in **doubling down on a high-ticket Done-For-You Hardware + Compliance stack** (`35k–54k DZD`) once proven, arguing the `19k DZD` Basic tier cannibalizes margin.
- **Monopoly** warns even a great Hardware Bundle fails without a **repeatable non-ad channel** (accountants / hardware resellers) and a true **10x secret / durable moat** against `Almawarid` (which already leads on free tier + `CNAS` + `DGI 05-468`).
- **Product** demands **cutting 70% of visible complexity** (focusing on 2 spotless templates instead of 25+, hiding secondary modules behind toggles) *before* thinking about scaling or pricing up.

### Merged Conditions Checklist (Gate Before Paid Ads / Public Launch)
- [ ] **P0-1:** Fix `winprint.ps1` `asarUnpack` + `app.asar.unpacked` resolution in `windowsSpooler.js`, run real-hardware QA (`80mm` printer, USB 2D scanner, messy `.xlsx`), record 2-min uncut proof video.
- [ ] **P0-2:** Ship offline-compatible **license activation + HWID binding** with WhatsApp PC-replacement flow.
- [ ] **P0-3:** Merge `feat/customer-supplier-profiles` (`FIFO`/`client_history`) and `chore/ai-slop-cleanup` into `main`, remove 3 `window.prompt()` fallbacks, add `node --test server/test/*.test.js` to `build-windows-setup.yml`.
- [ ] **P0-4:** Add minimal **2-role Owner/Cashier PIN** (cashier attribution on every invoice/void/shift) + **append-only / sealed invoices** (`Avoir`-only reversals) + legal review of `Art. 51 bis` before any TVA compliance claim.
- [ ] **P1-1:** Purchase **OV Code Signing** (`Certum` ~$99/yr) + add `electron-updater` (backup-first updates) + 3-step visual install guide.
- [ ] **P1-2:** Choose **ONE beachhead vertical** (e.g., COD + semi-wholesale OR retail supérettes), elevate 2 spotless templates, and run **5–10 paid pilot installs** + 10 interviews before spending full ad budget.
- [ ] **P1-3:** Test **1 non-ad distribution channel** (local thermal-printer resellers or accounting offices) and verify wholesale hardware margins before selling the `54,000 DZD` bundle.

### Strongest Version of This Business
Instead of selling an unprotected `24,000 DZD` generalist `.exe` against `8k–15k DZD` Ouedkniss scripts, the strongest version of **ERP-OTTS-VII** is a **hardware-verified, HWID-licensed, Art. 51 bis-ready Done-For-You Counter System** launched through **one narrow beachhead** (Arabic-first wholesale/semi-wholesale + COD merchants who outgrow Excel/Just a Circle and reject Odoo's 300k–2M DZD complexity), paired with local printer/scanner resellers and accountants so switching costs, sealed fiscal records, and assisted onboarding justify `29,000–54,000 DZD` instead of competing in a race to the bottom.

## The competition

1. **Direct Budget PC POS (Ouedkniss):** `8,000 – 15,000 DZD` one-time (`SmartStock` 8,000 DA, `Klick Stock` 9,900 DA, `Boudouaou POS` 12,000 DA, `IZI-Shop` 12,900 DA, `DS SOFTWARE` 15,000 DA). **Median (direct one-time PC tools including Dolibarr & Pro ERP):** **12,900 DZD** (budget cluster) to **15,000 DZD** (overall median across the 7 one-time priced PC offers: 8k, 9.9k, 12k, 12.9k, 15k, 25k, 65k → median **12,900 DZD**!).
2. **Modern Algerian SaaS / Hybrid Platforms:**
   - **DG-STOCK** (`dgsoftwareplus.com/devis`): from **7,500 DA HT/yr** (~`8,925 DA TTC/yr`) cloud subscription, or higher-tier lifetime licence; includes AI assistant quota and 20-min demo + J7/J30 check-ins.
   - **Almawarid** (`almawarid.app`): Free tier (3 invoices/month, no CIB card), paid annual DZD tiers without per-user fee; 30+ modules (CNAS/IRG payroll, DGI `05-468` QR invoicing, `51 bis` readiness positioning, Android + Web + PC local).
3. **Pro / Integrator ERP:** `Dolibarr` setup (`25,000 DZD`), `Dar El Beida Pro ERP` (`65,000 DZD`), `Odoo` (`300,000 – 2,000,000 DZD` + foreign-currency SaaS + 3–9 months rollout).
4. **Substitutes:** `Just a Circle` (`0 DZD`, offline phone only), Excel template (`3,500 DZD`), paper notebook (`الكارني`).

### Positioning Gap (Evidence-Backed)
- **Lower cluster (`8k–15k DZD`)** competes on cheap price; typical market criticisms highlighted by Algerian vendors (`almawarid.app`, `digizonedz.com`) include legacy Windows UI, weak Arabic RTL document formatting, missing mobile/LAN sync, poor backup/data export, and zero compliance roadmap for `Law 25-17` / `Art. 51 bis`.
- **Upper cluster (`Odoo`, `Pro ERP`)** is priced far beyond 1–5 counter merchants (`65k–2M DZD`), requires dedicated IT or foreign-currency cards, and takes months to deploy.
- **Where ERP-OTTS-VII fits:** Modern **Arabic-first RTL + FR/EN**, **zero-subscription offline desktop + free LAN phone access**, **25+ customizable Algerian invoice/devis templates + COD tracking + Accountant monthly panel (`HT/TVA/IFU/Timbre`)**, ready in 5 minutes for **~19k–29k DZD**.
- **Fastest Threat:** `Almawarid` (already has local PC mode + Android + free tier + `DGI 05-468` / `51 bis` messaging + `CNAS` payroll) and `DG-STOCK` (transparent public pricing from `7,500 DA HT/yr`, J7/J30 onboarding, AI assistant). Plus Ouedkniss copycats/piracy if `ERP-OTTS-VII` ships unprotected `.exe` files!

*Note on customer reviews:* Public star-rating review pages (Trustpilot/G2/Google Maps) are largely absent or thin for Ouedkniss sellers; therefore recurring pain points are grounded in vendor comparative guides (`almawarid.app`, `digizonedz.com`, `profitpilot.dz`) and general Reddit inventory discussions — explicitly marked as **thin direct star-review evidence** (confirm with 10 real Algerian shop-owner interviews before scaling ad spend).

## The buyer panel

**0 buy · 20 pass** (0% buy) out of 20 simulated buyers. Seed 7, so the same cards can be dealt again.

These are simulated buyers, not customers. Use this to find objections and weak spots, then confirm the big ones with real people before you spend.

### By segment

| group | buyers | buy rate |
| --- | ---: | ---: |
| COD E-Commerce Store (Yalidine/ZR Express tracking, returns, stock) | 3 | 0%  (thin) |
| Wholesale / Semi-Wholesale Merchant (B2B Facture NIF/RC, Devis, big credit) | 4 | 0%  (thin) |
| Phone / Electronics / Auto Parts Shop (warranty, debt book, IMEI/SKU) | 5 | 0%  (thin) |
| Supérette / Retail Merchant (single counter, fast barcode checkout) | 8 | 0% |

### By buying behaviour

| group | buyers | buy rate |
| --- | ---: | ---: |
| Price-sensitive Ouedkniss shopper | 6 | 0%  (thin) |
| Hardware-bundle seeker (new shop opening) | 3 | 0%  (thin) |
| Tech-savvy growth buyer | 3 | 0%  (thin) |
| Skeptical traditional owner (notebook/Excel loyal) | 4 | 0%  (thin) |
| Tax-worried TVA/Réel merchant | 4 | 0%  (thin) |

### By income

| group | buyers | buy rate |
| --- | ---: | ---: |
| $1,182,000 to $2,059,000 | 7 | 0%  (thin) |
| $2,059,000 and up | 7 | 0%  (thin) |
| under $1,182,000 | 6 | 0%  (thin) |

### Why they pass

| reason | buyers | in their words |
| --- | ---: | --- |
| trust | 11 | "For wholesale B2B invoicing with NIF and RC, I cannot move my shop onto software right before January 2027 without the official DGI Article 51 bis attestation (تعهّد مُعدّ البرنامج). On top of that, I am opening and setting up a counter and want a tested bundle with an 80mm thermal printer and barcode scanner installed together, not just a Setup.exe that throws an Unknown Publisher warning." (P002) · "The price and features hit what I want—Arabic RTL, barcodes, phone Wi-Fi access, and no monthly dollar subscription—and 24,000 DZD one-time is fair. Still, I am not buying a v1.0.1 installer that pops up an Unknown Publisher warning and only backs up locally on the same PC, with no DGI Article 51 bis attestation and no restricted cashier login yet." (P003) |
| price | 9 | "24,000 DZD is way above the 8,000 to 15,000 DZD software I see on Ouedkniss every day, and that is a lot to drop on a v1.0.1 app with no free trial. Before paying upfront by BaridiMob, I would either negotiate hard for a discount or keep looking for a cheaper listing." (P001) · "At 24,000 DZD it's way more than the 8,000 to 15,000 DZD POS programs I see on Ouedkniss, and I'm not paying up front before testing it on my own PC with my Excel product list. For one supérette counter I only need fast barcode checkout, the debt book, and quick WhatsApp voice-note help, not 25 invoice templates or COD parcel tracking." (P005) |

### Why they buy

| reason | buyers | in their words |
| --- | ---: | --- |

### What would flip a no

- A price closer to 12,000 DZD via BaridiMob or cash after a free trial or real video proving connected Arabic receipts on an Xprinter and solid COD return tracking.
- Giving me the official signed DGI Article 51 bis compliance attestation (تعهّد مُعدّ البرنامج) ready from day one, ideally paired with a tested printer and barcode scanner bundle.
- Automatic off-PC encrypted backup (to cloud or a separate USB/phone) with a simple, proven one-click restore shown in a real demo.
- Seeing it run live in front of me on a real PC with a signed Windows installer and the official DGI Article 51 bis attestation in place.
- Letting me test a real demo on my PC with my own Excel products first, paired with a price closer to 12,000–14,000 DZD like the Ouedkniss options.
- Seeing it run smoothly live on a single-counter checkout with no Windows security warning, the DGI attestation ready, clear WhatsApp voice-note support, and a price around 12,000 to 15,000 DZD.
- Lowering the price to around 12,000-15,000 DZD payable by BaridiMob or CCP, once a live demo proves the COD tracking and returns workflow is noticeably better than cheaper Ouedkniss tools.
- Official DGI Article 51 bis publisher attestation, a properly signed Windows installer with no Unknown Publisher warning, and automatic off-PC backup so my debts and stock survive if the PC dies.
- An official DGI Article 51 bis compliance attestation (تعهّد مُعدّ البرنامج - المادة 51 مكرر) and seeing it work live without Windows warnings before I pay.
- Having the official DGI Article 51 bis publisher attestation issued before I buy so my TVA/Réel invoicing is actually compliant for 2027.
- A price around 10,000–12,000 DZD, automatic backup to a USB flash drive or cloud so my debts and stock survive a dead PC, a signed installer without the warning, and confirmation it handles IMEI/warranty tracking and DGI compliance.
- Seeing it work live on a real barcode checkout with a clean signed Windows installer (no Unknown Publisher warning), a separate restricted cashier login, the DGI attestation ready, and a price around 12,000 to 15,000 DZD with WhatsApp voice-note support.

20 buyers gave all four price answers. Run founder-pricing's van_westendorp.py on the answers folder.

## Pricing

### 1. What Simulated Buyers Said (`Van Westendorp`, N=20, Seed 7)
- **PMC (too cheap to trust):** `9,041 DZD`
- **OPP (least resistance):** `10,035 DZD`
- **IPP (bargain = expensive):** `14,975 DZD`
- **PME (too expensive ceiling):** `24,058 DZD`
- **Acceptable range:** **`9,041 – 24,058 DZD`** (`24,000 DZD` sits **58 DZD below PME**, explaining the 9/20 price rejections on an unproven `v1.0.1` pitch!).
- **Medians:** too cheap `6,000` | bargain `15,000` | getting expensive `28,000` | too expensive `45,000 DZD`.

*Important:* Simulated buyer numbers pick **what to test**, not final proof — and because `v1.0.1` disclosed SmartScreen warning, no Art. 51 bis attestation, no cashier login, and no free trial, buyers heavily discounted willingness-to-pay!

### 2. Competitor Anchors
- Substitutes: `Just a Circle` (`0 DZD`, phone), Excel template (`3,500 DZD`).
- Ouedkniss direct cluster: `8,000 – 15,000 DZD` (`median 12,900 DZD`).
- `DG-STOCK`: `7,500 DZD HT/yr` (`8,925 TTC/yr`, SaaS; lifetime tier higher).
- `Dolibarr` setup: `25,000 DZD` one-time.
- Pro ERP / custom: `35,000 – 65,000 DZD`.
- `Odoo`: `300,000 – 2,000,000 DZD` + foreign currency licenses.

### 3. CFO Margin Check (`unit_economics.py`, 197 licenses/yr base ramp, IFU 0.5%)
- **`12,900 DZD`:** contribution `6,580` (`51.0%`), BE `11.1/mo`, Yr1 op `+418k` (loses `-98k` at conservative volume!).
- **`14,900 DZD`:** contribution `8,580` (`57.6%`), BE `8.5/mo`, Yr1 op `+813k` (loses **`-98k` op / `-248k` after startup** in conservative 90-license ramp!).
- **`19,000 DZD`:** contribution `12,680` (`66.7%`), BE `5.8/mo`, Yr1 op `+1.62M`, payback M5.
- **`24,000 DZD` (recommended post-gate flagship test):** contribution `17,680` (`73.7%`), BE **`4.14/mo`**, Yr1 op **`+2.61M`** (conservative 90u: `+721k` op / `+571k` net, payback M8).
- **`29,000 DZD` (post-Art. 51 bis + Cashier RBAC):** contribution `22,680` (`78.2%`), BE **`3.23/mo`**, Yr1 op `+3.59M` (growth 259u: `+4.99M`).
- **`35,000 DZD` (Done-For-You / multi-station):** contribution `28,680` (`81.9%`), BE `2.55/mo`.

### 4. Recommended Price Ladder (Do NOT Sell Basic @ 19k Beside Pro @ 24k!)
1. **Launch Validation Pilot (first 10–15 real shops ONLY, real testimonial/video condition):** **`15,000 DZD`** (inside `IPP` `14,975 DZD` — ends strictly once 15 pilot slots fill or 45 days pass; no fake "was" anchor!).
2. **Core Flagship — `ERP-OTTS Pro` (single store + LAN + assisted setup + Excel migration + 6mo SLA):** **`24,000 DZD`** (re-test **`29,000 DZD`** once `OV signing + HWID + Owner/Cashier PIN + Art. 51 bis` ship!).
3. **Turnkey Hardware Bundle — `ERP-OTTS Pack Boutique` (Pro + 80mm thermal printer + 2D USB scanner + rolls + setup):** **`54,000 DZD`** *(only with verified wholesale hardware quotes `≤ 18k DZD`! Using retail `XP-Q80K` + `HC-3206` = `21,000 DZD` leaves `23,730 DZD` net contrib; high-end `31,000 DZD` hardware crushes contrib to `13,730 DZD` — below standalone software!)*.
4. **Optional Annual Renewal (Year 2+):** **`8,000 DZD / year`** (Finance Law compliance updates + `electron-updater` + cloud/off-PC backup option + priority WhatsApp SLA).

### 5. Top 3 Verbatim Panel Price Objections
- `"24,000 DZD is way above the 8,000 to 15,000 DZD software I see on Ouedkniss every day, and that is a lot to drop on a v1.0.1 app with no free trial."` (`P001`)
- `"At 24,000 DZD it's way more than the 8,000 to 15,000 DZD POS programs I see on Ouedkniss, and I'm not paying up front before testing it on my own PC with my Excel product list."` (`P005`)
- `"Lowering the price to around 12,000-15,000 DZD payable by BaridiMob or CCP, once a live demo proves the COD tracking and returns workflow is noticeably better than cheaper Ouedkniss tools."` (`P012`/flip summary)

### 6. Real-World A/B Price Test Before Scaling Ads
Run two clean Facebook/WhatsApp landing offers for 14 days each (**45,000 DZD** total split budget): **Offer A at `19,000 DZD` (self-install + demo)** vs **Offer B at `24,000 DZD` (Done-For-You catalog import + template branding + 48h setup guarantee)**. Measure *close rate × contribution*, not clicks.

## The offer

**Offer Name:** **عرض الإطلاق المضمون — ERP-OTTS Ready-to-Sell (48h Setup)**

Directly answers EVERY top objection from the 20-buyer panel (`11 trust · 9 price`):
1. **Core Deliverable:** Licensed `ERP-OTTS-VII` offline desktop + free shop Wi-Fi LAN terminals (with HWID offline activation, fixed `winprint.ps1`, OV-signed installer, Owner + Cashier PIN separation, merged FIFO ledger & `client_history`).
2. **Bonus 1 — Live 15-Minute Trial With Your Own Excel Catalog:** Free sandbox/trial installer OR live AnyDesk demo importing 50 real SKUs from the merchant's Excel sheet *before* paying a single dinar *(solves `P001`, `P005` "no free trial")*.
3. **Bonus 2 — Done-For-You Store Setup & Branded Invoices (Value: `6,000 DZD`):** Remote AnyDesk installation, `80mm` thermal printer & USB barcode scanner calibration, logo/NIF/RC/NIS/AI header branding on the 2 core templates (`80mm` + `A4 Facture B2B`), and test Z-Report.
4. **Bonus 3 — Off-PC Backup Kit & 1-Click Restore Walkthrough:** Configured automatic backup to USB stick / Google Drive folder + recorded 2-minute restore drill *(solves "PC dies / virus")*.
5. **Bonus 4 — 6-Month Priority WhatsApp Voice-Note Support (`SLA < 4 business hrs`):** Directly matches Algerian merchant habits (voice notes, not email tickets) while capping unlimited customization.
6. **Risk-Reversal Guarantee (Real, Enforceable):** **"تشتغل فاتورتك العربية وقارئ الباركود خلال 48 ساعة من التثبيت المساعد، أو نسترجع لك 100% من ثمن الرخصة."** *(Requires buyer hardware compatibility verified beforehand — zero fake promises.)*
7. **Real Scarcity / Urgency (Never Fake):** **15 Pilot Founding-Shop Slots at `15,000 DZD`** (vs. `24,000 DZD` regular flagship price once pilots close), strictly tied to honest solo onboarding capacity (max 4–5 assisted installs/week) + written video/feedback permission.
8. **Strict Legal Honesty Clause on Jan 2027 `Law 25-17 Art. 51 bis`:** Never advertise "DGI certified" until ministerial decrees, immutable invoice sealing, and accountant-reviewed publisher attestation are actually completed.

## The numbers

Every number below comes from the input file. Nothing is looked up or guessed.

### One license

| line | per license |
| --- | ---: |
| Price | $24,000.00 |
| Paid Lead & Acquisition Cost (CAC: ~12 leads x 300 DZD est.) | -$3,600.00 |
| Onboarding, Setup & 6-mo Remote Support (2h x 1,000 DZD est.) | -$2,000.00 |
| Blended Payment Fees / USB Box / Yalidine COD (30% physical) | -$600.00 |
| IFU Auto-Entrepreneur Tax (0.5% ANAE — accountant to verify) | -$120.00 |
| **Contribution** (what each license leaves to pay the fixed costs) | **$17,680.00** (74%) |

### The margin that matters

Fixed costs: $73,200 a month (Founder / Dev & Maintenance Draw (lean full-time est.) $50,000, Ouedkniss Store, SaaS Tools & APIs (est.) $7,500, Accounting / Tax / Legal Reserve (est.) $5,000, Fiber Internet & Pro WhatsApp Phone (est.) $4,000, Domain, Demo VPS & Cloud Backup Storage (est.) $3,500, CASNOS Social Security Floor (24,000/yr, winalco.dz 2026) $2,000, OV Code Signing Cert Amort. (~$99/yr + FX, my-ssl.com 2026) $1,200).

- **Break-even: 1 licenses a day.** Below that you lose money every month.
- **Profit margin at your plan** (1 a day): **62%** of every sale, after every cost.
- Capacity: 2.0 a day.

### Year 1, month by month

| month | licenses a day | revenue | profit | cumulative (after $150,000 startup) |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | $93,600 | -$4,248 | -$154,248 |
| 2 | 0 | $143,520 | $32,526 | -$121,722 |
| 3 | 0 | $193,440 | $69,301 | -$52,421 |
| 4 | 0 | $262,080 | $119,866 | $67,445 |
| 5 | 1 | $336,960 | $175,027 | $242,472 |
| 6 | 1 | $386,880 | $211,802 | $454,274 |
| 7 | 1 | $430,560 | $243,979 | $698,253 |
| 8 | 1 | $480,480 | $280,754 | $979,006 |
| 9 | 1 | $530,400 | $317,528 | $1,296,534 |
| 10 | 1 | $574,080 | $349,706 | $1,646,240 |
| 11 | 1 | $624,000 | $386,480 | $2,032,720 |
| 12 | 1 | $673,920 | $423,254 | $2,455,974 |

- **Year 1 operating profit: $2,605,974** on $4,729,920 of revenue.
- After the $150,000 startup spend: $2,455,974.
- Startup money earned back: month 4.
- Cash you need before it pays for itself: **$154,248**.

### What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 62% | 1 | $2,605,974 |
| Price -10% | 58% | 1 | $2,132,982 |
| Volume -20% | 59% | 1 | $1,909,100 |
| Unit costs +15% | 58% | 1 | $2,419,143 |

No red flags in these numbers. They are only as good as the inputs: check every cost against a real quote.

## Marketing

- **Positioning (1 sentence, beachhead first):** «أسرع نظام كاشير وفواتير أوفلاين بالعربية للتاجر الجزائري — بدون اشتراك شهري، بدفتر الكارني وفواتير `NIF/RC/TVA`، يعمل على حاسوبك وهاتفك بالواي فاي حتى بلا أنترنت.»
- **Beachhead Sequence:** Start with **ONE niche first** — **semi-wholesale / retail shops with heavy credit (`الكارني`) + phone/auto-parts** (or **COD e-commerce + stock**) where `Just a Circle` & Excel break and `Odoo` is overkill (`300k–2M DZD`). Do NOT scatter ads across every sector on day 1.
- **Channels & Max Allowable CAC:**
  - Contribution per `24,000 DZD` license = **`17,680 DZD`**. Max CAC at **3:1 LTV/CAC (Year 1 only, ignoring renewals)** ≈ **`5,890 DZD`**; safe target CAC = **`≤ 3,600 DZD`** (~`12` leads × `300 DZD/lead`!).
  - **Channel 1 — Local Printer/Scanner Resellers & Repair Shops (Zero upfront ad risk):** Offer `3,000–4,000 DZD` commission per activated license or bundled `Pack Boutique`.
  - **Channel 2 — Accounting Offices (`مكاتب المحاسبة`):** Show them the 1-click monthly `HT/TVA/Timbre/Expenses` CSV export to recommend `ERP-OTTS` to their clients.
  - **Channel 3 — Facebook/Instagram Reels + Ouedkniss:** Short 20s uncut videos showing real `80mm` Xprinter printing Arabic cleanly + barcode beep + offline Wi-Fi phone checkout (zero flashy mockups — real counter proof!).
- **30-Day Launch Campaign (Post-Readiness Gates):**
  - Days 1–7: Record 3 raw real-hardware videos (`Arabic 80mm print`, `Excel import -> sale in 30s`, `BaridiMob/Karni ledger + Z-Report`). Post on Ouedkniss + FB groups.
  - Days 8–14: Outreach to 15 local hardware resellers + 10 accountants (`Algiers/Blida/Oran/Setif`). Close first 5 pilot shops manually (`15,000 DZD`).
  - Days 15–28: Split-test `45,000 DZD` Meta Lead Ads (`Offer A: 19k self-install` vs `Offer B: 24k DFY`). Kill losing creative after `10,000 DZD`.
  - Days 29–30: Publish 2–3 real customer receipt/store video proofs.
- **10 Proven Ad Hooks (Algerian Darija / Arabic):**
  1. «تقطعت الأنترنت وسط الزحمة؟ الكاشير تاعك ما يوقفش دقيقة واحدة.»
  2. «شحال ضاعت لك من دراهم في الكارني نتاع الورق هذا العام؟»
  3. «فاتورة `HT/TVA/Timbre` عربية-فرنسية صحيحة بلا Odoo بـ 30 مليون وبلا كارت فيزا.»
  4. «تبع الفيديو بلا مونتاج: سكان بالكودبار + طباعة عربية صافية على `Xprinter 80mm`.»
  5. «خلص مرة واحدة، استعمل الحاسوب والتليفون تاع المحل بالواي فاي بلا اشتراك شهري.»
  6. «عندك ملف Excel فيه 2000 منتوج؟ نركبوه لك في 15 دقيقة وتشوف بعينيك قبل ما تخلص.»
  7. «الطرد تاع Yalidine رجع؟ يدخل أوتوماتيك للستوك ويتنحّى من الحساب.»
  8. «تخاف يطير البيسي ويضيع لك الحساب؟ نسخة احتياطية آلية تترجع بضغطة.»
  9. «بدّل 5 برامج وورقة وقلم بنظام واحد واضح، ودعم بالصوت على واتساب.»
  10. «عرض 15 محلاً مؤسساً فقط: تثبيت مساعد + قوالب بشعار محلك + ضمان 48 ساعة.»

## Brand

- **Existing Brand Identity (Already Built — Strong Asset!):** `OTTS Groupe` `DESIGN_SYSTEM.md v1.0.0`, `Option 03` slanted `59.5°` monolith mark, `Forest Deep (#0F2A1D)` + `Canopy Green (#1F5A3A)` + `Mist (#F7F5EF)` + `Growth Lime (#B6E04A, dark surfaces only)`, offline variable fonts `Rubik` + `Archivo`.
- **Voice & Promise:** Plain, grounded, zero-hype Algerian business clarity («واضح، محلي، ثابت بدون أنترنت»). Speak in real merchant numbers (dinars, receipts, stock, `الكارني`), never startup jargon.
- **Checks Required Before Scaling:**
  - Verify `OTTS` / `ERP-OTTS` trademark availability at **INAPI** (Institut National Algérien de la Propriété Industrielle) — *not yet checked*.
  - Confirm domain `ottsgroup.online` SSL/WHOIS ownership and consistent `@ottsgroupe` handles on Facebook/Instagram/TikTok/YouTube/Ouedkniss.
  - Eliminate brand-trust leak at install time: add Windows OV Code Signing so the publisher name reads **`OTTS Groupe`** instead of **`Unknown publisher`**.

## Operations

### Day-1 Operating Stack & Suppliers
- **Build & Distribution:** GitHub Actions (`build-windows-setup.yml` — add `node --test server/test/*.test.js` gate!), signed NSIS `.exe` (`Certum OV` ~$99/yr), `electron-updater` feed, offline HWID license generator + cloud activation API (small VPS ~`3,500 DZD/mo`).
- **Hardware Bundle Suppliers (Verify wholesale before quoting!):** Local Algiers/El Eulma/Dar El Beida importers for `Xprinter XP-Q80K` / `SPRT 80mm` (`retail 10k–14.9k DZD`) and `Hennex HC-3206` USB 2D scanners (`retail 4.9k DZD`). Shipping via **Yalidine / ZR Express** (`avg 869 DZD`, `dropdz.space` 2026).
- **Payments:** **BaridiMob / CCP / Bank Transfer** for digital licenses; **COD** only for physical USB boxes or hardware bundles (confirm deposit to prevent uncollected parcel returns!).
- **Support Workflow:** Dedicated WhatsApp Business line (hours e.g. Sat–Thu `09:00–18:00`, target `<4h` response), AnyDesk remote install checklist (15–30 min SOP), FAQ short videos (Arabic, 60s each) so repeat questions drop below 1.5h/customer.
- **Permits & Legal Checks (Verify with Algerian Accountant/Lawyer):** `ANAE` Auto-Entrepreneur card (check eligible activity code for software licensing!) vs. `CNRC` commercial/services register (`IFU 5%/12%` vs `0.5%`, `CASNOS`, `G12` declaration), `Law 18-07` personal data notice (if cloud backup added), and **Law 25-17 (`Art. 51 bis CTCA`)** implementing decrees as published in Official Gazette.

### Top Risk Register
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| USB piracy / Ouedkniss resale | Very High | Fatal | Offline HWID activation + signed license before sale #1 |
| `winprint.ps1` crash inside `app.asar` | High (Confirmed Bug) | Fatal | Add to `asarUnpack` + resolve `app.asar.unpacked` + real Windows QA |
| `Law 25-17` Jan 2027 compliance exposure | High | High | No false claim; build sealing + 2-role PIN + legal review |
| SmartScreen uninstall bounce | High | High | OV Code Signing + 3-step visual install card + AnyDesk onboarding |
| Support overload on one-time fee | Medium | High | 6-mo SLA cap + 60s video library + paid `8,000 DZD/yr` renewal |
| Hardware bundle margin squeeze | Medium | Medium | Quote wholesale first; lock low-cost SKU (`XP-Q80K` + `HC-3206`) |
| Single-branch divergence (`FIFO` / cleanup) | Confirmed | Medium | Merge `feat/customer-supplier-profiles` & `chore/ai-slop-cleanup` before `v1.0.2` |

## Launch plan

**Do NOT spend on ads or push `v1.0.1` publicly.** Follow this 6-week gated launch:

1. **Week 1 — Critical Bug & Trust Patch (`v1.0.2`):**
   - Fix `winprint.ps1` in `package.json` `asarUnpack` + `windowsSpooler.js` path resolution (`app.asar.unpacked`).
   - Add `node --test server/test/*.test.js` to `.github/workflows/build-windows-setup.yml`.
   - Merge `feat/customer-supplier-profiles` (`FIFO` + `client_history`) and `chore/ai-slop-cleanup` into `main`, remove 3 `window.prompt()` fallbacks, sync `server/package.json` version.
2. **Week 2 — Anti-Piracy & Minimum Compliance Core:**
   - Implement offline **HWID license activation** + **2-role Owner/Cashier PIN** (cashier ID on every invoice/shift/return) + **append-only invoice lock** (`Avoir`-only reversals) + `electron-updater`.
3. **Week 3 — Real-Hardware QA & Code Signing:**
   - Buy `QA Kit` (`21,000 DZD`: `XP-Q80K` + `HC-3206` + rolls) and `Certum OV` signing (`~18,000 DZD` buffered).
   - Test clean Windows 10/11 install of the actual `.exe`, 20+ Arabic `80mm` receipts, USB scan, real messy `.xlsx` import, USB off-PC backup + restore. Film 2-minute uncut proof video.
4. **Week 4 — Cheap Real-World Validation (Before Full Ad Spend):**
   - Interview **10 real Algerian shop owners** in one beachhead niche.
   - Sign **5–10 Founding Pilot Shops** at **`15,000 DZD`** (`48h` setup guarantee, testimonial consent). Track real setup hours, bugs, and objections.
5. **Week 5 — Channel & A/B Price Test (`45,000 DZD`):**
   - Approach 15 printer/scanner resellers + 10 accounting offices.
   - Run 14-day A/B Meta ad test: `19,000 DZD` self-install vs `24,000 DZD` Done-For-You. Measure real **CAC** and **close rate**.
6. **Week 6+ — Scale Only What Passes:**
   - If CAC `≤ 3,600 DZD`, close rate hits target, and support `≤ 2h/shop` → graduate to `24,000 DZD` flagship (and `29,000 DZD` after `Art. 51 bis` decree compliance review).

_The panel is simulated buyers and the numbers are projections from your inputs. Confirm demand with real customers and costs with real quotes before you spend. Not financial, legal or tax advice._
