# Pricing Strategy — ERP-OTTS-VII (DZD, Dec 2026)

## 1. What Simulated Buyers Said (`Van Westendorp`, N=20, Seed 7)
- **PMC (too cheap to trust):** `9,041 DZD`
- **OPP (least resistance):** `10,035 DZD`
- **IPP (bargain = expensive):** `14,975 DZD`
- **PME (too expensive ceiling):** `24,058 DZD`
- **Acceptable range:** **`9,041 – 24,058 DZD`** (`24,000 DZD` sits **58 DZD below PME**, explaining the 9/20 price rejections on an unproven `v1.0.1` pitch!).
- **Medians:** too cheap `6,000` | bargain `15,000` | getting expensive `28,000` | too expensive `45,000 DZD`.

*Important:* Simulated buyer numbers pick **what to test**, not final proof — and because `v1.0.1` disclosed SmartScreen warning, no Art. 51 bis attestation, no cashier login, and no free trial, buyers heavily discounted willingness-to-pay!

## 2. Competitor Anchors
- Substitutes: `Just a Circle` (`0 DZD`, phone), Excel template (`3,500 DZD`).
- Ouedkniss direct cluster: `8,000 – 15,000 DZD` (`median 12,900 DZD`).
- `DG-STOCK`: `7,500 DZD HT/yr` (`8,925 TTC/yr`, SaaS; lifetime tier higher).
- `Dolibarr` setup: `25,000 DZD` one-time.
- Pro ERP / custom: `35,000 – 65,000 DZD`.
- `Odoo`: `300,000 – 2,000,000 DZD` + foreign currency licenses.

## 3. CFO Margin Check (`unit_economics.py`, 197 licenses/yr base ramp, IFU 0.5%)
- **`12,900 DZD`:** contribution `6,580` (`51.0%`), BE `11.1/mo`, Yr1 op `+418k` (loses `-98k` at conservative volume!).
- **`14,900 DZD`:** contribution `8,580` (`57.6%`), BE `8.5/mo`, Yr1 op `+813k` (loses **`-98k` op / `-248k` after startup** in conservative 90-license ramp!).
- **`19,000 DZD`:** contribution `12,680` (`66.7%`), BE `5.8/mo`, Yr1 op `+1.62M`, payback M5.
- **`24,000 DZD` (recommended post-gate flagship test):** contribution `17,680` (`73.7%`), BE **`4.14/mo`**, Yr1 op **`+2.61M`** (conservative 90u: `+721k` op / `+571k` net, payback M8).
- **`29,000 DZD` (post-Art. 51 bis + Cashier RBAC):** contribution `22,680` (`78.2%`), BE **`3.23/mo`**, Yr1 op `+3.59M` (growth 259u: `+4.99M`).
- **`35,000 DZD` (Done-For-You / multi-station):** contribution `28,680` (`81.9%`), BE `2.55/mo`.

## 4. Recommended Price Ladder (Do NOT Sell Basic @ 19k Beside Pro @ 24k!)
1. **Launch Validation Pilot (first 10–15 real shops ONLY, real testimonial/video condition):** **`15,000 DZD`** (inside `IPP` `14,975 DZD` — ends strictly once 15 pilot slots fill or 45 days pass; no fake "was" anchor!).
2. **Core Flagship — `ERP-OTTS Pro` (single store + LAN + assisted setup + Excel migration + 6mo SLA):** **`24,000 DZD`** (re-test **`29,000 DZD`** once `OV signing + HWID + Owner/Cashier PIN + Art. 51 bis` ship!).
3. **Turnkey Hardware Bundle — `ERP-OTTS Pack Boutique` (Pro + 80mm thermal printer + 2D USB scanner + rolls + setup):** **`54,000 DZD`** *(only with verified wholesale hardware quotes `≤ 18k DZD`! Using retail `XP-Q80K` + `HC-3206` = `21,000 DZD` leaves `23,730 DZD` net contrib; high-end `31,000 DZD` hardware crushes contrib to `13,730 DZD` — below standalone software!)*.
4. **Optional Annual Renewal (Year 2+):** **`8,000 DZD / year`** (Finance Law compliance updates + `electron-updater` + cloud/off-PC backup option + priority WhatsApp SLA).

## 5. Top 3 Verbatim Panel Price Objections
- `"24,000 DZD is way above the 8,000 to 15,000 DZD software I see on Ouedkniss every day, and that is a lot to drop on a v1.0.1 app with no free trial."` (`P001`)
- `"At 24,000 DZD it's way more than the 8,000 to 15,000 DZD POS programs I see on Ouedkniss, and I'm not paying up front before testing it on my own PC with my Excel product list."` (`P005`)
- `"Lowering the price to around 12,000-15,000 DZD payable by BaridiMob or CCP, once a live demo proves the COD tracking and returns workflow is noticeably better than cheaper Ouedkniss tools."` (`P012`/flip summary)

## 6. Real-World A/B Price Test Before Scaling Ads
Run two clean Facebook/WhatsApp landing offers for 14 days each (**45,000 DZD** total split budget): **Offer A at `19,000 DZD` (self-install + demo)** vs **Offer B at `24,000 DZD` (Done-For-You catalog import + template branding + 48h setup guarantee)**. Measure *close rate × contribution*, not clicks.
