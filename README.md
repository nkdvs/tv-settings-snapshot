# nkdvs — Settings Snapshot

A Chrome MV3 side-panel extension for TradingView. It saves the settings shown in an indicator or
strategy settings window as a CSV snapshot, restores a snapshot into that window, and keeps named
presets locally with optional Strategy Tester results.

## Build

```powershell
npm install
npm run build
```

`npm run build` writes the loadable extension to `extension/`. In Chrome, open
`chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `extension/`.
The toolbar icon opens the side panel.

## Brand mark

`public/brand/NK-Logo-Web.png` (or `.jpg`/`.webp`) is the single brand source. `npm run build`
renders `extension/brand/nk-logo.png` at 256 px for the header lockup and regenerates all four
toolbar icons — `icon16.png`, `icon32.png`, `icon48.png`, `icon128.png` — from the same file. An
opaque badge has its exterior black box converted to real alpha (border-seeded fill plus one feather
pass), so the mark floats over the header glow; the toolbar icons place the transparent mark on a
dark rounded tile. The panel's glow art lives in `public/brand/header-bg-glow.png` and is copied to
`extension/brand/header-bg-glow.png` by the same build; `#shell::before` paints it from the top and
masks it to transparent behind the header, tab bar and first cards.

## Use

- **Import / Export** — reads the open settings window, downloads a `Name,Value` CSV, or loads a CSV
  back into the window. Import only fills the fields; click OK on the chart to apply.
- **Presets** — saves the current settings locally, with tags, pinning, filtering, diffs and optional
  tester results. Script, search and sort live in a collapsed **Filter & Sort** card that reports how
  many filters are narrowing the list. Each row stays compact: a header band with the title, the
  `net % | max DD %` capsule and the expand/overflow controls; a strip with the script, fixed-order
  coloured tags and Apply / Diff; and a drawer with the five-metric well (Total P&L and drawdown
  amounts are compacted to `K`, and every figure keeps its exact raw text in a tooltip). **Diff** and
  **✎** open their card directly under the row they belong to, one at a time. Total P&L and drawdown
  are stored as an amount and a percentage separately; a preset saved before that split is migrated
  on load. A preset takes at most three tags.
- **Work with nkdvs** (home tab, bottom card) — a customer CTA card with its own obsidian surface, a
  flush angled header tab, a stacked gold `</>` mark and a corner-anchored golden flare (it does not
  reuse the header glow art). **Customize**, **Request New** and **Feedback** expand a mail form
  (Your email → Subject → Message) seeded with a kick-start draft for that intent; clicking the
  active button again collapses the form. The draft opens in the mail client addressed to
  `nksoft.inc@gmail.com`, or the blue Telegram button opens `@nkdvs`. Client-side spam controls: a
  honeypot field, a short dwell before sending, a one-a-minute cooldown, email/subject/message
  validation and hard length caps.
- **Settings** (gear) — the **Dialog quick buttons** toggle (Export / Import CSV inside TradingView's
  settings window, on by default, stored as `dialogShortcutsEnabled`), capture defaults, default sort
  and storage backup.
- **Dialog quick buttons** — a secondary shortcut inside the settings dialog footer: two 50 px icon
  buttons (Export CSV / Import CSV) in a closed Shadow DOM host inserted right of the Defaults
  button. Export downloads the same `.csv` snapshot; Import fills the open dialog without pressing
  OK and shows `Filled N · Click OK` in a badge that clears after 3 seconds. Switching the Setting
  off removes the host and disconnects the observer, leaving zero trace on the page.
- **Contact** (envelope) — opens a mail draft to `nksoft.inquiries@gmail.com` with a feedback subject.

Presets and preferences saved under the previous brand's storage keys are carried over to the
`nkdvs` keys once on load, then the legacy keys are removed.

Every action is active by default and reads the chart on click. With no settings window open the
panel warns in place instead of disabling anything; nothing is polled and nothing is submitted
automatically. The content script injects no global stylesheet or window: its only page node is the
closed Shadow DOM dialog host, mounted only while `dialogShortcutsEnabled` is on.

## Verify

```powershell
npm run typecheck
npm test
```

`verify/fake-sidepanel.html` previews the built panel at 320, 380 and 520 px with eight scenarios,
including the missing-dialog warning raised by clicking **Export CSV**, the inline Diff / Edit
cards and the CTA form.
`verify/fake-tradingview.html` is a fake settings window and report strip for smoke-testing the built
content script. The strip mirrors the live card markup: the amount and its currency in one span, the
percentage beside it, and the trades card's `9/17` slash pair. The dialog footer mirrors the live
`footer-…` band with `#property-actions` and the Cancel / Ok group, and the smoke-test snippet stubs
`chrome.storage` plus `__setDialogShortcuts(enabled)` so the dialog shortcut toggle can be exercised.
