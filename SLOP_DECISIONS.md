# AI Slop Decisions Log — ERP-OTTS-VII

Date: 2026-12-26
Base branch: `feat/pos-redesign` (`25f1562`)
Working branch: `chore/ai-slop-cleanup`
Skill: `ai-slop-inspector` (v2)

> Constraint: Keep the existing Design System, all 5 Themes (`index.css`), self-hosted fonts (`Thmanyah`, `Vend Sans`), brand identity, RTL/Arabic layout, and business logic intact. Remove AI slop only, pairing every removal with a functional replacement.

| ID | Decision | Scope | Date | Notes |
|---|---|---|---|---|
| `S01` | نديروها | `server/src/controllers/dashboardController.js`, `client/src/pages/Dashboard.jsx` | 2026-12-26 | Return `null` instead of fake `+100%` delta when previous period total is `0`; show `"جديد"` or omit delta. |
| `S02` | نديروها | `client/src/index.css` | 2026-12-26 | Raise neutral `--input` & `--border` contrast alpha (target `>= 3:1` on inputs) without changing brand colors; fix Apple Light `muted-foreground` on `muted` and Royal Dark primary button text contrast. |
| `S03` | نديروها | Operational screens (`client/src/pages/*` except `AuthPage.jsx`, `client/src/components/*`) | 2026-12-26 | Remove decorative icons from secondary/text buttons, form `<label>`s, and `<h1>-<h4>` headings. Keep crisp `strokeWidth={1.75}` icons only for sidebar nav, icon-only controls (`aria-label` + tooltip), status indicators, and 1 primary CTA per view. |
| `S04` | نديروها | `Dashboard.jsx`, `Reports.jsx`, `InvoiceTemplatesPanel.jsx`, `ReturnModal.jsx`, `InvoicesFolderOnboardingModal.jsx` | 2026-12-26 | Remove tinted/bordered icon wrapper boxes (`h-10 w-10 rounded-xl bg-accent border`); replace with plain typography or clean bare `16-20px` icon only where meaningful. |
| `S05` | نديروها | `Layout.jsx`, operational pages & modals | 2026-12-26 | Tighten work-screen spacing (`lg:p-5`, card `p-4`, compact table cells `px-3.5 py-2.5`, `gap-3`/`gap-4`). Keep airy spacing for empty states and `AuthPage`. |
| `S06` | نديروها | Modals & panels (`CheckoutModal`, `CustomerModal`, `SupplierModal`, `CustomDocumentEditorModal`, `AccountantPanel`, etc.) | 2026-12-26 | Flatten nested bordered tinted boxes (`bg-muted/30-60 border`) inside cards/modals into spacing + subtle `border-t`/`border-b` section dividers and headings. |
| `S07` | نديروها | `lib/ui.js`, `GlowButton.jsx`, operational components & pages | 2026-12-26 | Unify radii strictly to existing theme tokens (`var(--radius-card)`, `var(--radius-control)`). Reserve `rounded-full` strictly for avatars, numeric counters, and status dots. |
| `S08` | نديروها | `client/src/components/pos/PosTotalCard.jsx` | 2026-12-26 | Remove decorative top `h-1 bg-primary` accent bar; rely on hairline border and big tabular total. |
| `S09` | نديروها بطريقة أخرى | `AppearanceTab.jsx` (keep `AuthPage.jsx`) | 2026-12-26 | Replace `Sparkles` in `AppearanceTab.jsx` with `Palette`. Keep `AuthPage.jsx` untouched per user decision. |
| `S10` | نديروها | `Dashboard.jsx`, `POS.jsx`, `lib/ui.js`, `animated-sidebar.tsx` | 2026-12-26 | Replace pulsing `<Box>` icon with quiet spinner/skeleton; cap elevation at 2 levels (`--shadow-card` + `shadow-md` for floating popovers/modals); use solid `bg-card/95` + hairline border on POS mobile sticky bar. |
| `S11` | نديروها | Interactive UI (`client/src` excluding `InvoiceTemplateRenderer.jsx` thermal `80mm` print templates) | 2026-12-26 | Raise interactive micro-text (`text-[10px]` / `text-[11px]`) to minimum `text-xs` (`12px`). |
| `S12` | نديروها | `Layout.jsx`, `SettingsContext.jsx`, `server/src/utils/fiscal.js`, `GeneralTab.jsx`, `ar/fr/en.json`, dead files/fonts | 2026-12-26 | Change `"التنبيهات الذكية"` to `"التنبيهات"`, simplify palette subtitle, remove dead `quickDirectSale` toggle, delete unused `CustomerDrawer.jsx`, `ImportCsvModal.jsx`, and unused italic font files (`vend-sans-italic-*.woff2`). |
| `S13` | غير مشمول حالياً | `Dashboard.jsx` uniform KPI card rows | 2026-12-26 | Deferred; outside approved scope for this cleanup pass. |
| `KEEP` | نخليوها | `AuthPage.jsx`, `index.css` brand palettes & fonts, `InvoiceTemplateRenderer.jsx` thermal print | 2026-12-26 | Explicitly preserved as approved by user. |
| `I01` | نديروها | Installer mockup & upcoming NSIS assets | 2027-01-02 | Raise interactive control borders to `#7B8D82` (`3.22:1` on `#F7F5EF`, up from `1.42:1`). |
| `I02` | نديروها | Installer mockup sidebar & header | 2027-01-02 | Remove decorative `Growth Lime` bars; keep `Growth Lime` strictly inside the official 59.5° logo mark (`<= 3%`). Use `1px` `#1F5A3A` divider. |
| `I03` | نديروها | Installer mockup badges & dots | 2027-01-02 | Remove pill badge (`نظام أوفلاين متكامل`), redundant welcome chip, and decorative footer/info dots; use plain metadata (`x64 · v1.0.6`). |
| `I04` | نديروها | Installer mockup Welcome/Directory/Finish | 2027-01-02 | Flatten nested cards, tinted checkmark circles, and tinted SQLite box into hairline `border-t`/`border-b` list dividers and clean prose. |
| `I05` | نديروها | Installer mockup header & progress bar | 2027-01-02 | Replace gradient header with solid `Forest Deep #0F2A1D` and animated striped progress bar with solid `Canopy Green #1F5A3A`. |
| `I06` | نديروها | Installer mockup sidebar scrim | 2027-01-02 | Apply uniform dark scrim (`rgba(15,42,29,0.80–0.92)`) over real POS screenshot for crisp AAA legibility (`11.05:1` on `#0F2A1D`). |
| `I07` | نديروها | Installer mockup copy & micro-text | 2027-01-02 | Remove exclamation marks (`!`) and enforce `12px` minimum text size across all screens including comparison preview. |
| `I08` | نديروها | Installer mockup radii | 2027-01-02 | Unify radii strictly to `8px` (window/panels) and `4px` (buttons/inputs/progress bar). |

