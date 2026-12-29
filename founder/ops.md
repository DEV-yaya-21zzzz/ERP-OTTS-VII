# Operations Plan & Risk Register — ERP-OTTS-VII

## Day-1 Operating Stack & Suppliers
- **Build & Distribution:** GitHub Actions (`build-windows-setup.yml` — add `node --test server/test/*.test.js` gate!), signed NSIS `.exe` (`Certum OV` ~$99/yr), `electron-updater` feed, offline HWID license generator + cloud activation API (small VPS ~`3,500 DZD/mo`).
- **Hardware Bundle Suppliers (Verify wholesale before quoting!):** Local Algiers/El Eulma/Dar El Beida importers for `Xprinter XP-Q80K` / `SPRT 80mm` (`retail 10k–14.9k DZD`) and `Hennex HC-3206` USB 2D scanners (`retail 4.9k DZD`). Shipping via **Yalidine / ZR Express** (`avg 869 DZD`, `dropdz.space` 2026).
- **Payments:** **BaridiMob / CCP / Bank Transfer** for digital licenses; **COD** only for physical USB boxes or hardware bundles (confirm deposit to prevent uncollected parcel returns!).
- **Support Workflow:** Dedicated WhatsApp Business line (hours e.g. Sat–Thu `09:00–18:00`, target `<4h` response), AnyDesk remote install checklist (15–30 min SOP), FAQ short videos (Arabic, 60s each) so repeat questions drop below 1.5h/customer.
- **Permits & Legal Checks (Verify with Algerian Accountant/Lawyer):** `ANAE` Auto-Entrepreneur card (check eligible activity code for software licensing!) vs. `CNRC` commercial/services register (`IFU 5%/12%` vs `0.5%`, `CASNOS`, `G12` declaration), `Law 18-07` personal data notice (if cloud backup added), and **Law 25-17 (`Art. 51 bis CTCA`)** implementing decrees as published in Official Gazette.

## Top Risk Register
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| USB piracy / Ouedkniss resale | Very High | Fatal | Offline HWID activation + signed license before sale #1 |
| `winprint.ps1` crash inside `app.asar` | High (Confirmed Bug) | Fatal | Add to `asarUnpack` + resolve `app.asar.unpacked` + real Windows QA |
| `Law 25-17` Jan 2027 compliance exposure | High | High | No false claim; build sealing + 2-role PIN + legal review |
| SmartScreen uninstall bounce | High | High | OV Code Signing + 3-step visual install card + AnyDesk onboarding |
| Support overload on one-time fee | Medium | High | 6-mo SLA cap + 60s video library + paid `8,000 DZD/yr` renewal |
| Hardware bundle margin squeeze | Medium | Medium | Quote wholesale first; lock low-cost SKU (`XP-Q80K` + `HC-3206`) |
| Single-branch divergence (`FIFO` / cleanup) | Confirmed | Medium | Merge `feat/customer-supplier-profiles` & `chore/ai-slop-cleanup` before `v1.0.2` |
