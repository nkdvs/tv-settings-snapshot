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

Drop `NK-Logo-Web.png`, `NK-Logo-Web.jpg` or `NK-Logo-Web.webp` into `public/brand/` and rebuild.
`build.mjs` detects the first one it finds, writes `extension/brand/nk-logo.png` and regenerates the
four toolbar icons from the same file. Until one is present, `public/brand/nk-placeholder.svg` is
used.

## Use

- **Import / Export** — reads the open settings window, downloads a `Name,Value` CSV, or loads a CSV
  back into the window. Import only fills the fields; click OK on the chart to apply.
- **Presets** — saves the current settings locally, with tags, pinning, filtering, diffs and optional
  tester results. Applying a preset fills the open window and leaves it open for review.
- **Settings** (gear) — theme, compact cards, capture defaults, storage backup and the edition card.

Nothing is submitted automatically. The content script adds no window or stylesheet to TradingView.

## Verify

```powershell
npm run typecheck
npm test
```

`verify/fake-sidepanel.html` previews the built panel at 360 px with six scenarios.
`verify/fake-tradingview.html` is a fake settings window and report strip for smoke-testing the built
content script.
