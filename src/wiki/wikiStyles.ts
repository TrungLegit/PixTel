/**
 * Idempotent 16-bit PIXTEL Wiki stylesheet injector (`#pixtel-wiki-styles`).
 * Matches root `index.html` / `style.css` dark slate `#0e1320`, stepped pixel borders,
 * and gold/cyan high-contrast accents, with responsive mobile drawer + touch targets.
 */

export const WIKI_STYLE_ELEMENT_ID = "pixtel-wiki-styles";

export const WIKI_CSS = `
:root {
  --wiki-bg: #0e1320;
  --wiki-bg-deep: #070a14;
  --wiki-surface: #151c30;
  --wiki-surface-2: #1b243d;
  --wiki-surface-3: #243052;
  --wiki-border-dark: #060912;
  --wiki-border-mid: #475480;
  --wiki-border-hi: #8fa2d6;
  --wiki-text: #edf2ff;
  --wiki-text-dim: #b8c5e2;
  --wiki-muted: #b8c5e2;
  --wiki-panel-2: #1b243d;
  --wiki-gold: #ffe066;
  --wiki-cyan: #4be8ff;
  --wiki-green: #44ee88;
  --wiki-red: #ff4d6d;
  --wiki-purple: #c266ff;
  --wiki-orange: #ff9922;
  --wiki-sidebar-w: 272px;
  --wiki-topbar-h: 64px;
  --wiki-font: "Be Vietnam Pro", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --wiki-font-pixel: "PixTel Digits", "Pixelify Sans Variable", "Be Vietnam Pro", monospace;
  --wiki-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background: var(--wiki-bg);
  color: var(--wiki-text);
  font-family: var(--wiki-font);
  font-size: var(--fs-base, 14px);
  line-height: 1.55;
}

a {
  color: var(--wiki-cyan);
  text-decoration: none;
}

a:hover {
  color: var(--wiki-gold);
}

button,
input,
select {
  font-family: inherit;
}

.wiki-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background:
    linear-gradient(180deg, rgba(75, 232, 255, 0.04) 0, rgba(14, 19, 32, 0) 220px),
    var(--wiki-bg);
}

/* =========================================================================
   TOP BAR (STICKY)
   ========================================================================= */
.wiki-topbar {
  position: sticky;
  top: 0;
  z-index: 40;
  min-height: var(--wiki-topbar-h);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  background: #0b101c;
  border-bottom: 2px solid var(--wiki-border-mid);
  box-shadow: 0 3px 0 0 var(--wiki-border-dark);
}

.wiki-topbar-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.wiki-menu-btn {
  display: none;
  align-items: center;
  justify-content: center;
  min-width: 42px;
  min-height: 42px;
  padding: 0 10px;
  background: var(--wiki-surface-2);
  color: var(--wiki-text);
  border: 2px solid var(--wiki-border-hi);
  box-shadow: inset -2px -2px 0 0 #0b101c, 2px 2px 0 0 var(--wiki-border-dark);
  font-size: 18px;
  font-weight: 700;
  cursor: pointer;
}

.wiki-logo-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  min-height: 40px;
  background: var(--wiki-surface);
  border: 2px solid var(--wiki-cyan);
  box-shadow: 2px 2px 0 0 var(--wiki-border-dark);
  color: var(--wiki-text);
  font-family: var(--wiki-font-pixel);
  font-weight: 700;
  letter-spacing: 0.5px;
}

.wiki-font-switch {
  display: inline-flex;
  align-items: center;
  border: 2px solid var(--wiki-border-mid);
  background: var(--wiki-surface);
}

.wiki-font-btn {
  min-height: 36px;
  padding: 4px 8px;
  border: none;
  border-right: 1px solid var(--wiki-border-mid);
  background: transparent;
  color: var(--wiki-text-dim);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.wiki-font-btn:last-child {
  border-right: none;
}

.wiki-font-btn.is-active {
  background: #14364a;
  color: var(--wiki-gold);
}

.wiki-logo-badge {
  display: inline-block;
  padding: 1px 6px;
  background: var(--wiki-gold);
  color: #141008;
  font-size: 12px;
  font-weight: 800;
}

.wiki-search-wrap {
  position: relative;
  flex: 1 1 320px;
  min-width: 0;
  max-width: 620px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.wiki-search-box {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  background: var(--wiki-bg-deep);
  border: 2px solid var(--wiki-border-mid);
  box-shadow: inset 2px 2px 0 0 #04060c;
}

.wiki-search-box:focus-within {
  border-color: var(--wiki-cyan);
}

.wiki-search-icon {
  padding: 0 8px 0 10px;
  color: var(--wiki-cyan);
  font-size: 14px;
  pointer-events: none;
}

.wiki-search-input {
  width: 100%;
  min-width: 0;
  min-height: 38px;
  padding: 6px 8px 6px 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--wiki-text);
  font-size: 14px;
}

.wiki-search-input::placeholder {
  color: #7d8bb0;
}

.wiki-kbd {
  margin-right: 6px;
  padding: 2px 6px;
  background: var(--wiki-surface-2);
  border: 1px solid var(--wiki-border-mid);
  color: var(--wiki-text-dim);
  font-size: 12px;
  white-space: nowrap;
}

.wiki-search-clear {
  min-width: 34px;
  min-height: 36px;
  border: 0;
  background: transparent;
  color: var(--wiki-text-dim);
  cursor: pointer;
  font-size: 16px;
}

.wiki-search-clear:hover {
  color: var(--wiki-gold);
}

.wiki-search-cat {
  min-height: 42px;
  padding: 0 8px;
  background: var(--wiki-surface);
  color: var(--wiki-text);
  border: 2px solid var(--wiki-border-mid);
  font-size: 14px;
  cursor: pointer;
}

.wiki-search-results {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 6px);
  max-height: min(65vh, 460px);
  overflow-y: auto;
  background: #101729;
  border: 2px solid var(--wiki-cyan);
  box-shadow: 0 0 0 2px var(--wiki-border-dark), 6px 6px 0 0 #04060d;
  z-index: 60;
}

.wiki-search-results.hidden {
  display: none;
}

.wiki-search-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: #0a0f1d;
  border-bottom: 1px solid var(--wiki-border-mid);
  color: var(--wiki-text-dim);
  font-size: 12px;
}

.wiki-search-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border: 0;
  border-bottom: 1px solid rgba(71, 84, 128, 0.45);
  background: transparent;
  color: var(--wiki-text);
  text-align: left;
  cursor: pointer;
  min-height: 44px;
}

.wiki-search-item:hover,
.wiki-search-item:focus-visible {
  background: var(--wiki-surface-2);
  outline: none;
}

.wiki-search-item-title {
  font-weight: 700;
  color: var(--wiki-text);
  display: block;
}

.wiki-search-item-sub {
  font-size: 12px;
  color: var(--wiki-text-dim);
  display: block;
}

.wiki-topbar-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  max-width: 100%;
}

.wiki-px-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 6px 12px;
  background: var(--wiki-surface-2);
  color: var(--wiki-text);
  border: 2px solid var(--wiki-border-hi);
  box-shadow: inset -2px -2px 0 0 #0d1222, 2px 2px 0 0 var(--wiki-border-dark);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.wiki-px-btn:hover {
  background: var(--wiki-surface-3);
  border-color: #ffffff;
}

.wiki-px-btn:active {
  transform: translate(1px, 1px);
  box-shadow: inset 2px 2px 0 0 #0d1222;
}

.wiki-px-btn.is-cyan {
  border-color: var(--wiki-cyan);
  color: var(--wiki-cyan);
  background: #102a3d;
}

.wiki-px-btn.is-gold {
  border-color: var(--wiki-gold);
  color: var(--wiki-gold);
  background: #2b2311;
}

.wiki-px-btn.is-spoiler-hidden {
  border-color: var(--wiki-gold);
  color: var(--wiki-gold);
  background: #251f10;
}

.wiki-px-btn.is-spoiler-shown {
  border-color: var(--wiki-red);
  color: #ffd0d8;
  background: #361322;
}

/* =========================================================================
   MAIN WORKSPACE (SIDEBAR + CONTENT)
   ========================================================================= */
.wiki-body {
  flex: 1;
  display: flex;
  min-height: 0;
  position: relative;
}

.wiki-sidebar-backdrop {
  display: none;
}

.wiki-sidebar {
  width: var(--wiki-sidebar-w);
  flex-shrink: 0;
  background: #101627;
  border-right: 2px solid var(--wiki-border-mid);
  padding: 14px 12px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
}

.wiki-back-game {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 8px 12px;
  background: #122b3e;
  color: var(--wiki-cyan);
  border: 2px solid var(--wiki-cyan);
  box-shadow: inset -2px -2px 0 0 #091724, 3px 3px 0 0 var(--wiki-border-dark);
  font-weight: 700;
  font-size: 14px;
}

.wiki-back-game:hover {
  background: #193c57;
  color: #ffffff;
}

.wiki-nav-group-label {
  margin: 8px 4px 4px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.8px;
  text-transform: uppercase;
  color: var(--wiki-gold);
}

.wiki-nav-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wiki-nav-link {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 40px;
  padding: 7px 10px;
  background: transparent;
  border: 2px solid transparent;
  color: var(--wiki-text-dim);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.wiki-nav-link:hover {
  background: var(--wiki-surface);
  border-color: var(--wiki-border-mid);
  color: var(--wiki-text);
}

.wiki-nav-link.active {
  background: var(--wiki-surface-2);
  border-color: var(--wiki-gold);
  box-shadow: inset 3px 0 0 0 var(--wiki-gold), 2px 2px 0 0 var(--wiki-border-dark);
  color: var(--wiki-gold);
  font-weight: 700;
}

.wiki-nav-icon {
  width: 22px;
  text-align: center;
  flex-shrink: 0;
}

.wiki-sidebar-foot {
  margin-top: auto;
  padding: 10px;
  background: var(--wiki-bg-deep);
  border: 2px solid var(--wiki-border-mid);
  font-size: 12px;
  color: var(--wiki-text-dim);
}

/* =========================================================================
   MAIN CONTENT AREA
   ========================================================================= */
.wiki-main {
  flex: 1;
  min-width: 0;
  padding: 20px 24px 48px;
  overflow-x: hidden;
}

.wiki-container {
  width: 100%;
  min-width: 0;
  max-width: 1080px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.wiki-breadcrumb {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: var(--wiki-text-dim);
}

.wiki-panel {
  min-width: 0;
  max-width: 100%;
  background: var(--wiki-surface);
  border: 2px solid var(--wiki-border-hi);
  box-shadow:
    inset 0 0 0 2px var(--wiki-border-dark),
    0 0 0 2px var(--wiki-border-dark),
    4px 4px 0 0 #04060d;
  padding: 16px 18px;
}

.wiki-hero {
  background:
    linear-gradient(135deg, rgba(75, 232, 255, 0.12), rgba(255, 224, 102, 0.08) 55%, rgba(194, 102, 255, 0.08)),
    var(--wiki-surface);
  border: 2px solid var(--wiki-cyan);
  box-shadow:
    inset 0 0 0 2px var(--wiki-border-dark),
    4px 4px 0 0 #04060d;
  padding: 20px;
}

.wiki-hero-eyebrow {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 1px;
  color: var(--wiki-cyan);
  text-transform: uppercase;
}

.wiki-hero-title {
  margin: 4px 0 8px;
  font-family: var(--wiki-font);
  font-size: var(--fs-title, 28px);
  font-weight: 800;
  line-height: 1.25;
  color: var(--wiki-gold);
}

.wiki-hero-sub {
  margin: 0;
  color: var(--wiki-text);
  max-width: 72ch;
}

.wiki-stats-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.wiki-stat-box {
  background: var(--wiki-surface-2);
  border: 2px solid var(--wiki-border-mid);
  box-shadow: 2px 2px 0 0 var(--wiki-border-dark);
  padding: 10px 12px;
}

.wiki-stat-val {
  font-family: var(--wiki-font-pixel);
  font-size: var(--fs-xl, 22px);
  font-weight: 800;
  color: var(--wiki-gold);
}

.wiki-stat-lbl {
  font-size: 12px;
  color: var(--wiki-text-dim);
}

.wiki-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 12px;
}

.wiki-card {
  min-width: 0;
  max-width: 100%;
  background: var(--wiki-surface-2);
  border: 2px solid var(--wiki-border-mid);
  box-shadow: inset 0 0 0 1px var(--wiki-border-dark), 3px 3px 0 0 var(--wiki-border-dark);
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-card:hover {
  border-color: var(--wiki-cyan);
}

.wiki-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.wiki-card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--wiki-text);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-card-desc {
  margin: 0;
  font-size: 14px;
  color: var(--wiki-text-dim);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border: 1px solid var(--wiki-border-hi);
  background: var(--wiki-bg-deep);
  color: var(--wiki-text);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.wiki-badge.rarity-common { border-color: #cbd5e1; color: #cbd5e1; }
.wiki-badge.rarity-uncommon { border-color: #4ade80; color: #4ade80; }
.wiki-badge.rarity-rare { border-color: #38b6ff; color: #38b6ff; }
.wiki-badge.rarity-epic { border-color: #c266ff; color: #e2b8ff; }
.wiki-badge.rarity-cursed { border-color: #ff4d6d; color: #ff99ac; }
.wiki-badge.rarity-legendary { border-color: #ff9922; color: #ffe066; }

/* =========================================================================
   SPOILER MASKING & REVEAL
   ========================================================================= */
.wiki-spoiler-card.is-masked {
  border-color: var(--wiki-purple);
  background: #17122b;
}

.wiki-spoiler-veil {
  min-width: 0;
  max-width: 100%;
  padding: 10px 12px;
  background: #0d091c;
  border: 1px dashed var(--wiki-purple);
  color: #e2c9ff;
  font-size: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.wiki-spoiler-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  background: #1d1433;
  border: 2px solid var(--wiki-purple);
  color: #eedcff;
}

.wiki-reveal-btn {
  align-self: flex-start;
  max-width: 100%;
  box-sizing: border-box;
  white-space: normal;
  min-height: 36px;
  padding: 4px 10px;
  background: #2f1b52;
  color: var(--wiki-gold);
  border: 2px solid var(--wiki-purple);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.wiki-reveal-btn:hover {
  background: #422575;
  border-color: var(--wiki-gold);
}

.wiki-spoiler-reveal-btn {
  max-width: 100%;
  white-space: normal;
  text-align: left;
  line-height: 1.35;
  box-sizing: border-box;
  overflow-wrap: anywhere;
  word-break: break-word;
}

/* =========================================================================
   TABLES & MARKDOWN PROSE
   ========================================================================= */
.wiki-table-wrap {
  width: 100%;
  overflow-x: auto;
  border: 2px solid var(--wiki-border-mid);
  background: var(--wiki-bg-deep);
}

.wiki-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.wiki-table th,
.wiki-table td {
  padding: 9px 11px;
  border-bottom: 1px solid rgba(71, 84, 128, 0.55);
  text-align: left;
  vertical-align: top;
}

.wiki-table th {
  background: #121a30;
  color: var(--wiki-gold);
  font-weight: 700;
  white-space: nowrap;
}

.wiki-table tr:hover td {
  background: rgba(36, 48, 82, 0.4);
}

.wiki-notice {
  padding: 12px 14px;
  background: #102038;
  border: 2px solid var(--wiki-cyan);
  color: var(--wiki-text);
  font-size: 14px;
}

.wiki-notice.is-warn {
  background: #2a1d10;
  border-color: var(--wiki-gold);
  color: #fff3c4;
}

/* =========================================================================
   CATALOG & DETAIL COMPATIBILITY CLASSES (#105)
   ========================================================================= */
.wiki-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.wiki-section-header {
  background: var(--wiki-surface);
  border: 2px solid var(--wiki-border-hi);
  box-shadow: inset 0 0 0 2px var(--wiki-border-dark), 3px 3px 0 0 #04060d;
  padding: 14px 16px;
}

.wiki-section-header h1,
.wiki-section-header h2 {
  margin: 0 0 4px;
  color: var(--wiki-gold);
}

.wiki-section-sub {
  margin: 0;
  font-size: 14px;
  color: var(--wiki-text-dim);
}

.wiki-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.wiki-detail-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.wiki-detail-id {
  font-family: var(--wiki-mono);
  font-size: 12px;
  color: var(--wiki-text-dim);
}

.wiki-detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(270px, 100%), 1fr));
  gap: 12px;
}

.wiki-stat-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.wiki-stat-chips > span {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  background: var(--wiki-bg-deep);
  border: 1px solid var(--wiki-border-mid);
  color: var(--wiki-text);
  font-size: 12px;
  font-weight: 600;
}

.wiki-pill-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 30px;
  padding: 3px 9px;
  background: #102a3d;
  border: 1px solid var(--wiki-cyan);
  color: var(--wiki-cyan);
  font-size: 12px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.wiki-pill-link:hover {
  background: #183d57;
  color: #ffffff;
}

.px-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 38px;
  padding: 6px 12px;
  background: var(--wiki-surface-2);
  color: var(--wiki-text);
  border: 2px solid var(--wiki-border-hi);
  box-shadow: inset -2px -2px 0 0 #0d1222, 2px 2px 0 0 var(--wiki-border-dark);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  text-decoration: none;
}

.px-btn:hover {
  background: var(--wiki-surface-3);
  border-color: #ffffff;
  text-decoration: none;
}

.px-btn.sm {
  min-height: 32px;
  padding: 4px 9px;
  font-size: 12px;
}

.px-btn.active {
  border-color: var(--wiki-gold);
  color: var(--wiki-gold);
  background: #2b2311;
}

.wiki-card-top,
.wiki-card-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wiki-card-meta,
.wiki-muted,
.wiki-hint {
  font-size: 12px;
  color: var(--wiki-text-dim);
}

.wiki-empty {
  padding: 14px;
  background: var(--wiki-bg-deep);
  border: 1px dashed var(--wiki-border-mid);
  color: var(--wiki-text-dim);
  font-size: 14px;
}

.wiki-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wiki-subblock {
  padding-top: 8px;
  border-top: 1px solid rgba(71, 84, 128, 0.45);
}

.wiki-list {
  margin: 6px 0;
  padding-left: 18px;
}

.wiki-quote {
  margin: 8px 0;
  padding: 8px 12px;
  border-left: 3px solid var(--wiki-cyan);
  background: var(--wiki-bg-deep);
  color: var(--wiki-text);
}

.wiki-passive,
.wiki-obtain-preview,
.wiki-set-box,
.wiki-skill-box {
  padding: 8px 10px;
  background: var(--wiki-bg-deep);
  border: 1px solid var(--wiki-border-mid);
  font-size: 14px;
}

.wiki-skills-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  gap: 10px;
}

.wiki-badge-exotic { border-color: #ff66c4; color: #ff9ee0; }
.wiki-badge-hidden,
.wiki-badge-spoiler { border-color: var(--wiki-purple); color: #e2c9ff; }
.wiki-badge-seasonal { border-color: var(--wiki-gold); color: var(--wiki-gold); }

.wiki-spoiler-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wiki-spoiler-mask-text {
  color: #d6b8ff;
  font-size: 14px;
}

.wiki-prose {
  font-size: var(--fs-base, 14px);
  line-height: 1.6;
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-prose h1,
.wiki-prose h2,
.wiki-prose h3,
.wiki-prose h4 {
  font-family: var(--wiki-font);
  font-weight: 800;
  color: var(--wiki-gold);
  margin: 1em 0 0.45em;
}

.wiki-prose p,
.wiki-prose li {
  color: var(--wiki-text);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-main code,
.wiki-prose code,
.wiki-changelog-card code,
.wiki-file-chips code,
.wiki-live-page code {
  font-family: var(--wiki-mono);
  background: var(--wiki-bg-deep);
  border: 1px solid var(--wiki-border-mid);
  padding: 1px 5px;
  color: var(--wiki-cyan);
  font-size: 0.9em;
  max-width: 100%;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-prose pre {
  font-family: var(--wiki-mono);
  background: var(--wiki-bg-deep);
  border: 2px solid var(--wiki-border-mid);
  padding: 12px;
  max-width: 100%;
  overflow-x: auto;
}

/* Guides & Markdown prose classes */
.wiki-guides-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: 12px;
}

.wiki-guide-card {
  min-width: 0;
  max-width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  background: var(--wiki-panel-2);
  border: 2px solid var(--wiki-border-mid);
  box-shadow: 0 3px 0 0 #070a14;
  color: var(--wiki-text);
  text-decoration: none;
}

.wiki-guide-card:hover {
  border-color: var(--wiki-cyan);
}

.wiki-guide-card-top,
.wiki-guide-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--wiki-muted);
}

.wiki-guide-cat {
  display: inline-block;
  padding: 2px 8px;
  background: #14364a;
  border: 1px solid var(--wiki-cyan);
  color: #8eeeff;
  font-weight: 700;
}

.wiki-guide-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.wiki-guide-tag,
.wiki-pill {
  display: inline-block;
  padding: 2px 8px;
  background: #1a243d;
  border: 1px solid #4a5a82;
  color: var(--wiki-text);
  font-size: 12px;
}

.md-table-wrap,
.wiki-table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
}

.md-content table,
.wiki-table {
  width: 100%;
  border-collapse: collapse;
  margin: 10px 0;
  font-size: 14px;
}

.md-content th,
.md-content td,
.wiki-table th,
.wiki-table td {
  border: 1px solid var(--wiki-border-mid);
  padding: 8px 10px;
  text-align: left;
}

.md-content th,
.wiki-table th {
  background: #141c30;
  color: var(--wiki-gold);
}

.md-callout {
  padding: 10px 14px;
  margin: 12px 0;
  border-left: 4px solid var(--wiki-cyan);
  background: #132136;
}

.md-callout-tip { border-left-color: var(--wiki-green); background: #102a22; }
.md-callout-warning { border-left-color: var(--wiki-gold); background: #2b2210; }
.md-callout-caution, .md-callout-important { border-left-color: var(--wiki-red); background: #2c141d; }

/* Live pages (Codes, Events, Leaderboard, Changelog) */
.wiki-live-page {
  min-width: 0;
  max-width: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.wiki-page-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  background: var(--wiki-panel-2);
  border: 2px solid var(--wiki-border-hi);
}

.wiki-page-header > div {
  min-width: 0;
  flex: 1 1 220px;
}

.wiki-status-chip {
  display: inline-block;
  padding: 2px 8px;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 700;
  background: #142838;
  border: 1px solid var(--wiki-cyan);
  color: #8eeeff;
}

.wiki-header-actions,
.wiki-shop-meta,
.wiki-task-badges,
.wiki-version-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.wiki-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 8px 14px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  color: var(--wiki-text);
  background: #232d48;
  border: 2px solid var(--wiki-border-hi);
  text-decoration: none;
  cursor: pointer;
}

.wiki-btn-accent {
  background: #154d63;
  border-color: var(--wiki-cyan);
  color: #e6fbff;
}

.wiki-card-grid,
.wiki-milestone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 12px;
}

.wiki-event-task-list,
.wiki-shop-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-left: 0;
  list-style: none;
}

.wiki-event-task,
.wiki-milestone-card,
.wiki-shop-offer {
  min-width: 0;
  max-width: 100%;
  padding: 12px;
  background: var(--wiki-panel-2);
  border: 2px solid var(--wiki-border-mid);
}

.wiki-pill-active {
  background: #123c2c;
  border-color: var(--wiki-green);
  color: #9bf5be;
}

.wiki-pill-claimed {
  background: #2a243d;
  border-color: var(--wiki-purple);
  color: #e6c6ff;
}

.wiki-empty-box {
  padding: 12px 14px;
  background: #141b2e;
  border: 2px dashed var(--wiki-border-mid);
  color: var(--wiki-muted);
  font-size: 14px;
}

.wiki-changelog-filter-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.wiki-changelog-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;
  max-width: 100%;
}

.wiki-changelog-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1 1 200px;
  min-width: 0;
  max-width: 100%;
}

.wiki-changelog-search-field {
  flex: 2 1 260px;
}

.wiki-changelog-field > span {
  font-size: 12px;
  font-weight: 700;
  color: var(--wiki-gold);
}

.wiki-changelog-toolbar input,
.wiki-changelog-toolbar select {
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 8px 10px;
  background: #0c101b;
  color: var(--wiki-text);
  border: 2px solid var(--wiki-border-mid);
  box-shadow: inset 2px 2px 0 0 #04060c;
  font: inherit;
  font-size: 14px;
}

.wiki-changelog-toolbar input::placeholder {
  color: #7d8bb0;
}

.wiki-changelog-toolbar input:focus,
.wiki-changelog-toolbar select:focus {
  outline: none;
  border-color: var(--wiki-cyan);
}

.wiki-filter-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 5px 10px;
  background: var(--wiki-surface-2);
  color: var(--wiki-text-dim);
  border: 2px solid var(--wiki-border-mid);
  box-shadow: 2px 2px 0 0 var(--wiki-border-dark);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.wiki-filter-pill:hover {
  border-color: var(--wiki-cyan);
  color: var(--wiki-text);
  background: var(--wiki-surface-3);
}

.wiki-filter-pill.is-active {
  border-color: var(--wiki-gold);
  color: var(--wiki-gold);
  background: #2b2311;
}

.wiki-changelog-count {
  margin: 0;
}

.wiki-changelog-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  max-width: 100%;
}

.wiki-changelog-card h3 {
  margin: 2px 0 0;
  font-size: 16px;
  color: var(--wiki-gold);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-stage-line,
.wiki-verified-line,
.wiki-handoff-line {
  margin: 0;
  font-size: 14px;
  color: var(--wiki-text-dim);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-bullets {
  margin: 4px 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wiki-bullets li {
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wiki-file-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  max-width: 100%;
}

.wiki-skeleton-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wiki-skeleton-line {
  height: 14px;
  width: 78%;
  background: linear-gradient(90deg, var(--wiki-surface-2) 25%, var(--wiki-surface-3) 50%, var(--wiki-surface-2) 75%);
  border: 1px solid var(--wiki-border-mid);
  opacity: 0.8;
}

.wiki-skeleton-line.is-wide {
  width: 96%;
  height: 18px;
}

.wiki-skeleton-line.is-short {
  width: 52%;
}

/* =========================================================================
   RESPONSIVE MOBILE DRAWER, TOUCH ERGONOMICS & NARROW PORTRAIT
   ========================================================================= */
@media (max-width: 960px) {
  .wiki-menu-btn {
    display: inline-flex;
    min-width: 44px;
    min-height: 44px;
  }

  .wiki-logo-link {
    min-height: 44px;
  }

  .wiki-sidebar {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 80;
    width: min(84vw, 300px);
    transform: translateX(-105%);
    transition: transform 0.16s steps(4, end);
    box-shadow: 6px 0 0 0 rgba(4, 6, 13, 0.85);
  }

  .wiki-shell.nav-open .wiki-sidebar {
    transform: translateX(0);
  }

  .wiki-shell.nav-open .wiki-sidebar-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(4, 6, 13, 0.72);
    z-index: 75;
  }

  .wiki-main {
    padding: 14px 12px 36px;
  }

  .wiki-topbar {
    padding: 8px 10px;
  }

  .wiki-search-wrap {
    order: 3;
    flex: 1 1 100%;
    min-width: 0;
    max-width: 100%;
  }

  .wiki-search-input {
    min-height: 44px;
    font-size: 16px;
  }

  .wiki-search-clear {
    min-width: 44px;
    min-height: 44px;
  }

  .wiki-search-cat {
    min-height: 44px;
    font-size: 16px;
  }

  .wiki-font-btn {
    min-height: 44px;
  }

  .wiki-px-btn,
  .wiki-btn,
  .wiki-filter-pill {
    min-height: 44px;
  }

  .wiki-changelog-toolbar input,
  .wiki-changelog-toolbar select {
    min-height: 44px;
    font-size: 16px;
  }

  .wiki-kbd {
    display: none;
  }
}

@media (max-width: 540px) {
  .wiki-topbar {
    gap: 8px;
    padding: 8px 10px;
  }

  .wiki-topbar-brand {
    flex: 1 1 auto;
    min-width: 0;
    max-width: 100%;
  }

  .wiki-topbar-controls {
    flex: 1 1 100%;
    margin-left: 0;
    flex-wrap: wrap;
    justify-content: flex-start;
    gap: 6px;
    max-width: 100%;
  }

  .wiki-font-btn {
    min-height: 44px;
    padding: 4px 8px;
    font-size: 12px;
  }

  .wiki-px-btn {
    min-height: 44px;
    padding: 6px 10px;
    font-size: 12px;
    max-width: 100%;
  }

  .wiki-search-box {
    flex: 1 1 0;
    min-width: 0;
  }

  .wiki-search-cat {
    width: 126px;
    max-width: 38%;
    min-width: 0;
    min-height: 44px;
    font-size: 16px;
  }

  .wiki-grid,
  .wiki-guides-grid,
  .wiki-card-grid,
  .wiki-milestone-grid,
  .wiki-detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .wiki-changelog-toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .wiki-changelog-field,
  .wiki-changelog-search-field {
    flex: 1 1 auto;
    width: 100%;
  }
}
`;

/**
 * Injects `#pixtel-wiki-styles` once into `<head>` (or fallback container) idempotently.
 */
export function ensureWikiStyles(doc: Document = document): HTMLStyleElement {
  const existing = doc.getElementById(WIKI_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (existing) return existing;

  const styleEl = doc.createElement("style");
  styleEl.id = WIKI_STYLE_ELEMENT_ID;
  styleEl.textContent = WIKI_CSS;
  const target = doc.head ?? doc.body ?? doc.documentElement;
  target?.appendChild(styleEl);
  return styleEl;
}
