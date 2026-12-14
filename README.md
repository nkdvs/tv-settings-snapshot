# NK618 — Settings Snapshot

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
renders `extension/brand/nk-logo.png` at 256 px for the 55 px header lockup (crisp at 2x) and
regenerates all four toolbar icons — `icon16.png`, `icon32.png`, `icon48.png`, `icon128.png` — from
the same file. The build log names the source it used; there is no placeholder fallback.

## Use

- **Import / Export** — reads the open settings window, downloads a `Name,Value` CSV, or loads a CSV
  back into the window. Import only fills the fields; click OK on the chart to apply.
- **Presets** — saves the current settings locally, with tags, pinning, filtering, diffs and optional
  tester results. Each row stays compact: script and fixed-order coloured tags on one strip, the
  `[ net % / max DD % ]` badge on every header, and the drawer holding Total P&L (the amount), win
  rate, profit factor and trades. Total P&L is stored as an amount and a percentage separately; a
  preset saved before that split is migrated on load.
- **Settings** (gear) — theme, compact cards, capture defaults, storage backup and the edition card.

Every action is active by default and reads the chart on click. With no settings window open the
panel warns in place instead of disabling anything; nothing is polled and nothing is submitted
automatically. The content script adds no window or stylesheet to TradingView.

## Verify

```powershell
npm run typecheck
npm test
```

`verify/fake-sidepanel.html` previews the built panel at 320, 380 and 560 px with seven scenarios,
including the missing-dialog warning raised by clicking **Export CSV**.
`verify/fake-tradingview.html` is a fake settings window and report strip for smoke-testing the built
content script. The strip mirrors the live card markup: the amount and its currency in one span, the
percentage beside it, and the trades card's `9/17` slash pair.
