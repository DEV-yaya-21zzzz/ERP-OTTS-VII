# Impeccable Technical UI/UX & Source Audit — ERP-OTTS-VII

- **Tool:** `pbakaus/impeccable` `4.13.22` (`engine 0.1.57`) — saved in repo at [`.agents/skills/impeccable/`](../.agents/skills/impeccable/)
- **Date:** 2026-12-29
- **Scope:** `client/src/` (`74` files, `26,025` lines), `brand-kit/src/`, `client/dist/` (live rendered scan), `client/public/fonts/`, `docs/`, `server/src/`, `electron/`
- **Commands executed:**
  - `.agents/skills/impeccable/scripts/impeccable detect --json client/src` (`EXIT=2`, `1` warning)
  - `.agents/skills/impeccable/scripts/impeccable detect --json brand-kit/src` (`EXIT=0`, `0` findings)
  - `.agents/skills/impeccable/scripts/impeccable detect --json http://127.0.0.1:4174` (`EXIT=2`, `1` warning — live rendered DOM on `client/dist`)

---

## Audit Health Score

| # | Dimension | Score | Key Finding |
|---|-----------|-------|-------------|
| 1 | Accessibility | **2 / 4** | 24 `<div/span/li onClick>` backdrops/controls without `role=` / keyboard focus semantics; 6 `<img>` tags missing inline `alt=` check (verify spread props); `prefers-reduced-motion` IS properly handled in 3 key stylesheets. |
| 2 | Performance | **3 / 4** | Zero `console.log`; `vite build` succeeds cleanly in 2.3s with lazy route splitting, **but** main bundle `index` is `632.6 kB` (`>500 kB` Vite warning), `chart` chunk is `423 kB`, and `client/public/fonts/` still carries `329 KB` of unused legacy fonts (`thmanyah.otf` + 4 `vend-sans-*.woff2`). |
| 3 | Theming | **3 / 4** | Solid token architecture (`OTTS Groupe` Mist/Forest/Canopy/Lime + OLED Dark + 4 compatible themes), **but** `122` hardcoded `#RRGGBB` hex values across `10` JSX/TSX files (concentrated in `SettingsContext.jsx` swatches, `PrintLabelsTab.jsx`, and `InvoiceTemplateRenderer.jsx`). |
| 4 | Responsive & RTL | **3 / 4** | Clean RTL-first layout using logical Tailwind classes mostly, **but** `12` physical directional Tailwind classes (`animated-sidebar.tsx` ×7, `FloatingMiniRail.jsx` ×2) and `3` physical CSS directional properties (`PrintInvoiceModal.css:651` `border-left` / `border-radius: 0 10px 10px 0`). |
| 5 | Implementation Integrity | **3 / 4** | Impeccable verified **0 true AI slop errors** (both flagged rules verified as intentional/false positives), **but** found `1` dead component (`ImportCsvModal.jsx`), `15` oversized files (`≥600` lines, led by `POS.jsx` at `1,841` lines), `3` `window.prompt()` web-fallback dialogs, and `18 MB` of `docs/` assets that must be excluded from `Setup.exe`. |
| **Total** | | **14 / 20** | **Good (Weak Dimensions — capped at Good; ready for targeted Cleanup & Polish before Setup.exe)** |

---

## Implementation Integrity Verdict

**PASS (with cleanup items).**  
ERP-OTTS-VII expresses a coherent, product-specific design system anchored in **OTTS Groupe `DESIGN_SYSTEM.md v1.0.0`** (`Option 03` slanted `59.5°` monolith logo, `Rubik` + `Archivo` offline fonts, zero-stroke solid sidebar icons, and clean `Mist`/`Forest`/`OLED` surfaces).

### Impeccable Deterministic Detector Results (Verified in Context)

| Target | Rule | Location | Verdict |
|--------|------|----------|---------|
| `client/src` | `[side-tab]` `border-left: 1px solid rgba(255, 255, 255, 0.24)` | `client/src/components/PrintInvoiceModal.css:651` | **False Positive on `side-tab`** (it's a split-button divider), **Real RTL polish item** (should use `border-inline-start` + logical corner radii). |
| `client/dist` (live DOM) | `[cream-palette]` `rgb(247, 245, 239)` on `body` | `http://127.0.0.1:4174` (`#F7F5EF` Mist) | **Intentional Brand Color** (`OTTS Groupe` official Mist background — NOT AI reflex). |
| `brand-kit/src` | *(all 63 rules)* | `brand-kit/src/` | **Clean — 0 findings (`EXIT=0`).** |
| `client/index.html` | *(all rules)* | `client/index.html` | **Clean — 0 findings (`EXIT=0`).** |

---

## Detailed Findings by Severity

### P1 — Major (Fix before final `Setup.exe` release)

1. **[P1] Dead / Unused Legacy Files & Fonts Bloating Repo and Dist**
   - **Locations:**
     - `client/public/fonts/thmanyah.otf` (`240 KB`) — zero code references left after switch to `Rubik`.
     - `client/public/fonts/vend-sans-*.woff2` (`4` files, `89 KB`) — zero code references left after switch to `Archivo`.
     - `client/src/components/ImportCsvModal.jsx` (`7,755 bytes`) — **never imported anywhere** in `client/src` or `server/src`.
     - `docs/screenshots/Screenshot_103.png`, `104`, `106`, `107`, `108` — legacy pre-redesign neon UI screenshots (only `Screenshot_105.png` is referenced in `README.md`).
   - **Category:** Implementation Integrity / Performance
   - **Impact:** Unnecessary files copied into `client/dist/` and final installer payload.
   - **Recommendation:** Delete unused fonts (`thmanyah.otf`, `vend-sans-*.woff2`), remove or archive `ImportCsvModal.jsx`, remove unused legacy screenshots, update `README.md` line 150 (`Thmanyah` → `Rubik` + `Archivo`), and exclude `docs/`, `brand-kit/`, `audit/` from the Electron/Setup builder `files` whitelist.

2. **[P1] Interactive Modal Backdrops & Containers Using `<div onClick>` Without Keyboard/ARIA Semantics**
   - **Locations (`24` occurrences):** `BarcodePrintModal.jsx:64`, `CommandPaletteModal.jsx:139`, `ConfirmDialog.jsx:32`, `CustomerDrawer.jsx:127`, `CustomerModal.jsx:70`, `ProductFormModal.jsx:572`, `PurchaseOrderModal.jsx:90`, `QuickProductModal.jsx:73`, `ReturnModal.jsx:133`, `ShiftModal.jsx:96`, `StockAdjustModal.jsx:48`, `StockLedgerDrawer.jsx:43`, `SupplierModal.jsx:54`, `ManagerConfirmModal.jsx:53`, and others.
   - **Category:** Accessibility (A11y)
   - **Impact:** Screen readers and keyboard-only users lack proper `role="dialog"`, `aria-modal="true"`, and focus semantics on several modals/backdrops.
   - **Recommendation:** Add `role="dialog" aria-modal="true"` on modal panels, `role="presentation"` on backdrop click divs, and ensure `Escape` closes every modal consistently.

### P2 — Minor (Recommended Polish Pass)

3. **[P2] Physical Directional Properties in RTL App (`12` Tailwind + `3` CSS)**
   - **Locations:**
     - `client/src/components/PrintInvoiceModal.css:651` (`border-left`, `border-radius: 0 10px 10px 0`)
     - `client/src/components/ui/animated-sidebar.tsx` (`7` occurrences)
     - `client/src/components/sidebar/FloatingMiniRail.jsx` (`2` occurrences)
     - `client/src/components/reports/InvoiceTemplatesPanel.jsx` (`1`)
     - `client/src/components/reports/TemplateCustomizerModal.jsx` (`1`)
     - `client/src/components/ui/edge-blur-carousel.tsx` (`1`)
   - **Category:** Responsive & RTL Design
   - **Recommendation:** Convert directional borders/paddings/margins to logical CSS (`border-inline-start`, `ms-`/`me-`, `ps-`/`pe-`, `border-start-end-radius`) where safe, keeping `translateX` centering untouched.

4. **[P2] Main Vite Bundle Exceeds 500 kB (`632.6 kB`)**
   - **Location:** `client/dist/assets/index-*.js` (`632.6 kB`, gzip `201 kB`) + `chart-*.js` (`423 kB`)
   - **Category:** Performance
   - **Recommendation:** Add `manualChunks` in `client/vite.config.js` to separate `react-vendor`, `motion`, and `i18n` chunks for faster cold startup in Electron.

5. **[P2] Native `window.prompt()` Fallbacks in Folder Pickers (`3` places)**
   - **Locations:** `AuthPage.jsx:380`, `PrintInvoiceModal.jsx:695`, `PrinterTab.jsx:103`
   - **Category:** Implementation Integrity / UX
   - **Impact:** Browser-native `window.prompt` looks out of place if Electron's native folder picker is unavailable (e.g., LAN web browser access).
   - **Recommendation:** Replace with a clean inline text input inside the existing modal/card when `unsupportedNativePicker` is returned.

### P3 — Polish (Optional Future Refactoring)

6. **[P3] Oversized Files (`15` files ≥ `600` lines)**
   - **Top 5:** `POS.jsx` (`1,841`), `PrintInvoiceModal.jsx` (`1,274`), `animated-sidebar.tsx` (`1,151`), `edge-blur-carousel.tsx` (`905`), `Products.jsx` (`807`).
   - **Impact:** Harder to maintain in future updates; does not block packaging.

7. **[P3] Hardcoded Hex Colors in Printable Labels & Invoice Templates (`122` total)**
   - **Locations:** `SettingsContext.jsx` (`50`, expected — palette swatch definitions), `PrintLabelsTab.jsx` (`25`, thermal/poster templates), `InvoiceTemplateRenderer.jsx` (`21`, static PDF-like print templates), `CustomerDisplay.jsx` (`9`).
   - **Recommendation:** Only tokenize `CustomerDisplay.jsx` (`9` hex values) so it responds cleanly to active palette switches; keep print/swatch hexes intentional.

8. **[P3] Explicit `alt` Attribute Verification on `6` `<img>` Tags**
   - **Locations:** `Sidebar.jsx:112`, `InvoiceTemplateRenderer.jsx:271`, `StoreTab.jsx:47`, `edge-blur-carousel.tsx:762`, `AuthPage.jsx:260`, `POS.jsx:937` (regex flagged multi-line `<img\n  alt="..." />` — verify each renders non-empty `alt`).

---

## Positive Findings

- **Zero `console.log` statements** in `client/src/`.
- **Zero `eval()` / `new Function` / `dangerouslySetInnerHTML`** across `client/src/`, `server/src/`, and `electron/`.
- **`brand-kit/src/` passes Impeccable with 0 warnings / 0 errors.**
- **`oxlint` passes with 0 errors and 0 warnings** across 73 files.
- **`prefers-reduced-motion` is respected** in `index.css`, `PrintInvoiceModal.css`, and `edge-blur-carousel.tsx`.
- **Single-file self-hosted offline fonts (`Rubik` + `Archivo`)** eliminate external font CDN dependencies for offline POS reliability.
- **No `ai-color-palette`, no `gradient-text`, no `dark-glow`, no `pulsing-dot`, no `overused-font`** detected anywhere in the codebase.

---

## Recommended Next Actions (Step 2 Cleanup → Step 3 Setup.exe)

1. **[P1] Cleanup unused files & stale fonts:** Remove `thmanyah.otf`, `vend-sans-*.woff2`, `ImportCsvModal.jsx`, and unused legacy screenshots (`Screenshot_103/104/106/107/108`), and update `README.md` font line.
2. **[P2] Fix RTL split-button divider:** Update `PrintInvoiceModal.css:651` to logical `border-inline-start` and logical corner radii.
3. **[P2] Optimize Vite chunk splitting:** Configure `build.rolldownOptions.output.codeSplitting` in `client/vite.config.js`.
4. **[P1/P2] Accessibility polish pass:** Add `role="dialog"` / `aria-modal="true"` on custom modals and replace the 3 `window.prompt` fallbacks when ready.
5. **Step 3 — Windows `Setup.exe` Packaging:** Configure `electron-builder` (NSIS installer) with our new Option 03 `app.ico`, excluding `docs/`, `brand-kit/`, `audit/`, and `.agents/`.
