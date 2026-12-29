# Board of Directors Summary — ERP-OTTS-VII (v1.0.1)

**Vote: 0 FUND · 3 FUND IF · 0 PASS** | **Average Score: `4.3 / 10`** (`Offers`: `4/10`, `Monopoly`: `4/10`, `Product`: `5/10`)

*Note: Per `founder-board` rules, each member applied one published framework independently (Offers, Monopoly, Product) in isolated context without speaking as or quoting the authors.*

## Risks Raised by More Than One Member (Top Priority)
1. **Zero anti-piracy / HWID licensing (3/3 members):** An unprotected `112.9 MB` `.exe` destroys the price ceiling and enables unlimited USB copying/Ouedkniss reselling at `3,000–5,000 DZD`.
2. **Untested real hardware & broken packaged thermal print seam (3/3 members):** Zero real Windows PC / `80mm` printer / USB scanner / `.xlsx` QA, **PLUS** `package.json` omits `server/src/print/winprint.ps1` from `asarUnpack` while `windowsSpooler.js:7` passes `__dirname/winprint.ps1` to external `powershell.exe`.
3. **Jan 1, 2027 Law 25-17 (`Art. 51 bis CTCA`) compliance gap (3/3 members):** Missing invoice immutability/sealing, 6–10 yr retention proof, publisher attestation (`تعهّد مُعدّ البرنامج`), and draft LF 2027 `500,000 DA` penalty risk.
4. **Single-admin login & unmerged trust branches (3/3 members):** `DECISIONS.md` Q4 cut cashier accounts (no attribution vs. Decree `09-110` Art. 17), while `feat/customer-supplier-profiles` (`FIFO`/`client_history`) and `chore/ai-slop-cleanup` remain unmerged outside `v1.0.1` `main`, and CI skips `node --test server/test/*.test.js`.
5. **Windows SmartScreen warning & no auto-updater (3/3 members):** Unsigned installer greets buyers with "Unknown publisher", and missing `electron-updater` turns every patch into a manual WhatsApp transfer.
6. **Feature sprawl / no single beachhead niche (3/3 members):** Pitching supérettes, phone shops, wholesale, and COD simultaneously collides head-on with `SmartStock`/`DS SOFTWARE`/`IZI-Shop`, `DG-STOCK`, and `Almawarid`.

## Disagreements Preserved
- **Offers** views `ERP-OTTS-VII`'s strongest upside in **doubling down on a high-ticket Done-For-You Hardware + Compliance stack** (`35k–54k DZD`) once proven, arguing the `19k DZD` Basic tier cannibalizes margin.
- **Monopoly** warns even a great Hardware Bundle fails without a **repeatable non-ad channel** (accountants / hardware resellers) and a true **10x secret / durable moat** against `Almawarid` (which already leads on free tier + `CNAS` + `DGI 05-468`).
- **Product** demands **cutting 70% of visible complexity** (focusing on 2 spotless templates instead of 25+, hiding secondary modules behind toggles) *before* thinking about scaling or pricing up.

## Merged Conditions Checklist (Gate Before Paid Ads / Public Launch)
- [ ] **P0-1:** Fix `winprint.ps1` `asarUnpack` + `app.asar.unpacked` resolution in `windowsSpooler.js`, run real-hardware QA (`80mm` printer, USB 2D scanner, messy `.xlsx`), record 2-min uncut proof video.
- [ ] **P0-2:** Ship offline-compatible **license activation + HWID binding** with WhatsApp PC-replacement flow.
- [ ] **P0-3:** Merge `feat/customer-supplier-profiles` (`FIFO`/`client_history`) and `chore/ai-slop-cleanup` into `main`, remove 3 `window.prompt()` fallbacks, add `node --test server/test/*.test.js` to `build-windows-setup.yml`.
- [ ] **P0-4:** Add minimal **2-role Owner/Cashier PIN** (cashier attribution on every invoice/void/shift) + **append-only / sealed invoices** (`Avoir`-only reversals) + legal review of `Art. 51 bis` before any TVA compliance claim.
- [ ] **P1-1:** Purchase **OV Code Signing** (`Certum` ~$99/yr) + add `electron-updater` (backup-first updates) + 3-step visual install guide.
- [ ] **P1-2:** Choose **ONE beachhead vertical** (e.g., COD + semi-wholesale OR retail supérettes), elevate 2 spotless templates, and run **5–10 paid pilot installs** + 10 interviews before spending full ad budget.
- [ ] **P1-3:** Test **1 non-ad distribution channel** (local thermal-printer resellers or accounting offices) and verify wholesale hardware margins before selling the `54,000 DZD` bundle.

## Strongest Version of This Business
Instead of selling an unprotected `24,000 DZD` generalist `.exe` against `8k–15k DZD` Ouedkniss scripts, the strongest version of **ERP-OTTS-VII** is a **hardware-verified, HWID-licensed, Art. 51 bis-ready Done-For-You Counter System** launched through **one narrow beachhead** (Arabic-first wholesale/semi-wholesale + COD merchants who outgrow Excel/Just a Circle and reject Odoo's 300k–2M DZD complexity), paired with local printer/scanner resellers and accountants so switching costs, sealed fiscal records, and assisted onboarding justify `29,000–54,000 DZD` instead of competing in a race to the bottom.
