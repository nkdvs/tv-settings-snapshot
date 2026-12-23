# NK - Settings Snapshot for TradingView

Save, compare, and restore TradingView indicator and strategy settings from a Chrome side panel.
Export any open settings window to CSV, fill a window from a CSV or saved preset, and keep a local
preset library with optional Strategy Tester results.

![Manifest V3](https://img.shields.io/badge/manifest-v3-blue)
![Zero runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)
![Local only](https://img.shields.io/badge/data-local%20only-success)
[![License: GPL v3 or later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)

> **Disclaimer:** This is an independent tool and is not affiliated with, endorsed by, or sponsored
> by TradingView. TradingView is a trademark of its respective owner.

**Screenshots:** captured from the verify preview harness at 380 px with synthetic preset data
([`docs/assets/`](docs/assets/README.md)).

![Import / Export view](docs/assets/panel-import-export.png)
![Presets with inline Diff](docs/assets/panel-presets-diff.png)
![Dialog quick buttons](docs/assets/dialog-quick-buttons.png)

## Quick install

Requires **Chrome 114+** (or a Chromium-based browser with side panel support).

**From a release zip**

1. Download `nkdvs-tv-settings-snapshot-v1.0.0.zip` from
   [GitHub Releases](https://github.com/nkdvs/tv-settings-snapshot/releases) and unzip it.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the unzipped folder (it contains `manifest.json` at its root).
4. Click the toolbar icon to open the side panel.

**From source**

```bash
npm ci
npm run build
```

Then load the generated `extension/` folder via **Load unpacked**.

## Features

- **Import / Export CSV** — reads the open indicator or strategy settings window and downloads a
  `Name,Value` CSV snapshot, or loads a CSV back into the dialog. Import only fills the fields:
  **you click OK on the chart** to apply. A collapsible diff strip reports changed and unchanged
  rows after a load.
- **Presets** — saves the current dialog settings locally with a name, up to **3** coloured tags,
  pinning and notes. A collapsed **Filter & Sort** card handles script filter, text search and five
  sort orders; each compact row shows a `net % | max DD %` capsule, script pill, tags, **Apply** and
  **Diff**, plus an expandable drawer with a five-metric well and notes. Inline **Diff** cards
  compare the preset against another preset or the open dialog; **Edit results** lets you capture,
  paste or type figures. Large figures are compacted to `K` while every metric keeps its exact raw
  text in a tooltip.
- **Strategy Tester capture** — optionally attaches headline metrics to a preset: Total P&L amount
  and percentage, Max Drawdown percentage and amount, Win Rate, Profit Factor and Trades. It reads
  the published report strips first, falls back to a label scan of the report panel, and otherwise
  lets you enter or paste the figures manually.
- **Dialog quick buttons** — a toggleable pair of **28×28 px** Export / Import CSV buttons placed
  inside TradingView's settings window footer next to Defaults. They live in a closed Shadow DOM
  host, export the same CSV, fill the open dialog without pressing OK, and show a
  `Filled N · Click OK` badge. Turning the setting off removes the host and disconnects the observer.
- **Settings & backup** — Dialog quick buttons toggle, capture defaults, default sort, JSON pack
  import/export (`preset-backup-YYYY-MM-DD.json`) and clear-all presets.
- **Work With NK** — **Customize**, **Request New** and **Feedback** open a prefilled mail draft
  or Telegram, with client-side spam controls (honeypot, dwell, one-minute cooldown, length caps).
  **Copy email & draft** copies the recipient, subject and message to the clipboard as a fallback
  when no OS mail handler is configured.

**Scope notes**

- Only the **Inputs** tab rows that hold a text/date input, checkbox or dropdown are read and
  written. Colour swatches are skipped and counted in the panel.
- TradingView's DOM is reached through `src/content/selectors.ts`. If TradingView changes its
  markup, that is the one file to update.
- Tester capture applies to strategy reports; indicators simply report no tester.
- The panel defaults to the dark theme. A light palette and compact card rules exist in CSS, but
  their preferences currently have no UI toggle.

## Permissions & privacy

| Permission / match | Why it is used |
|---|---|
| `storage` | Saves presets, preferences and the dialog-shortcut toggle in `chrome.storage.local`. |
| `sidePanel` | Lets the toolbar icon open the side panel (`chrome.sidePanel.setPanelBehavior`). |
| `https://*.tradingview.com/chart/*` | Runs the content script only on TradingView chart pages to read/write the open dialog and read the tester report. |

No host permissions, no network requests, no analytics, no telemetry and no remote code. All data
stays in the browser profile: `nkdvs:presets`, `nkdvs:prefs`, `dialogShortcutsEnabled`
(`chrome.storage.local`) and `nkdvs:cta:sent` (`localStorage`). Existing installs from the previous
brand are migrated once from `nk618:presets` / `nk618:prefs`, then those legacy keys are removed.
External destinations (mail `mailto:`, Telegram, GitHub) open only when you click their buttons;
**Copy email & draft** only writes the draft text to your local clipboard.
See [PRIVACY.md](PRIVACY.md) for the full disclosure.

## Architecture & engineering notes

The extension is framework-free TypeScript bundled by esbuild into three IIFE bundles in
`extension/`: `content.js`, `background.js` and `sidepanel/sidepanel.js`.

```
src/
├── manifest.json          MV3 manifest (name "NK - Settings Snapshot for TradingView", Chrome 114+)
├── background.ts          Service worker: makes the toolbar icon open the side panel
├── shared/                DOM-free code shared by panel, content script and Node checks
│   ├── messages.ts        Command / Reply contract and shared result types
│   ├── types.ts           SnapshotValue and Setting
│   ├── csv.ts, csv-rows.ts  Name,Value CSV codec and quoting parser
│   ├── metric-value.ts    Locale-aware figure, ratio and label parsing
│   └── metric-aliases.ts  Strategy Tester label aliases
├── content/               Runs on TradingView chart pages
│   ├── index.ts           chrome.runtime.onMessage handler, commands, storage shortcut init
│   ├── selectors.ts       Single source of TradingView DOM anchors + row traversal
│   ├── read.ts, write.ts, plan.ts, dom.ts, tabs.ts
│   ├── metrics-reader.ts, tester-rules.ts, tester-summary.ts
│   ├── dialog-shortcuts.ts  Closed Shadow DOM Export/Import buttons in dialog footer
│   └── log.ts             Shared logger and error types
├── snapshot/              Preset engine and CTA rules
│   ├── presets.ts         Storage keys, schema, CRUD, diffs, sorting, packs, quick-paste parse
│   └── cta.ts             CTA inbox / Telegram / GitHub constants, drafts, validation, mailto
└── sidepanel/             Side panel UI
    ├── sidepanel.ts       State, rendering, events, storage, boot
    ├── sidepanel.html     Markup (Import / Export, Presets, Settings views and CTA card)
    ├── sidepanel.css      Styling and responsive breakpoints
    ├── preview.ts         Preview harness (compiled in only for `npm run build:verify`)
    └── env.d.ts           Declares the compile-time __NKDVS_PREVIEW__ flag
```

**How pieces connect**

- The panel calls `chrome.tabs.sendMessage(tabId, command)` with a typed `Command` (`status`,
  `exportCsv`, `importCsv`, `readForPreset`, `applyPreset`, `captureTester`, `readDialogSettings`)
  and receives a `Reply` from the content script. Failures return `{ ok: false, error, code }`;
  the panel shows a toast and stays active instead of disabling controls.
- Presets and preferences live in `chrome.storage.local`. The content script reads
  `dialogShortcutsEnabled` directly and reacts live to `chrome.storage.onChanged`.
- **Closed Shadow DOM isolation** — the content script adds no global stylesheet and never touches
  `document.head`/`document.body`. Its only page node is
  `div[data-nkdvs-dialog-host="1"]` with a `mode: 'closed'` shadow root, inserted after
  `button#property-actions` only while the setting is on and the dialog footer exists.
- **Clue-based waits, no polling** — actions run on click, waits observe the page
  (`waitForSelector`, `waitForValue`) with named timeout constants, and no `setInterval` or
  `requestAnimationFrame` loop exists. `scripts/check-clue-based-waits.mjs` guards this.
- **React-safe input writing** — TradingView inputs are framework-controlled, so values are set
  through the native `HTMLInputElement` value setter plus an `input` event, and clicks dispatch a
  full pointer/mouse sequence. The extension never clicks OK or submits the dialog.
- **Safe rendering** — every dynamic value interpolated into the panel's HTML templates goes
  through `esc()`; the content script builds DOM nodes with `createElement`/`textContent`.
- **Preview harness** — `src/sidepanel/preview.ts` exposes `window.__nkdvsPreview` only when built
  with `npm run build:verify` (`__NKDVS_PREVIEW__ = true`). Production builds fold the flag to
  `false`, so the harness is removed from `extension/sidepanel/sidepanel.js`.

**Checks (`npm test`)** — eight Node scripts:

| Script | Asserts |
|---|---|
| `check-csv.mjs` | CSV header, round-trip, type coercion, repeated titles, legacy row, refusals |
| `check-plan.mjs` | Occurrence pairing for repeated setting titles |
| `check-metric-value.mjs` | Number formats, ratios and report-cell metric mapping |
| `check-presets.mjs` | Schema, CRUD, tags, diffs, five sorts, packs, quick paste + 2 mutation probes |
| `check-cta.mjs` | CTA constants, starters, spam refusals and mailto draft |
| `check-panel-ids.mjs` | Panel HTML IDs match `byId()` usage both ways, no duplicates/dead actions |
| `check-clue-based-waits.mjs` | No bare numeric sleeps; named timeout constants intact |
| `check-isolation.mjs` | Built bytes: no legacy names, no head/body mounts, one closed shadow host, no submit/polling |

## CSV format

```csv
Name,Value
"Slow MA Length",20
"Source","close"
"Plot MAs",true
```

- Header row is `Name,Value`; columns are located by name (case-insensitive).
- Text labels and string values are JSON-quoted; numbers and booleans are written bare.
- Rows keep dialog order, including repeated titles (paired by occurrence).
- On read, quoted cells stay text, bare cells are coerced to number/boolean; the legacy
  `__indicatorName` row is skipped. Files without `Name`/`Value` columns or with no rows are rejected.

## Preset JSON schema

`Export all` downloads a date-stamped `preset-backup-YYYY-MM-DD.json`; `Import pack` accepts this shape or a bare array of
presets. Export output looks like:

```json
{
  "schema": 1,
  "exportedAt": "2026-12-20T00:00:00.000Z",
  "presets": [
    {
      "id": "p_example",
      "name": "Guarded Accumulation · 4H",
      "scriptTitle": "Regime Compact",
      "tags": ["4H", "Guarded", "Gold"],
      "notes": "Protective SL on",
      "pinned": false,
      "createdAt": 1797200000000,
      "updatedAt": 1797200000000,
      "settings": [
        { "label": "Slow MA Length", "value": 20 },
        { "label": "Source", "value": "close" }
      ],
      "results": {
        "source": "tester",
        "capturedAt": 1797200000000,
        "metrics": {
          "netProfit": "2,500.00 USD",
          "netProfitPct": "+26.0%",
          "maxDd": "−12.3%",
          "maxDdAmount": "−1,200.00 USD",
          "winRate": "53.33%",
          "profitFactor": "2.79",
          "trades": "30"
        }
      }
    }
  ]
}
```

- `results.source` is `tester`, `fallback` or `manual`; `results` is optional.
- Imported presets with colliding IDs get a fresh ID instead of overwriting existing ones. Packs
  with an unsupported `schema` are rejected.
- Locally, presets are stored under `chrome.storage.local` key `nkdvs:presets` as
  `{ "schema": 1, "presets": [ ... ] }`. Preferences live in `nkdvs:prefs`, the dialog shortcut
  toggle in `dialogShortcutsEnabled` (all `chrome.storage.local`), and the CTA cooldown timestamp in
  `nkdvs:cta:sent` (`localStorage`).

## Development & verification

```bash
npm ci                  # Node >= 22
npm run typecheck       # tsc --noEmit (strict)
npm test                # 8 check scripts
npm run build           # production extension -> extension/
npm run build:verify    # preview-enabled build for verify/
npm run watch           # rebuild on change
npm run package         # dist/nkdvs-tv-settings-snapshot-v<version>.zip
```

- `verify/fake-sidepanel.html` loads the **`build:verify`** panel at 320, 380 and 520 px with eight
  preview scenarios (missing-dialog warning, after-import diff, CTA form, presets, expanded row,
  results fallback, diff view, settings).
- `verify/fake-tradingview.html` is a fake settings window and report strip for smoke-testing the
  built content script, including `chrome.storage` stubs and `__setDialogShortcuts(enabled)`.
- `npm run package` refuses to run if the preview harness is present in the bundle; always finish
  with `npm run build` before packaging or releasing.

## Work With NK

Need something tailored? Use the **Work With NK** card in the panel or reach out directly:

- **Customize** — branding, colours, defaults, or workflow adjustments
- **Request New** — a tool for a workflow that does not exist yet
- **Feedback** — what works and what does not

Contact: [Telegram @nkdvs](https://t.me/nkdvs) · [GitHub @nkdvs](https://github.com/nkdvs) ·
[nksoft.inc@gmail.com](mailto:nksoft.inc@gmail.com)

## License

Licensed under **GPL-3.0-or-later**, copyright © 2026 nkdvs. See [LICENSE](LICENSE) for the full
GNU General Public License v3.0 text. The side-panel footer shows `© 2026 NK · GPL-3.0-or-later ·
Local only`, with the license name linking to the project `LICENSE` file on GitHub.

For **commercial licensing** of closed-source white-label builds, contact nkdvs via
[Telegram](https://t.me/nkdvs) or [nksoft.inc@gmail.com](mailto:nksoft.inc@gmail.com).
